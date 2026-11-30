"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import MessageBubble from "@/components/MessageBubble";
import Composer from "@/components/Composer";
import AgentLiveDrawer from "@/components/AgentLiveDrawer";
import LiveVoiceDock from "@/components/LiveVoiceDock";
import {
  AgentId,
  AgentActivityStep,
  AppLanguage,
  ChatMessage,
  CitationItem,
} from "@/lib/types";
import {
  LANGUAGE_OPTIONS,
  SAMPLE_QUESTIONS,
  streamChatResponse,
} from "@/lib/api";

export default function HomePage() {
  const [isDark, setIsDark] = useState<boolean>(true);
  const [language, setLanguage] = useState<AppLanguage>("mix");
  const [liveVoiceOpen, setLiveVoiceOpen] = useState<boolean>(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string>(() => `session-${Date.now()}`);
  const [input, setInput] = useState<string>("");
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [activeAgent, setActiveAgent] = useState<AgentId | null>(null);
  const [latestSteps, setLatestSteps] = useState<AgentActivityStep[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [isDark]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isStreaming, liveVoiceOpen]);

  // 1. User speech committed (keyed by Foundry item_id, placed before any currently streaming AI reply)
  const handleLiveUserSpeech = useCallback(
    (itemId: string, transcript: string) => {
      const msgId = `live-user-${itemId}`;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msgId)) return prev;
        const userMsg: ChatMessage = {
          id: msgId,
          role: "user",
          content: transcript,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };
        // If the AI already started streaming its reply before the user's Whisper transcript arrived, insert user bubble right before that streaming AI bubble!
        const lastIdx = prev.length - 1;
        if (
          lastIdx >= 0 &&
          prev[lastIdx].role === "assistant" &&
          prev[lastIdx].isStreaming
        ) {
          return [...prev.slice(0, lastIdx), userMsg, prev[lastIdx]];
        }
        return [...prev, userMsg];
      });
    },
    []
  );

  // 2. Assistant transcript delta (creates the assistant bubble ONLY when actual words arrive, keyed by responseId)
  const handleLiveAssistantDelta = useCallback(
    (responseId: string, delta: string) => {
      const msgId = `live-ai-${responseId}`;
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === msgId);
        if (!exists) {
          const newAiMsg: ChatMessage = {
            id: msgId,
            role: "assistant",
            content: delta,
            timestamp: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            activeAgent: "orchestrator",
            agentSteps: [],
            citations: [],
            isStreaming: true,
          };
          return [...prev, newAiMsg];
        }
        return prev.map((m) =>
          m.id === msgId ? { ...m, content: m.content + delta } : m
        );
      });
    },
    []
  );

  const handleLiveAssistantCitations = useCallback(
    (responseId: string, citations: CitationItem[]) => {
      const msgId = `live-ai-${responseId}`;
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, citations } : m))
      );
    },
    []
  );

  const handleLiveAssistantDone = useCallback((responseId?: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        !responseId || m.id === `live-ai-${responseId}`
          ? { ...m, isStreaming: false, activeAgent: null }
          : m
      )
    );
  }, []);

  const handleLiveStepUpdate = useCallback((steps: AgentActivityStep[]) => {
    setLatestSteps(steps);
  }, []);

  const handleSend = async (overrideText?: string) => {
    const prompt = (overrideText ?? input).trim();
    if (!prompt || isStreaming) return;

    setInput("");

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: prompt,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const assistantMsgId = `ai-${Date.now() + 1}`;
    const initialAiMsg: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      activeAgent: "orchestrator",
      agentSteps: [],
      citations: [],
      suggestions: [],
      isStreaming: true,
    };

    const historyForRequest = messages
      .filter((m) => m.content.trim().length > 0 && !m.isStreaming)
      .slice(-12)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    setMessages((prev) => [...prev, userMsg, initialAiMsg]);
    setIsStreaming(true);
    setActiveAgent("orchestrator");
    setLatestSteps([]);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamChatResponse(
      prompt,
      sessionId,
      language,
      {
        onAgentActive: (ag) => {
          setActiveAgent(ag);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, activeAgent: ag } : m
            )
          );
        },
        onStepUpdate: (steps) => {
          setLatestSteps(steps);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, agentSteps: steps } : m
            )
          );
        },
        onTextDelta: (delta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: m.content + delta }
                : m
            )
          );
        },
        onCitations: (citations) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, citations } : m
            )
          );
        },
        onSuggestions: (suggestions) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, suggestions } : m
            )
          );
        },
        onDone: () => {
          setIsStreaming(false);
          setActiveAgent(null);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, isStreaming: false, activeAgent: null }
                : m
            )
          );
        },
      },
      controller.signal,
      historyForRequest
    );
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveAgent(null);
  };

  const handleResetChat = () => {
    if (isStreaming) handleStop();
    setMessages([]);
    setLatestSteps([]);
    setSessionId(`session-${Date.now()}`);
  };

  const showStartScreen = messages.length === 0 && !liveVoiceOpen;

  return (
    <div className="flex h-screen w-screen overflow-hidden hero-ambient-bg">
      {/* MAIN CHAT COLUMN */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Clean Minimal Top Bar with Language Selector */}
        <header
          style={{
            backgroundColor: "var(--bg-glass)",
            borderColor: "var(--border-color)",
          }}
          className="h-14 border-b backdrop-blur-md px-4 sm:px-6 flex items-center justify-between shrink-0 z-20"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white">
              <i className="bi bi-stars text-xs" />
            </div>
            <span className="font-semibold text-sm">
              Foundry Agent Showcase
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!showStartScreen && (
              <button
                onClick={handleResetChat}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--text-secondary)",
                }}
                className="btn-interactive flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                title="Start a new chat"
              >
                <i className="bi bi-arrow-counterclockwise" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            )}

            {/* Header Language Selector (Mix, EN, BM, 中文, தமிழ்) */}
            <div
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-color)",
              }}
              className="flex items-center p-1 rounded-xl border gap-0.5"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    onClick={() => setLanguage(opt.code)}
                    style={{
                      backgroundColor: active
                        ? "var(--accent-primary)"
                        : "transparent",
                      color: active ? "#ffffff" : "var(--text-secondary)",
                    }}
                    className="btn-interactive px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                    title={opt.label}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Light / Dark Mode Button */}
            <button
              onClick={() => setIsDark(!isDark)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-primary)",
              }}
              className="btn-interactive w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              <i
                className={`bi ${
                  isDark
                    ? "bi-sun-fill text-amber-400"
                    : "bi-moon-stars-fill text-indigo-600"
                } text-sm`}
              />
            </button>
          </div>
        </header>

        {showStartScreen ? (
          /* CENTERED GEMINI START SCREEN */
          <main className="flex-1 flex flex-col items-center justify-center px-4 pb-10 select-none animate-slide-up">
            <h1
              style={{ color: "var(--text-primary)" }}
              className="text-2xl sm:text-3xl font-normal tracking-tight mb-7 text-center"
            >
              Where should we start?
            </h1>

            {/* Centered Pill Composer */}
            <div className="w-full max-w-2xl mb-7">
              <Composer
                input={input}
                setInput={setInput}
                onSend={(txt) => handleSend(txt)}
                onStop={handleStop}
                isStreaming={isStreaming}
                onOpenLiveVoice={() => setLiveVoiceOpen(true)}
                language={language}
              />
            </div>

            {/* Minimalist Sample Prompt Rows below the Composer */}
            <div className="w-full max-w-2xl space-y-1.5 px-2">
              {SAMPLE_QUESTIONS.map((sq) => (
                <button
                  key={sq.id}
                  onClick={() => handleSend(sq.prompt)}
                  title={sq.prompt}
                  style={{ color: "var(--text-secondary)" }}
                  className="btn-interactive w-full flex items-start gap-3 px-4 py-2.5 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-500/10 hover:text-blue-400 cursor-pointer"
                >
                  <i
                    className={`bi ${sq.icon} text-sm opacity-75 shrink-0 mt-0.5`}
                  />
                  <span className="leading-relaxed">{sq.prompt}</span>
                </button>
              ))}
            </div>
          </main>
        ) : (
          /* UNIFIED CHAT INTERFACE (Used for BOTH text chat AND Real-Time Voice Live!) */
          <>
            <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
              <div className="max-w-3xl mx-auto pt-2 pb-4">
                {messages.length === 0 && liveVoiceOpen && (
                  <div
                    style={{ color: "var(--text-secondary)" }}
                    className="py-12 text-center text-sm animate-slide-up"
                  >
                    Speak naturally—you can interrupt the agent midway while it
                    is replying, and its live transcript will stream right here.
                  </div>
                )}
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isDark={isDark}
                    language={language}
                    onSelectSuggestion={(text) => handleSend(text)}
                  />
                ))}
                <div ref={chatEndRef} />
              </div>
            </main>

            {liveVoiceOpen ? (
              <LiveVoiceDock
                language={language}
                history={messages}
                onUserSpeechCommitted={handleLiveUserSpeech}
                onAssistantTranscriptDelta={handleLiveAssistantDelta}
                onAssistantCitations={handleLiveAssistantCitations}
                onAssistantTurnDone={handleLiveAssistantDone}
                onAgentActiveChange={setActiveAgent}
                onAgentStepUpdate={handleLiveStepUpdate}
                onCloseLiveMode={() => setLiveVoiceOpen(false)}
              />
            ) : (
              <div className="pb-4 pt-1">
                <Composer
                  input={input}
                  setInput={setInput}
                  onSend={(txt) => handleSend(txt)}
                  onStop={handleStop}
                  isStreaming={isStreaming}
                  onOpenLiveVoice={() => setLiveVoiceOpen(true)}
                  language={language}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* RIGHT PANEL: MULTI-AGENT LIVE VIEW */}
      <AgentLiveDrawer
        activeAgent={activeAgent}
        recentSteps={latestSteps}
        isDark={isDark}
      />
    </div>
  );
}
