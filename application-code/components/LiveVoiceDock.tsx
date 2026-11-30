"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  AgentActivityStep,
  AgentId,
  AppLanguage,
  ChatMessage,
  CitationItem,
} from "@/lib/types";

interface LiveVoiceDockProps {
  language: AppLanguage;
  history?: ChatMessage[];
  onUserSpeechCommitted: (itemId: string, transcript: string) => void;
  onAssistantTranscriptDelta: (responseId: string, delta: string) => void;
  onAssistantCitations: (responseId: string, citations: CitationItem[]) => void;
  onAssistantTurnDone: (responseId?: string) => void;
  onAgentActiveChange: (agentId: AgentId | null) => void;
  onAgentStepUpdate: (steps: AgentActivityStep[]) => void;
  onCloseLiveMode: () => void;
}

/**
 * Downsamples Float32 Web Audio buffer to 24kHz Int16 PCM base64 string for Foundry Voice Live WebSocket
 */
function float32ToPcm16Base64(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 24000
): string {
  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const pcm16 = new Int16Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcIdx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[srcIdx]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decodes base64 PCM16 (24kHz mono) from Foundry Voice Live into a Float32Array for Web Audio playback
 */
function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768.0;
  }
  return float32;
}

export default function LiveVoiceDock({
  language,
  history = [],
  onUserSpeechCommitted,
  onAssistantTranscriptDelta,
  onAssistantCitations,
  onAssistantTurnDone,
  onAgentActiveChange,
  onAgentStepUpdate,
  onCloseLiveMode,
}: LiveVoiceDockProps) {
  const [connState, setConnState] = useState<
    "connecting" | "listening" | "thinking" | "speaking" | "error"
  >("connecting");
  const [isMuted, setIsMuted] = useState(false);
  const [liveCaption, setLiveCaption] = useState(
    "Connecting to Foundry Voice Live…"
  );
  const [audioLevel, setAudioLevel] = useState(0.25);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextPlayTimeRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(false);
  const languageRef = useRef<AppLanguage>(language);
  const historyRef = useRef<ChatMessage[]>(history);
  const stepsRef = useRef<AgentActivityStep[]>([]);
  const seenUserItemsRef = useRef<Set<string>>(new Set());
  const pendingCitationsRef = useRef<CitationItem[]>([]);
  const activeResponseIdRef = useRef<string>("resp-default");

  // Keep latest callbacks in refs so the WebSocket effect NEVER re-mounts when parent state updates!
  const callbacksRef = useRef({
    onUserSpeechCommitted,
    onAssistantTranscriptDelta,
    onAssistantCitations,
    onAssistantTurnDone,
    onAgentActiveChange,
    onAgentStepUpdate,
  });

  useEffect(() => {
    callbacksRef.current = {
      onUserSpeechCommitted,
      onAssistantTranscriptDelta,
      onAssistantCitations,
      onAssistantTurnDone,
      onAgentActiveChange,
      onAgentStepUpdate,
    };
  });

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const flushPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (audioCtxRef.current) {
      nextPlayTimeRef.current = audioCtxRef.current.currentTime;
    }
  }, []);

  const playPcm16Delta = useCallback((base64Delta: string) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    const floatSamples = base64Pcm16ToFloat32(base64Delta);
    if (floatSamples.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, floatSamples.length, 24000);
    audioBuffer.getChannelData(0).set(floatSamples);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.01, nextPlayTimeRef.current);
    source.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter(
        (s) => s !== source
      );
      if (activeSourcesRef.current.length === 0) {
        setConnState("listening");
      }
    };
  }, []);

  // Single mount-only effect with strict local `cancelled` guard so React StrictMode never opens 2 WebSockets!
  useEffect(() => {
    let cancelled = false;
    let localWs: WebSocket | null = null;
    let localStream: MediaStream | null = null;
    let localAudioCtx: AudioContext | null = null;
    let localProcessor: ScriptProcessorNode | null = null;

    const pushStep = (step: AgentActivityStep) => {
      const list = [...stepsRef.current];
      const idx = list.findIndex((s) => s.id === step.id);
      if (idx >= 0) list[idx] = step;
      else list.push(step);
      stepsRef.current = list;
      callbacksRef.current.onAgentStepUpdate(list);
    };

    const cleanupLocal = () => {
      cancelled = true;
      flushPlaybackQueue();

      if (localProcessor) {
        try {
          localProcessor.disconnect();
        } catch {
          // ignore
        }
        localProcessor = null;
      }
      if (localStream) {
        localStream.getTracks().forEach((t) => t.stop());
        localStream = null;
      }
      if (localWs) {
        try {
          localWs.onopen = null;
          localWs.onmessage = null;
          localWs.onerror = null;
          localWs.onclose = null;
          localWs.close();
        } catch {
          // ignore
        }
        localWs = null;
      }
      if (localAudioCtx) {
        localAudioCtx.close().catch(() => {});
        localAudioCtx = null;
      }
      wsRef.current = null;
      micStreamRef.current = null;
      audioCtxRef.current = null;
      processorRef.current = null;
      callbacksRef.current.onAgentActiveChange(null);
    };

    const initRealtimeVoice = async () => {
      try {
        const cfgRes = await fetch("/api/live-session");
        const cfg = await cfgRes.json();
        if (cancelled) return;

        if (!cfgRes.ok || cfg.error) {
          setConnState("error");
          setLiveCaption(cfg.error || "Could not initialize Voice Live");
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStream = stream;
        micStreamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioCtx();
        localAudioCtx = audioCtx;
        audioCtxRef.current = audioCtx;
        nextPlayTimeRef.current = audioCtx.currentTime;

        const connectSocket = (useFallback = false) => {
          if (cancelled) return;
          const targetUrl = useFallback
            ? cfg.openaiRealtimeWsUrl
            : cfg.voiceLiveWsUrl;

          const ws = new WebSocket(targetUrl);
          localWs = ws;
          wsRef.current = ws;

          ws.onopen = () => {
            if (cancelled) {
              ws.close();
              return;
            }
            setConnState("listening");
            setLiveCaption("Listening… speak naturally (interrupt anytime)");
            callbacksRef.current.onAgentActiveChange("orchestrator");

            const currentLang = languageRef.current;
            const langHint =
              currentLang === "ms-MY"
                ? "Always converse in Bahasa Melayu."
                : currentLang === "zh-CN"
                ? "请始终使用中文交流。"
                : currentLang === "ta-MY"
                ? "எப்போதும் தமிழில் உரையாடுங்கள்."
                : currentLang === "en-US"
                ? "Always converse in English."
                : "Match the user's spoken language naturally (Bahasa Melayu, English, Chinese, Tamil, or mixed language).";

            const priorTurnsText = (historyRef.current || [])
              .filter((m) => m.content.trim().length > 0 && !m.isStreaming)
              .slice(-10)
              .map(
                (m) =>
                  `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`
              )
              .join("\n");
            const historyContext = priorTurnsText
              ? `\n\nPrevious conversation history in this session:\n${priorTurnsText}`
              : "";

            const sessionUpdate = {
              type: "session.update",
              session: {
                modalities: ["text", "audio"],
                instructions: `${cfg.instructions}\nLanguage preference: ${langHint}${historyContext}`,
                voice: useFallback
                  ? "alloy"
                  : {
                      name: cfg.dragonVoice || "en-US-Ava:DragonHDLatestNeural",
                      type: "azure-standard",
                    },
                input_audio_format: "pcm16",
                output_audio_format: "pcm16",
                input_audio_transcription: {
                  model: "whisper-1",
                },
                turn_detection: {
                  type: "server_vad",
                  threshold: 0.55,
                  prefix_padding_ms: 300,
                  silence_duration_ms: 650,
                  create_response: true,
                },
                tools: [
                  {
                    type: "function",
                    name: "consult_specialist_agent",
                    description:
                      "Consults one of the 3 Foundry specialist agents (knowledge, advisor, or navigator) for grounded answers.",
                    parameters: {
                      type: "object",
                      properties: {
                        target: {
                          type: "string",
                          enum: ["knowledge", "advisor", "navigator"],
                          description:
                            "knowledge = PDFs/guidelines; advisor = grant eligibility & SQL rules; navigator = agency websites & portals",
                        },
                        question: {
                          type: "string",
                          description:
                            "Specific question to ask the specialist agent",
                        },
                      },
                      required: ["target", "question"],
                    },
                  },
                ],
                tool_choice: "auto",
              },
            };

            ws.send(JSON.stringify(sessionUpdate));

            const micSource = audioCtx.createMediaStreamSource(stream);
            const processor = audioCtx.createScriptProcessor(4096, 1, 1);
            localProcessor = processor;
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (
                cancelled ||
                isMutedRef.current ||
                ws.readyState !== WebSocket.OPEN
              ) {
                return;
              }
              const inputSamples = e.inputBuffer.getChannelData(0);

              let sumSq = 0;
              for (let i = 0; i < inputSamples.length; i += 4) {
                sumSq += inputSamples[i] * inputSamples[i];
              }
              const rms = Math.sqrt(sumSq / (inputSamples.length / 4));
              setAudioLevel(Math.min(1, 0.22 + rms * 4.2));

              const b64 = float32ToPcm16Base64(
                inputSamples,
                audioCtx.sampleRate,
                24000
              );
              ws.send(
                JSON.stringify({
                  type: "input_audio_buffer.append",
                  audio: b64,
                })
              );
            };

            micSource.connect(processor);
            processor.connect(audioCtx.destination);
          };

          ws.onmessage = async (evt) => {
            if (cancelled) return;
            let msg: Record<string, unknown>;
            try {
              msg = JSON.parse(evt.data);
            } catch {
              return;
            }

            const eventType = msg.type as string;

            // Track active response ID so each assistant turn goes into its own distinct chat bubble
            if (eventType === "response.created") {
              const respObj = msg.response as
                | { id?: string }
                | undefined;
              if (respObj?.id) {
                activeResponseIdRef.current = respObj.id;
              }
            }

            // 1. REAL-TIME BARGE-IN: User started speaking -> immediately stop AI audio mid-sentence!
            else if (eventType === "input_audio_buffer.speech_started") {
              flushPlaybackQueue();
              callbacksRef.current.onAssistantTurnDone(
                activeResponseIdRef.current
              );
              setConnState("listening");
              setLiveCaption("Listening…");
              callbacksRef.current.onAgentActiveChange("orchestrator");
            }

            // 2. User stopped speaking
            else if (eventType === "input_audio_buffer.speech_stopped") {
              setConnState("thinking");
              setLiveCaption("Thinking…");
            }

            // 3. User speech transcription completed -> deduplicate by item_id & add user bubble
            else if (
              eventType ===
              "conversation.item.input_audio_transcription.completed"
            ) {
              const itemId =
                (msg.item_id as string) || `item-${Date.now()}`;
              const transcript = ((msg.transcript as string) || "").trim();
              if (transcript && !seenUserItemsRef.current.has(itemId)) {
                seenUserItemsRef.current.add(itemId);
                setLiveCaption(transcript);
                callbacksRef.current.onUserSpeechCommitted(
                  itemId,
                  transcript
                );
              }
            }

            // 4. Streaming AI Voice Audio Delta -> play immediately (do NOT create an empty text bubble yet!)
            else if (
              eventType === "response.audio.delta" ||
              eventType === "response.output_audio.delta"
            ) {
              const b64Audio = (msg.delta as string) || "";
              if (b64Audio) {
                setConnState("speaking");
                playPcm16Delta(b64Audio);
              }
            }

            // 5. Streaming AI Audio Transcript Delta -> creates/updates the bubble ONLY when real words arrive!
            else if (
              eventType === "response.audio_transcript.delta" ||
              eventType === "response.output_audio_transcript.delta"
            ) {
              const deltaText = (msg.delta as string) || "";
              const respId =
                (msg.response_id as string) ||
                activeResponseIdRef.current;
              if (deltaText) {
                callbacksRef.current.onAssistantTranscriptDelta(
                  respId,
                  deltaText
                );
                if (pendingCitationsRef.current.length > 0) {
                  callbacksRef.current.onAssistantCitations(
                    respId,
                    pendingCitationsRef.current
                  );
                  pendingCitationsRef.current = [];
                }
              }
            }

            // 6. Specialist Agent Function Tool Call -> light up Multi-Agent Live View & run specialist!
            else if (
              eventType === "response.function_call_arguments.done"
            ) {
              const fnName = msg.name as string;
              const callId = msg.call_id as string;
              if (fnName === "consult_specialist_agent") {
                let args: {
                  target?: "knowledge" | "advisor" | "navigator";
                  question?: string;
                } = {};
                try {
                  args = JSON.parse((msg.arguments as string) || "{}");
                } catch {
                  args = { target: "knowledge", question: "" };
                }

                const targetId = args.target || "knowledge";
                const question = args.question || "";
                const t0 = Date.now();

                callbacksRef.current.onAgentActiveChange(targetId);
                setLiveCaption(`Consulting ${targetId} specialist agent…`);
                pushStep({
                  id: `live-step-${targetId}-${t0}`,
                  agentId: targetId,
                  action: `Live Voice asked: "${question}"`,
                  status: "working",
                });

                const toolRes = await fetch("/api/live-session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ target: targetId, question }),
                });
                const toolData = await toolRes.json();
                if (cancelled) return;

                pushStep({
                  id: `live-step-${targetId}-${t0}`,
                  agentId: targetId,
                  action: `Replied to Voice Live Orchestrator (${
                    toolData.agentName || targetId
                  })`,
                  status: "done",
                  durationMs: Date.now() - t0,
                });

                if (
                  Array.isArray(toolData.citations) &&
                  toolData.citations.length > 0
                ) {
                  pendingCitationsRef.current = toolData.citations;
                }

                callbacksRef.current.onAgentActiveChange("orchestrator");

                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(
                    JSON.stringify({
                      type: "conversation.item.create",
                      item: {
                        type: "function_call_output",
                        call_id: callId,
                        output: JSON.stringify({
                          answer: toolData.answer || "",
                        }),
                      },
                    })
                  );
                  ws.send(JSON.stringify({ type: "response.create" }));
                }
              }
            }

            // 7. Response turn finished
            else if (eventType === "response.done") {
              const respObj = msg.response as
                | { id?: string }
                | undefined;
              callbacksRef.current.onAssistantTurnDone(
                respObj?.id || activeResponseIdRef.current
              );
              callbacksRef.current.onAgentActiveChange(null);
            }
          };

          ws.onerror = () => {
            if (!useFallback && !cancelled) {
              try {
                ws.close();
              } catch {
                // ignore
              }
              connectSocket(true);
            } else if (!cancelled) {
              setConnState("error");
              setLiveCaption(
                "Voice Live WebSocket error. Check Foundry endpoint/key."
              );
            }
          };
        };

        connectSocket(false);
      } catch (err: unknown) {
        if (!cancelled) {
          setConnState("error");
          setLiveCaption(
            err instanceof Error
              ? err.message
              : "Microphone permission required for Live Voice."
          );
        }
      }
    };

    initRealtimeVoice();

    return () => {
      cleanupLocal();
    };
  }, [flushPlaybackQueue, playPcm16Delta]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (next) {
      setLiveCaption("Microphone muted");
    } else {
      setLiveCaption("Listening… speak naturally (interrupt anytime)");
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 pb-5 pt-2 select-none animate-slide-up">
      {/* 1. GEMINI PHONE-STYLE ITALIC LIVE CAPTION BOX */}
      <div
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-color)",
        }}
        className="w-full rounded-2xl border px-5 py-3.5 mb-4 flex items-center justify-between"
      >
        <span
          style={{ color: "var(--text-primary)" }}
          className="italic text-sm sm:text-base truncate"
        >
          {liveCaption}
        </span>
        <span className="ml-3 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          LIVE
        </span>
      </div>

      {/* 2. BOTTOM CONTROL ROW: AURORA PILL + MIC + CLOSE */}
      <div className="flex items-center justify-center gap-4">
        <div
          onClick={() => {
            if (connState === "speaking") {
              flushPlaybackQueue();
              setConnState("listening");
              setLiveCaption("Interrupted — listening…");
            }
          }}
          style={{
            borderColor: "var(--border-color)",
          }}
          className="relative w-40 sm:w-44 h-13 rounded-full bg-[#090b10] border overflow-hidden flex items-center justify-center shadow-lg cursor-pointer"
          title="Speak anytime to interrupt the agent midway"
        >
          <div
            style={{
              height: `${Math.round(45 + audioLevel * 55)}%`,
              opacity: isMuted ? 0.25 : 0.95,
            }}
            className="gemini-aurora-wave absolute inset-x-0 bottom-0 transition-all duration-100"
          />
          <span className="relative z-10 text-[11px] font-medium tracking-wide text-white/80">
            {connState === "connecting"
              ? "Connecting…"
              : connState === "thinking"
              ? "Thinking…"
              : connState === "speaking"
              ? "Speaking…"
              : connState === "error"
              ? "Error"
              : isMuted
              ? "Muted"
              : "Listening…"}
          </span>
        </div>

        {/* Mic Mute / Unmute Button */}
        <button
          type="button"
          onClick={handleToggleMute}
          style={{
            backgroundColor: isMuted ? "#ef4444" : "var(--bg-tertiary)",
            color: isMuted ? "#ffffff" : "var(--text-primary)",
          }}
          className="btn-interactive w-12 h-12 rounded-full flex items-center justify-center text-base cursor-pointer shadow-sm"
          title={isMuted ? "Unmute microphone" : "Mute microphone"}
        >
          <i className={`bi ${isMuted ? "bi-mic-mute" : "bi-mic"}`} />
        </button>

        {/* Close Live Mode (X) Button */}
        <button
          type="button"
          onClick={onCloseLiveMode}
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
          className="btn-interactive w-12 h-12 rounded-full flex items-center justify-center text-base hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer shadow-sm"
          title="Exit Live mode"
        >
          <i className="bi bi-x-lg" />
        </button>
      </div>
    </div>
  );
}
