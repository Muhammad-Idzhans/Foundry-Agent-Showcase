import {
  AgentId,
  AgentInfo,
  AgentActivityStep,
  AppLanguage,
  ChatHistoryTurn,
  CitationItem,
  LanguageOption,
  SampleQuestion,
} from "./types";

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: "mix",
    shortLabel: "Mix / Auto",
    label: "Mix / Auto-Detect",
    speechLocale: "ms-MY",
  },
  {
    code: "en-US",
    shortLabel: "EN",
    label: "English",
    speechLocale: "en-US",
  },
  {
    code: "ms-MY",
    shortLabel: "BM",
    label: "Bahasa Melayu",
    speechLocale: "ms-MY",
  },
  {
    code: "zh-CN",
    shortLabel: "中文",
    label: "中文 (Chinese)",
    speechLocale: "zh-CN",
  },
  {
    code: "ta-MY",
    shortLabel: "தமிழ்",
    label: "தமிழ் (Tamil)",
    speechLocale: "ta-IN",
  },
];

export const AGENTS: Record<AgentId, AgentInfo> = {
  orchestrator: {
    id: "orchestrator",
    name: "Foundry Orchestrator Agent",
    shortName: "Orchestrator",
    role: "Analyzes user intent, routes tasks to specialist agents, and synthesizes the final response.",
    model: "gpt-5.4",
    dataSource: "Foundry Agent Service",
    dataIcon: "bi-cpu",
    icon: "bi-diagram-3-fill",
    color: "#6366f1",
    bgLight: "rgba(99, 102, 241, 0.1)",
    bgDark: "rgba(99, 102, 241, 0.2)",
    borderColor: "#6366f1",
  },
  knowledge: {
    id: "knowledge",
    name: "Knowledge Base & Q&A Agent",
    shortName: "Knowledge Q&A",
    role: "Searches official guidelines, PDFs, and policy documents stored in Foundry IQ.",
    model: "Luna",
    dataSource: "Foundry IQ (Blob Storage PDFs)",
    dataIcon: "bi-file-earmark-pdf-fill",
    icon: "bi-book-half",
    color: "#0ea5e9",
    bgLight: "rgba(14, 165, 233, 0.1)",
    bgDark: "rgba(14, 165, 233, 0.2)",
    borderColor: "#0ea5e9",
  },
  advisor: {
    id: "advisor",
    name: "Funding & Eligibility Checker Agent",
    shortName: "Eligibility Checker",
    role: "Matches user profiles against structured grant tables in Azure SQL and guidelines in Foundry IQ.",
    model: "gpt-5.4",
    dataSource: "Azure SQL + Foundry IQ",
    dataIcon: "bi-database-fill-check",
    icon: "bi-award-fill",
    color: "#10b981",
    bgLight: "rgba(16, 185, 129, 0.1)",
    bgDark: "rgba(16, 185, 129, 0.2)",
    borderColor: "#10b981",
  },
  navigator: {
    id: "navigator",
    name: "Service & Agency Navigator Agent",
    shortName: "Service Navigator",
    role: "Guides users to the exact agency, online portal, and services across multiple indexed websites.",
    model: "Luna",
    dataSource: "Foundry IQ (Multiple Websites)",
    dataIcon: "bi-globe2",
    icon: "bi-compass-fill",
    color: "#f59e0b",
    bgLight: "rgba(245, 158, 11, 0.1)",
    bgDark: "rgba(245, 158, 11, 0.2)",
    borderColor: "#f59e0b",
  },
};

export const SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    id: "sq-rag",
    title: "Knowledge Base & Citations",
    prompt:
      "What are the required supporting documents and application steps for the Technology Commercialisation Fund (TCF)?",
    category: "Foundry IQ · PDFs",
    targetAgents: ["orchestrator", "knowledge"],
    dataStoreBadge: "Foundry IQ (Blob Storage)",
    icon: "bi-journal-richtext",
    accentColor: "#0ea5e9",
  },
  {
    id: "sq-advisor",
    title: "Funding & Eligibility Checker",
    prompt:
      "We are a local tech startup registered 3 years ago with 15 employees and RM 2.4M annual revenue. Which R&D grants are we eligible for?",
    category: "Azure SQL + Foundry IQ",
    targetAgents: ["orchestrator", "advisor"],
    dataStoreBadge: "Azure SQL · Business Rules",
    icon: "bi-patch-check-fill",
    accentColor: "#10b981",
  },
  {
    id: "sq-navigator",
    title: "Service & Agency Navigator",
    prompt:
      "Which agency and online website portal should I visit to apply for deep-tech commercialization support or register intellectual property?",
    category: "Foundry IQ · Websites",
    targetAgents: ["orchestrator", "navigator"],
    dataStoreBadge: "Foundry IQ (Websites)",
    icon: "bi-compass",
    accentColor: "#f59e0b",
  },
  {
    id: "sq-multi",
    title: "Multi-Agent & Mixed Language",
    prompt:
      "Boleh explain sikit syarat kelayakan untuk dana startup teknologi tempatan, what documents are needed, and which agency website I need to open?",
    category: "All 3 Agents Together",
    targetAgents: ["orchestrator", "advisor", "knowledge", "navigator"],
    dataStoreBadge: "Foundry IQ + Azure SQL",
    icon: "bi-diagram-3",
    accentColor: "#6366f1",
  },
];

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";

export interface StreamCallbacks {
  onAgentActive: (agentId: AgentId | null) => void;
  onStepUpdate: (steps: AgentActivityStep[]) => void;
  onTextDelta: (delta: string) => void;
  onCitations: (citations: CitationItem[]) => void;
  onSuggestions: (suggestions: string[]) => void;
  onDone: () => void;
}

/**
 * Pure Microsoft Foundry Multi-Agent Chat Stream (NO mock simulation fallback)
 */
export async function streamChatResponse(
  prompt: string,
  sessionId: string,
  language: AppLanguage,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
  history: ChatHistoryTurn[] = []
): Promise<void> {
  try {
    const res = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: prompt,
        session_id: sessionId,
        language,
        history,
      }),
      signal,
    });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => res.statusText);
        callbacks.onTextDelta(
          `⚠️ **Foundry Backend Error (${res.status}):** ${errText}`
        );
        callbacks.onAgentActive(null);
        callbacks.onDone();
        return;
      }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const steps: AgentActivityStep[] = [];

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n\n");
            buffer = lines.pop() || "";

            for (const chunk of lines) {
              const line = chunk.trim();
              if (!line.startsWith("data:")) continue;
              const jsonStr = line.replace(/^data:\s*/, "");
              if (jsonStr === "[DONE]") continue;
              const evt = JSON.parse(jsonStr);

              if (evt.type === "agent_active") {
                callbacks.onAgentActive(evt.agent as AgentId);
              } else if (evt.type === "agent_step") {
                const idx = steps.findIndex((s) => s.id === evt.step.id);
                if (idx >= 0) steps[idx] = evt.step;
                else steps.push(evt.step);
                callbacks.onStepUpdate([...steps]);
              } else if (evt.type === "text_delta") {
                callbacks.onTextDelta(evt.text);
              } else if (evt.type === "citations") {
                callbacks.onCitations(evt.items);
              } else if (evt.type === "suggestions") {
                callbacks.onSuggestions(evt.items);
              }
            }
          }
          callbacks.onAgentActive(null);
          callbacks.onDone();
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === "AbortError") {
            callbacks.onAgentActive(null);
            callbacks.onDone();
            return;
          }
    callbacks.onTextDelta(
              `⚠️ **Network Error:** ${err instanceof Error ? err.message : "Could not reach /api/chat"
              }`
            );
          callbacks.onAgentActive(null);
          callbacks.onDone();
        }
      }

      export interface SttResult {
        text: string | null;
        error?: string;
      }

      /**
       * Pure Microsoft Foundry / Azure Speech-to-Text call via /api/stt
       */
      export async function transcribeAudioBlob(
        blob: Blob,
        language: AppLanguage
      ): Promise<SttResult> {
        try {
          const formData = new FormData();
          formData.append("file", blob, "recording.wav");
          formData.append("language", language);
          const res = await fetch(`${API_BASE}/api/stt`, {
            method: "POST",
            body: formData,
          });
          if (res.ok) {
            const data = await res.json();
            return { text: data.text || null, error: data.error };
          }
          return { text: null, error: `HTTP ${res.status}` };
        } catch (err: unknown) {
          return {
            text: null,
            error: err instanceof Error ? err.message : "Network error",
          };
        }
      }

      export interface TtsResult {
        audioUrl: string | null;
        error?: string;
      }

      /**
       * Pure Azure Speech Service Neural Text-to-Speech call via /api/tts
       */
      export async function synthesizeSpeechAudio(
        text: string,
        language: AppLanguage
      ): Promise<TtsResult> {
        try {
          const res = await fetch(`${API_BASE}/api/tts`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, language }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            return {
              audioUrl: null,
              error: data.error || `TTS HTTP ${res.status}`,
            };
          }
          const blob = await res.blob();
          const audioUrl = URL.createObjectURL(blob);
          return { audioUrl };
        } catch (err: unknown) {
          return {
            audioUrl: null,
            error: err instanceof Error ? err.message : "TTS Network error",
          };
        }
      }
