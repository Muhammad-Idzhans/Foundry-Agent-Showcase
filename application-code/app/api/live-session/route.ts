import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

interface ParsedAgentRef {
  name: string;
  version?: string;
}

let cachedLiveEntraToken: { token: string; expiresAt: number } | null = null;

async function getFoundryEntraHeaders(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedLiveEntraToken && cachedLiveEntraToken.expiresAt > now + 60_000) {
    return { Authorization: `Bearer ${cachedLiveEntraToken.token}` };
  }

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
        cachedLiveEntraToken = {
          token: miData.access_token,
          expiresAt: now + 25 * 60_000,
        };
        return { Authorization: `Bearer ${miData.access_token}` };
      }
    }
  }

  try {
    const { stdout } = await execAsync(
      "az account get-access-token --resource https://ai.azure.com --query accessToken -o tsv"
    );
    const token = stdout.trim();
    if (token) {
      cachedLiveEntraToken = { token, expiresAt: now + 15 * 60_000 };
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Fallback below
  }

  const apiKey = process.env.FOUNDRY_API_KEY?.trim();
  if (apiKey) {
    return { "api-key": apiKey };
  }

  throw new Error(
    "Microsoft Entra authentication failed. Run `az login` locally, or enable Managed Identity on Azure Web App."
  );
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

/**
 * GET /api/live-session
 * Returns real-time WebSocket connection configurations for Microsoft Foundry Voice Live
 * (and fallback Azure OpenAI Realtime endpoint) plus the specialist agent tool definition.
 */
export async function GET() {
  const apiKey = process.env.FOUNDRY_API_KEY?.trim() || "";
  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing FOUNDRY_API_KEY in .env.local" },
      { status: 400 }
    );
  }

  const projectEndpoint = (
    process.env.FOUNDRY_PROJECT_ENDPOINT ||
    "https://isddemos-shared-foundry-swedencentral.services.ai.azure.com/api/projects/foundry-agent-showcase"
  ).replace(/\/$/, "");

  // Extract base Foundry host: https://isddemos-shared-foundry-swedencentral.services.ai.azure.com
  const hostMatch = projectEndpoint.match(/^(https?:\/\/[^/]+)/i);
  const servicesOrigin = (
    hostMatch
      ? hostMatch[1]
      : "https://isddemos-shared-foundry-swedencentral.services.ai.azure.com"
  ).replace(/^http/i, "ws");

  const openaiOrigin = (
    process.env.FOUNDRY_OPENAI_ENDPOINT ||
    "https://isddemos-shared-foundry-swedencentral.openai.azure.com"
  )
    .replace(/\/openai\/v1\/?$/, "")
    .replace(/\/$/, "")
    .replace(/^http/i, "ws");

  const liveAgentRef = parseAgentEnv(
    process.env.AGENT_ORCHESTRATOR_LIVE,
    "foundry-orchestrator-agent:5"
  );
  const voiceLiveModel = process.env.VOICE_LIVE_MODEL?.trim() || "gpt-5.4";
  const realtimeFallback =
    process.env.VOICE_LIVE_REALTIME_FALLBACK?.trim() || "gpt-realtime-mini";
  const dragonVoice =
    process.env.VOICE_LIVE_VOICE?.trim() || "en-US-Ava:DragonHDLatestNeural";

  // 1. Primary: Microsoft Foundry Voice Live WebSocket (supports gpt-5.4 + Ava Dragon HD Latest)
  const voiceLiveWsUrl = `${servicesOrigin}/voice-live/realtime?api-version=2025-05-01-preview&model=${encodeURIComponent(
    voiceLiveModel
  )}&api-key=${encodeURIComponent(apiKey)}`;

  // 2. Fallback: Azure OpenAI Realtime WebSocket (gpt-realtime-mini native speech-to-speech)
  const openaiRealtimeWsUrl = `${openaiOrigin}/openai/realtime?api-version=2024-10-01-preview&deployment=${encodeURIComponent(
    realtimeFallback
  )}&api-key=${encodeURIComponent(apiKey)}`;

  return NextResponse.json({
    voiceLiveWsUrl,
    openaiRealtimeWsUrl,
    liveAgent: liveAgentRef,
    voiceLiveModel,
    realtimeFallback,
    dragonVoice,
    instructions: `You are the Foundry Orchestrator Live Voice Agent (${liveAgentRef.name}:${
      liveAgentRef.version || "latest"
    }).
You speak naturally, concisely, and conversationally with the user in real time (supporting English, Bahasa Melayu, Chinese, Tamil, or mixed language).
Whenever the user asks about:
- grant guidelines, required documents, policies, or application steps -> call consult_specialist_agent with target="knowledge"
- company grant eligibility, funding amounts, or business rules -> call consult_specialist_agent with target="advisor"
- which agency, online portal, or website to visit -> call consult_specialist_agent with target="navigator"
Summarize the specialist's findings clearly in natural spoken language.`,
  });
}

/**
 * POST /api/live-session
 * Executes a specialist agent tool call triggered by the real-time Voice Live session
 * so the Multi-Agent Live View lights up and grounds the voice conversation in your 3 specialist agents.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeaders = await getFoundryEntraHeaders();

    const body = await req.json();
    const target: "knowledge" | "advisor" | "navigator" =
      body.target || "knowledge";
    const question: string = body.question || "";

    const agentMap: Record<
      "knowledge" | "advisor" | "navigator",
      ParsedAgentRef
    > = {
      knowledge: parseAgentEnv(
        process.env.AGENT_KNOWLEDGE,
        "knowledge-qna-agent:3"
      ),
      advisor: parseAgentEnv(
        process.env.AGENT_ELIGIBILITY,
        "eligibility-checker-agent:2"
      ),
      navigator: parseAgentEnv(
        process.env.AGENT_NAVIGATOR,
        "service-navigator-agent:2"
      ),
    };

    const selectedRef = agentMap[target] || agentMap.knowledge;
    const endpoint = (
      process.env.FOUNDRY_PROJECT_ENDPOINT ||
      "https://isddemos-shared-foundry-swedencentral.services.ai.azure.com/api/projects/foundry-agent-showcase"
    ).replace(/\/$/, "");

    const agentReferencePayload: Record<string, string> = {
      type: "agent_reference",
      name: selectedRef.name,
    };
    if (selectedRef.version) {
      agentReferencePayload.version = selectedRef.version;
    }

    const res = await fetch(`${endpoint}/openai/v1/responses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({
        agent_reference: agentReferencePayload,
        input: question,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        {
          answer: `Specialist agent ${selectedRef.name} error: ${errText}`,
          agentName: `${selectedRef.name}:${selectedRef.version || "latest"}`,
          citations: [],
        },
        { status: 200 }
      );
    }

    const data = await res.json();
    let rawText = data.output_text || "";
    const citations: Array<{
      index: number;
      title: string;
      docType: "pdf" | "portal" | "sql";
      sourceLabel: string;
      url?: string;
      snippet: string;
    }> = [];

    if (Array.isArray(data.output)) {
      for (const item of data.output) {
        if (Array.isArray(item.content)) {
          for (const block of item.content) {
            if (!rawText && typeof block.text === "string") {
              rawText += block.text;
            }
            if (Array.isArray(block.annotations)) {
              block.annotations.forEach(
                (
                  ann: {
                    title?: string;
                    filename?: string;
                    url?: string;
                    snippet?: string;
                    text?: string;
                  },
                  idx: number
                ) => {
                  citations.push({
                    index: idx + 1,
                    title:
                      ann.title || ann.filename || `Source #${idx + 1}`,
                    docType: ann.url?.startsWith("http") ? "portal" : "pdf",
                    sourceLabel: "Foundry IQ",
                    url: ann.url,
                    snippet:
                      ann.snippet ||
                      ann.text ||
                      "Verified excerpt from Foundry IQ.",
                  });
                }
              );
            }
          }
        }
      }
    }

    const cleanText = rawText.replace(
      /【[^】]+】|\[ref_id:\d+\]|\[doc\d+\]/g,
      ""
    );

    return NextResponse.json({
      answer: cleanText,
      agentName: `${selectedRef.name}:${selectedRef.version || "latest"}`,
      citations,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        answer:
          err instanceof Error ? err.message : "Specialist execution error",
        citations: [],
      },
      { status: 200 }
    );
  }
}
