"use client";

import React, { useState, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AppLanguage, ChatMessage, CitationItem } from "@/lib/types";
import { AGENTS, synthesizeSpeechAudio } from "@/lib/api";

interface MessageBubbleProps {
  message: ChatMessage;
  isDark: boolean;
  language?: AppLanguage;
  onSelectSuggestion: (text: string) => void;
}

export default function MessageBubble({
  message,
  isDark,
  language = "mix",
  onSelectSuggestion,
}: MessageBubbleProps) {
  const [selectedCitation, setSelectedCitation] = useState<CitationItem | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingTts, setIsLoadingTts] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (message.role === "user") {
    return (
      <div className="flex justify-end mb-6 animate-slide-up">
        <div className="max-w-[85%] sm:max-w-[72%] rounded-3xl rounded-br-md px-5 py-3 text-sm leading-relaxed text-white bg-indigo-600 shadow-xs">
          {message.content}
        </div>
      </div>
    );
  }

  const activeAgentInfo = message.activeAgent
    ? AGENTS[message.activeAgent]
    : null;
  const steps = message.agentSteps || [];
  const citations = message.citations || [];
  const usedAgents = steps.filter((s) => s.agentId !== "orchestrator");

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

      /**
       * 100% Pure Azure Speech Service Neural Text-to-Speech via /api/tts (NO window.speechSynthesis mock!)
       */
      const handleSpeak = async () => {
        setTtsError(null);

        if (isSpeaking && audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
          audioRef.current = null;
          setIsSpeaking(false);
          return;
        }

        setIsLoadingTts(true);
        const res = await synthesizeSpeechAudio(message.content, language);
        setIsLoadingTts(false);

        if (res.error || !res.audioUrl) {
          setTtsError(res.error || "Could not synthesize audio");
          return;
        }

        const audio = new Audio(res.audioUrl);
        audioRef.current = audio;
        setIsSpeaking(true);

        audio.onended = () => {
          setIsSpeaking(false);
          URL.revokeObjectURL(res.audioUrl!);
          audioRef.current = null;
        };

        audio.onerror = () => {
          setIsSpeaking(false);
          URL.revokeObjectURL(res.audioUrl!);
          audioRef.current = null;
          setTtsError("Audio playback error");
        };

        await audio.play();
      };

      const processedContent = message.content.replace(
        /\[(\d+)\]/g,
        (_, num) => `[${num}](#cite-${num})`
      );

      return (
        <div className="flex gap-3.5 mb-8 animate-slide-up">
          {/* Assistant Icon */}
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shrink-0 mt-0.5">
            <i
              className={`bi ${message.isStreaming ? "bi-stars animate-spin" : "bi-stars"
                } text-sm`}
            />
          </div>

          <div className="flex-1 min-w-0">
            {/* Clean single-line agent status indicator */}
            {message.isStreaming && activeAgentInfo ? (
              <div className="inline-flex items-center gap-2 mb-2 text-xs font-medium text-indigo-400">
                <span
                  style={{ backgroundColor: activeAgentInfo.color }}
                  className="w-2 h-2 rounded-full animate-ping"
                />
                <span>{activeAgentInfo.name} is working…</span>
              </div>
            ) : (
              usedAgents.length > 0 && (
                <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                  {usedAgents.map((st) => {
                    const ag = AGENTS[st.agentId];
                    return (
                      <span
                        key={st.id}
                        style={{
                          backgroundColor: isDark ? ag.bgDark : ag.bgLight,
                          color: ag.color,
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                      >
                        <i className={`bi ${ag.icon}`} />
                        {ag.shortName}
                      </span>
                    );
                  })}
                </div>
              )
            )}

            {/* Clean Response Body */}
            <div
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-color)",
              }}
              className="rounded-3xl rounded-tl-md border px-5 py-4 text-sm leading-relaxed"
            >
              {message.content ? (
                <div className="prose prose-sm max-w-none space-y-3">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      h3: ({ children }) => (
                        <h3 className="text-base font-semibold mt-2 mb-1.5">
                          {children}
                        </h3>
                      ),
                      p: ({ children }) => (
                        <p className="leading-relaxed mb-2.5 last:mb-0">
                          {children}
                        </p>
                      ),
                      ul: ({ children }) => (
                        <ul className="list-disc pl-5 space-y-1 my-2">
                          {children}
                        </ul>
                      ),
                      ol: ({ children }) => (
                        <ol className="list-decimal pl-5 space-y-1 my-2">
                          {children}
                        </ol>
                      ),
                      table: ({ children }) => (
                        <div className="overflow-x-auto my-3 rounded-xl border border-slate-500/20">
                          <table className="w-full text-left border-collapse text-xs">
                            {children}
                          </table>
                        </div>
                      ),
                      th: ({ children }) => (
                        <th
                          style={{ backgroundColor: "var(--bg-tertiary)" }}
                          className="px-3 py-2 font-semibold border-b border-slate-500/20"
                        >
                          {children}
                        </th>
                      ),
                      td: ({ children }) => (
                        <td className="px-3 py-2 border-b border-slate-500/10">
                          {children}
                        </td>
                      ),
                      a: ({ href, children }) => {
                        if (href?.startsWith("#cite-")) {
                          const idx = parseInt(href.replace("#cite-", ""), 10);
                          const cite = citations.find((c) => c.index === idx);
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                cite &&
                                setSelectedCitation(
                                  selectedCitation?.index === idx ? null : cite
                                )
                              }
                              className="btn-interactive inline-flex items-center justify-center mx-0.5 px-1.5 py-0.2 rounded-md text-[11px] font-bold bg-indigo-500/15 text-indigo-500 hover:bg-indigo-500 hover:text-white cursor-pointer"
                            >
                              [{idx}]
                            </button>
                          );
                        }
                        return (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-500 underline"
                          >
                            {children}
                          </a>
                        );
                      },
                    }}
                  >
                    {processedContent}
                  </ReactMarkdown>
                </div>
              ) : (
                <div
                  style={{ color: "var(--text-muted)" }}
                  className="flex items-center gap-2 text-xs py-1"
                >
                  <i className="bi bi-three-dots animate-pulse text-base text-indigo-500" />
                  <span>Thinking…</span>
                </div>
              )}

              {/* Citation Preview Box when a citation [1] is clicked */}
              {selectedCitation && (
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--accent-primary)",
                  }}
                  className="mt-3.5 p-3 rounded-2xl border-l-4 animate-slide-up text-xs"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold">
                      [{selectedCitation.index}] {selectedCitation.title}
                      {selectedCitation.page
                        ? ` (Page ${selectedCitation.page})`
                        : ""}
                    </span>
                    <button
                      onClick={() => setSelectedCitation(null)}
                      className="opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <i className="bi bi-x-lg" />
                    </button>
                  </div>
                  <p
                    style={{ color: "var(--text-secondary)" }}
                    className="italic leading-relaxed"
                  >
                    &ldquo;{selectedCitation.snippet}&rdquo;
                  </p>
                </div>
              )}

              {/* Clean Sources Pills */}
              {citations.length > 0 && (
                <div
                  style={{ borderColor: "var(--border-color)" }}
                  className="mt-3.5 pt-3 border-t flex flex-wrap gap-1.5"
                >
                  {citations.map((cite) => {
                    const isSelected = selectedCitation?.index === cite.index;
                    return (
                      <button
                        key={cite.index}
                        onClick={() =>
                          setSelectedCitation(isSelected ? null : cite)
                        }
                        style={{
                          backgroundColor: isSelected
                            ? "var(--accent-Soft)"
                            : "var(--bg-tertiary)",
                          borderColor: isSelected
                            ? "var(--accent-primary)"
                            : "var(--border-color)",
                        }}
                        className="btn-interactive flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] max-w-xs cursor-pointer"
                      >
                        <span className="font-bold text-indigo-500">
                          [{cite.index}]
                        </span>
                        <span className="truncate">{cite.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Simple Action Bar */}
            {!message.isStreaming && message.content && (
              <div
                style={{ color: "var(--text-muted)" }}
                className="flex items-center gap-3 mt-1.5 px-1 text-xs"
              >
                <button
                  onClick={handleCopy}
                  className="btn-interactive flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
                >
                  <i
                    className={`bi ${copied ? "bi-check2 text-emerald-500" : "bi-copy"
                      }`}
                  />
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  onClick={handleSpeak}
                  disabled={isLoadingTts}
                  className="btn-interactive flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-500/10 cursor-pointer disabled:opacity-50"
                  title="Read aloud with Azure Neural Text-to-Speech"
                >
                  <i
                    className={`bi ${
                      isLoadingTts
                        ? "bi-hourglass-split animate-spin"
                        : isSpeaking
                        ? "bi-stop-circle-fill text-rose-500"
                        : "bi-volume-up"
                    }`}
                  />
                  <span>
                    {isLoadingTts
                      ? "Synthesizing…"
                      : isSpeaking
                        ? "Stop"
                        : "Listen"}
                  </span>
                </button>
                {ttsError && (
                  <span className="text-rose-400 text-[11px]">{ttsError}</span>
                )}
              </div>
            )}

            {/* Follow-up Suggestion Chips */}
            {!message.isStreaming &&
              message.suggestions &&
              message.suggestions.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {message.suggestions.map((sug, i) => (
                    <button
                      key={i}
                      onClick={() => onSelectSuggestion(sug)}
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border-color)",
                        color: "var(--text-secondary)",
                      }}
                      className="btn-interactive px-3 py-1.5 rounded-full border text-xs hover:border-indigo-500 hover:text-indigo-500 cursor-pointer"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
          </div>
        </div>
      );
    }
