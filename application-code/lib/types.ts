export type AgentId = "orchestrator" | "knowledge" | "advisor" | "navigator";

export type AppLanguage = "mix" | "en-US" | "ms-MY" | "zh-CN" | "ta-MY";

export interface LanguageOption {
  code: AppLanguage;
  shortLabel: string;
  label: string;
  speechLocale: string;
}

export interface AgentInfo {
  id: AgentId;
  name: string;
  shortName: string;
  role: string;
  model: string;
  dataSource: string;
  dataIcon: string;
  icon: string;
  color: string;
  bgLight: string;
  bgDark: string;
  borderColor: string;
}

export interface AgentActivityStep {
  id: string;
  agentId: AgentId;
  action: string;
  dataSource?: string;
  detail?: string;
  status: "working" | "done";
  durationMs?: number;
}

export interface CitationItem {
  index: number;
  title: string;
  docType: "pdf" | "portal" | "sql";
  sourceLabel: string;
  page?: number;
  url?: string;
  snippet: string;
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  activeAgent?: AgentId | null;
  agentSteps?: AgentActivityStep[];
  citations?: CitationItem[];
  suggestions?: string[];
  isStreaming?: boolean;
}

export interface SampleQuestion {
  id: string;
  title: string;
  prompt: string;
  category: string;
  targetAgents: AgentId[];
  dataStoreBadge: string;
  icon: string;
  accentColor: string;
}
