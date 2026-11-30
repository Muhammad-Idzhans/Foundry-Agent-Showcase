import { NextRequest } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

interface ParsedAgentRef {
  name: string;
  version?: string;
}

function parseAgentEnv(
  raw: string | undefined,
  fallbackName: string
): ParsedAgentRef {
  const val = (raw || fallbackName).trim();
  const [name, version] = val.split(":");
  return {
    name: name.trim(),
    version: version?.trim() || undefined,
  };
}

let cachedEntraToken: { token: string; expiresAt: number } | null = null;

/**
 * Always uses Microsoft Entra ID authentication first (required for Foundry Agents with MCP / Foundry IQ Knowledge Bases):
 * 1) In Azure Web App (Production): uses System-Assigned Managed Identity (IDENTITY_ENDPOINT / IDENTITY_HEADER)
 * 2) Locally: uses active `az login` session via `az account get-access-token --resource https://ai.azure.com`
 */
async function getFoundryAuthHeaders(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedEntraToken && cachedEntraToken.expiresAt > now + 60_000) {
    return { Authorization: `Bearer ${cachedEntraToken.token}` };
  }

  // 1. Azure Web App Managed Identity (when deployed to Azure App Service with Managed Identity ON)
  const identityEndpoint = process.env.IDENTITY_ENDPOINT;
  const identityHeader = process.env.IDENTITY_HEADER;
  if (identityEndpoint && identityHeader) {
    const miUrl = `${identityEndpoint}?api-version=2019-08-01&resource=${encodeURIComponent(
      "https://ai.azure.com"
    )}`;
    const miRes = await fetch(miUrl, {
      headers: { "X-IDENTITY-HEADER": identityHeader },
    });
    if (miRes.ok) {
      const miData = await miRes.json();
      if (miData.access_token) {
        cachedEntraToken = {
          token: miData.access_token,
          expiresAt: now + 25 * 60_000,
        };
        return { Authorization: `Bearer ${miData.access_token}` };
      }
    }
  }

  // 2. Local Development: Azure CLI (`az login`)
  try {
    const { stdout } = await execAsync(
      "az account get-access-token --resource https://ai.azure.com --query accessToken -o tsv"
    );
    const token = stdout.trim();
    if (token) {
      cachedEntraToken = { token, expiresAt: now + 15 * 60_000 };
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Fallback below if az CLI is not logged in
  }

  const apiKey = process.env.FOUNDRY_API_KEY?.trim();
  if (apiKey) {
    return {
      "api-key": apiKey,
    };
  }

  throw new Error(
    "Microsoft Entra authentication failed. Run `az login` locally, or enable Managed Identity on Azure Web App."
  );
}

  interface FoundryCallResult {
    text: string;
    citations: Array<{
      index: number;
      title: string;
      docType: "pdf" | "portal" | "sql";
      sourceLabel: string;
      page?: number;
      url?: string;
      snippet: string;
    }>;
  }

  /**
   * Calls a Microsoft Foundry Agent (<agent-name>:<agent-version>) via the Project Responses API
   */
  async function callFoundryAgent(
    agentRef: ParsedAgentRef,
    inputPrompt: string
  ): Promise<FoundryCallResult> {
    const endpoint = (
      process.env.FOUNDRY_PROJECT_ENDPOINT ||
      "https://isddemos-shared-foundry-swedencentral.services.ai.azure.com/api/projects/foundry-agent-showcase"
    ).replace(/\/$/, "");

    const authHeaders = await getFoundryAuthHeaders();
    const url = `${endpoint}/openai/v1/responses`;

    const agentReferencePayload: Record<string, string> = {
      type: "agent_reference",
      name: agentRef.name,
    };
    if (agentRef.version) {
      agentReferencePayload.version = agentRef.version;
    }

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({
        agent_reference: agentReferencePayload,
        input: inputPrompt,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(
          `Foundry Agent '${agentRef.name}:${agentRef.version || "latest"
          }' returned HTTP ${res.status}: ${errText}`
      );
    }

    const data = await res.json();

    let rawText = data.output_text || "";
    const rawAnnotations: Array<{
      title?: string;
      url?: string;
      filename?: string;
      snippet?: string;
    }> = [];

    if (Array.isArray(data.output)) {
      for (const item of data.output) {
        if (Array.isArray(item.content)) {
          for (const block of item.content) {
            if (!rawText && typeof block.text === "string") {
              rawText += block.text;
            }
            if (Array.isArray(block.annotations)) {
              for (const ann of block.annotations) {
                rawAnnotations.push({
                  title:
                    ann.title ||
                    ann.filename ||
                    ann.url_citation?.title ||
                    ann.file_citation?.filename ||
                    "Foundry IQ Document",
                  url: ann.url || ann.url_citation?.url,
                  snippet:
                    ann.snippet ||
                    ann.text ||
                    "Retrieved from Microsoft Foundry Knowledge Base",
                });
              }
            }
          }
        }
      }
    }

    const citations: FoundryCallResult["citations"] = [];
    let citeCounter = 0;
    const markerMap = new Map<string, number>();

    const cleanedText = rawText.replace(
      /【[^】]+】|\[ref_id:\d+\]|\[doc\d+\]/g,
      (match: string) => {
        if (!markerMap.has(match)) {
          citeCounter += 1;
          markerMap.set(match, citeCounter);
          const ann = rawAnnotations[citeCounter - 1];
          citations.push({
            index: citeCounter,
            title: ann?.title || `Knowledge Source #${citeCounter}`,
            docType: ann?.url?.startsWith("http") ? "portal" : "pdf",
            sourceLabel: "Foundry IQ",
            url: ann?.url,
            snippet:
              ann?.snippet ||
              "Verified excerpt retrieved by Foundry Agent via Foundry IQ.",
          });
        }
        return `[${markerMap.get(match)}]`;
      }
    );

    if (citations.length === 0 && rawAnnotations.length > 0) {
      rawAnnotations.forEach((ann, idx) => {
        citations.push({
          index: idx + 1,
          title: ann.title || `Source #${idx + 1}`,
          docType: ann.url?.startsWith("http") ? "portal" : "pdf",
          sourceLabel: "Foundry IQ",
          url: ann.url,
          snippet:
            ann.snippet || "Verified excerpt retrieved from Foundry IQ.",
        });
      });
    }

    return { text: cleanedText, citations };
  }

  const LANGUAGE_INSTRUCTION: Record<string, string> = {
    "en-US": "Respond in English.",
    "ms-MY": "Jawab dalam Bahasa Melayu.",
    "zh-CN": "请用中文回答。",
    "ta-MY": "தயவுசெய்து தமிழில் பதிலளிக்கவும்.",
    mix: "Match the user's language naturally (English, Bahasa Melayu, Chinese, Tamil, or mixed language).",
  };

  interface OrchestratorDecision {
    action: "delegate" | "final";
    target?: "knowledge" | "advisor" | "navigator";
    questionForAgent?: string;
    thought?: string;
    finalAnswer?: string;
  }

  /**
   * Parses the Orchestrator's JSON decision in the iterative Team Discussion loop
   */
  function parseOrchestratorDecision(raw: string): OrchestratorDecision {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const obj = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        if (
          obj.action === "delegate" &&
          (obj.target === "knowledge" ||
            obj.target === "advisor" ||
            obj.target === "navigator")
        ) {
          return {
            action: "delegate",
            target: obj.target,
            questionForAgent: obj.questionForAgent || obj.question || "",
            thought: obj.thought || "",
          };
        }
        if (obj.action === "final" || obj.finalAnswer) {
          return {
            action: "final",
            finalAnswer: obj.finalAnswer || obj.answer || raw,
            thought: obj.thought || "",
          };
        }
      } catch {
        // Fallback below
      }
    }

    return {
      action: "final",
      finalAnswer: raw,
    };
  }

  interface ChatHistoryTurn {
    role: "user" | "assistant";
    content: string;
  }

  // Server-side per-session conversation memory (isolated by session_id)
  const sessionHistoryStore = new Map<string, ChatHistoryTurn[]>();

  export async function POST(req: NextRequest) {
    const body = await req.json();
    const userMessage: string = body.message || "";
    const sessionId: string = body.session_id || "session-default";
    const language: string = body.language || "mix";
    const clientHistory: ChatHistoryTurn[] | null = Array.isArray(body.history)
      ? body.history
          .filter(
            (m: { role?: string; content?: string }) =>
              (m.role === "user" || m.role === "assistant") &&
              typeof m.content === "string" &&
              m.content.trim().length > 0
          )
          .map((m: { role: "user" | "assistant"; content: string }) => ({
            role: m.role,
            content: m.content.trim(),
          }))
      : null;

    const priorTurns: ChatHistoryTurn[] = (
      clientHistory ??
      sessionHistoryStore.get(sessionId) ??
      []
    ).slice(-12);

    const formattedChatHistory =
      priorTurns.length === 0
        ? "No previous messages in this chat session."
        : priorTurns
            .map(
              (m, idx) =>
                `[${idx + 1}] ${m.role === "user" ? "User" : "Assistant"}: ${m.content}`
            )
            .join("\n\n");

    const orchestratorRef = parseAgentEnv(
      process.env.AGENT_ORCHESTRATOR,
    "foundry-orchestrator-agent:4"
    );
    const knowledgeRef = parseAgentEnv(
      process.env.AGENT_KNOWLEDGE,
    "knowledge-qna-agent:3"
    );
    const advisorRef = parseAgentEnv(
      process.env.AGENT_ELIGIBILITY,
      "eligibility-checker-agent:2"
    );
    const navigatorRef = parseAgentEnv(
      process.env.AGENT_NAVIGATOR,
      "service-navigator-agent:2"
    );

    const specialists: Record<
      "knowledge" | "advisor" | "navigator",
      { ref: ParsedAgentRef; label: string }
    > = {
      knowledge: {
        ref: knowledgeRef,
        label: "Knowledge Base & Q&A Agent",
      },
      advisor: {
        ref: advisorRef,
        label: "Funding & Eligibility Checker Agent",
      },
      navigator: {
        ref: navigatorRef,
        label: "Service & Agency Navigator Agent",
      },
    };

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (payload: Record<string, unknown>) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        };

        try {
          const langHint =
            LANGUAGE_INSTRUCTION[language] || LANGUAGE_INSTRUCTION.mix;

            // Team Discussion Scratchpad: records every back-and-forth between Orchestrator & Specialists
            const teamTranscript: Array<{
              turn: number;
              agentId: "knowledge" | "advisor" | "navigator";
              agentName: string;
              questionAsked: string;
              responseReceived: string;
            }> = [];
            const allCitations: FoundryCallResult["citations"] = [];

  const MAX_DISCUSSION_ROUNDS = 3;
  let finalAnswer = "";

      for(let round = 1; round <= MAX_DISCUSSION_ROUNDS; round++) {
      const tOrch = Date.now();
      sendEvent({ type: "agent_active", agent: "orchestrator" });
      sendEvent({
        type: "agent_step",
        step: {
          id: `step-orch-round-${round}`,
          agentId: "orchestrator",
          action:
            round === 1
              ? `Evaluating user request (${orchestratorRef.name}:${orchestratorRef.version || "latest"
              })…`
              : `Reviewing specialist findings & checking if follow-up is needed (Round ${round})…`,
          dataSource: "Foundry Agent Service",
          status: "working",
        },
      });

    const discussionHistory =
      teamTranscript.length === 0
        ? "No specialist agents have been consulted yet."
        : teamTranscript
          .map(
            (t) =>
              `[Round ${t.turn} -> Consulted '${t.agentId}' (${t.agentName})]\nQuestion Asked: ${t.questionAsked}\nSpecialist Findings:\n${t.responseReceived}`
          )
          .join("\n\n---\n\n");

    const supervisorPrompt = `You are leading an iterative multi-agent team discussion to answer the user's message accurately.
Available Specialist Agents:
- "knowledge" (${knowledgeRef.name}): Guidelines, required documents, policies, procedures, general Q&A.
- "advisor" (${advisorRef.name}): Funding/grant eligibility checks, business rules, company profile matching, grant amounts.
- "navigator" (${navigatorRef.name}): Agency directory, online portals, websites, service navigation.

Previous Conversation History (Session ID: ${sessionId}):
${formattedChatHistory}

Current User's Message: "${userMessage}"
Language Requirement for Final Answer: ${langHint}

Team Discussion Transcript So Far (for current message):
${discussionHistory}

Decide your next step and respond ONLY with valid JSON in one of these two formats:
1) If you need to consult a specialist agent (or ask a previous specialist agent a deeper follow-up question based on what was discovered; include any relevant details from Previous Conversation History in questionForAgent):
{"action": "delegate", "target": "knowledge" | "advisor" | "navigator", "thought": "Brief 1-sentence reason why consulting this agent next", "questionForAgent": "Specific question and context for that specialist agent"}

2) If the user message is a simple greeting/chitchat, asks about earlier conversation history, OR you have gathered sufficient specialist findings to give a complete answer:
{"action": "final", "thought": "All required specialist insights gathered", "finalAnswer": "Your complete, well-formatted Markdown response to the user"}`;

    const orchRes = await callFoundryAgent(
      orchestratorRef,
      supervisorPrompt
    );
    const decision = parseOrchestratorDecision(orchRes.text);

    if (decision.action === "final" || !decision.target) {
      finalAnswer = decision.finalAnswer || orchRes.text;
      sendEvent({
        type: "agent_step",
        step: {
          id: `step-orch-round-${round}`,
          agentId: "orchestrator",
          action:
            teamTranscript.length === 0
              ? `Answered directly by ${orchestratorRef.name}:${orchestratorRef.version || "latest"
              }`
              : `Synthesized final response after ${teamTranscript.length} specialist consultation(s)`,
          dataSource: "Foundry Agent Service",
          status: "done",
          durationMs: Date.now() - tOrch,
        },
      });
      break;
    }

    // Orchestrator chose to delegate / ask a follow-up to a specialist agent
    const targetId = decision.target;
    const targetSpec = specialists[targetId];
    const subQuestion = decision.questionForAgent || userMessage;

    sendEvent({
      type: "agent_step",
      step: {
        id: `step-orch-round-${round}`,
        agentId: "orchestrator",
        action:
          decision.thought ||
          `Asking ${targetSpec.ref.name}: "${subQuestion.slice(0, 80)}"`,
        dataSource: "Foundry Agent Service",
        status: "done",
        durationMs: Date.now() - tOrch,
      },
    });

    // Run the chosen Specialist Agent
    const tSpec = Date.now();
    sendEvent({ type: "agent_active", agent: targetId });
    sendEvent({
      type: "agent_step",
      step: {
        id: `step-${targetId}-round-${round}`,
        agentId: targetId,
        action: `Orchestrator asked: "${subQuestion}"`,
        status: "working",
      },
    });

          const priorContext =
      teamTranscript.length > 0
        ? `\n\nContext from other agents in this discussion:\n${teamTranscript
          .map((t) => `- ${t.agentName}: ${t.responseReceived}`)
          .join("\n")}`
        : "";

    const sessionHistoryBlock =
      priorTurns.length > 0
        ? `\n\nPrevious Conversation History in this Session:\n${formattedChatHistory}`
        : "";

    const specRes = await callFoundryAgent(
      targetSpec.ref,
      `User Original Request: "${userMessage}"\nOrchestrator's Specific Question for You: "${subQuestion}"${sessionHistoryBlock}${priorContext}\n\n[Language Instruction: ${langHint}]`
    );

      specRes.citations.forEach((c) => {
        allCitations.push({
          ...c,
          index: allCitations.length + 1,
        });
      });

      teamTranscript.push({
        turn: round,
        agentId: targetId,
        agentName: `${targetSpec.ref.name}:${targetSpec.ref.version || "latest"
          }`,
        questionAsked: subQuestion,
        responseReceived: specRes.text,
      });

      sendEvent({
        type: "agent_step",
        step: {
          id: `step-${targetId}-round-${round}`,
          agentId: targetId,
          action: `Replied to Orchestrator (${targetSpec.ref.name}:${targetSpec.ref.version || "latest"
            })`,
          status: "done",
          durationMs: Date.now() - tSpec,
        },
      });
    }

      // If we reached MAX_DISCUSSION_ROUNDS without a final synthesis yet, have Orchestrator synthesize now
      if (!finalAnswer && teamTranscript.length > 0) {
        sendEvent({ type: "agent_active", agent: "orchestrator" });
          const synthPrompt = `Synthesize the following multi-agent team discussion into one clear, complete response for the user.
Previous Conversation History:
${formattedChatHistory}

Current User Message: "${userMessage}"
Language Requirement: ${ langHint }

Team Findings:
${teamTranscript
            .map(
              (t) =>
                `### ${t.agentName} (Asked: ${t.questionAsked})\n${t.responseReceived}`
            )
            .join("\n\n")}`;

        const synthRes = await callFoundryAgent(orchestratorRef, synthPrompt);
        finalAnswer = synthRes.text;
      }

      // Persist updated conversation history for this session_id
      if (userMessage.trim() && finalAnswer.trim()) {
        const updatedSessionTurns: ChatHistoryTurn[] = [
          ...priorTurns,
          { role: "user" as const, content: userMessage.trim() },
          { role: "assistant" as const, content: finalAnswer.trim() },
        ].slice(-20);
        sessionHistoryStore.set(sessionId, updatedSessionTurns);
      }

      // Stream the final answer smoothly to the UI
      const chunks = finalAnswer.split(/(?=[ \n])/);
      for (let i = 0; i < chunks.length; i += 4) {
        sendEvent({
          type: "text_delta",
          text: chunks.slice(i, i + 4).join(""),
        });
      }

      if (allCitations.length > 0) {
        sendEvent({ type: "citations", items: allCitations });
      }

      sendEvent({
        type: "suggestions",
        items: [
          "What supporting documents are required?",
          "Can you check our company eligibility?",
          "Which online agency portal should I use?",
        ],
      });

      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Unknown Foundry error";
      sendEvent({
        type: "text_delta",
        text: `⚠️ **Foundry Agent Error:** ${message}`,
      });
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    }
  },
});

return new Response(stream, {
  headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  },
});
}
