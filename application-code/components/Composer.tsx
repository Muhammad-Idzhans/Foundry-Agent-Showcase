"use client";

import React, { useState, useRef, useEffect } from "react";
import { AppLanguage } from "@/lib/types";
import { LANGUAGE_OPTIONS, transcribeAudioBlob } from "@/lib/api";

interface ComposerProps {
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  onSend: (text?: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  onOpenLiveVoice: () => void;
  language: AppLanguage;
}

const TICK_COUNT = 54;

/**
 * Converts a recorded browser audio Blob into 16kHz mono PCM WAV for Azure Speech / Foundry STT
 */
async function convertBlobTo16kWav(blob: Blob): Promise<Blob> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decoded = await decodeCtx.decodeAudioData(arrayBuffer);
  await decodeCtx.close().catch(() => { });

  const targetRate = 16000;
  const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offlineCtx = new OfflineAudioContext(1, frameCount, targetRate);
  const src = offlineCtx.createBufferSource();
  src.buffer = decoded;
  src.connect(offlineCtx.destination);
  src.start(0);
  const rendered = await offlineCtx.startRendering();
  const samples = rendered.getChannelData(0);

  const wavBuffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([wavBuffer], { type: "audio/wav" });
}

export default function Composer({
  input,
  setInput,
  onSend,
  onStop,
  isStreaming,
  onOpenLiveVoice,
  language,
}: ComposerProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [waveBars, setWaveBars] = useState<number[]>(
    Array(TICK_COUNT).fill(4)
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const sendAfterStopRef = useRef<boolean>(false);

  const activeLangOption =
    LANGUAGE_OPTIONS.find((l) => l.code === language) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
}, [input, isRecording]);

const stopAudioVisualizer = () => {
  if (animFrameRef.current) {
    cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current = null;
  }
  if (audioContextRef.current) {
    audioContextRef.current.close().catch(() => { });
    audioContextRef.current = null;
  }
  if (streamRef.current) {
    streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }
  setWaveBars(Array(TICK_COUNT).fill(4));
};

/**
 * 100% Pure Foundry / Azure Speech-to-Text recording (NO browser SpeechRecognition mock!)
 */
const startDictation = async () => {
  setMicError(null);
  sendAfterStopRef.current = false;

  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    setMicError(
      "Microphone API requires HTTPS or localhost in your browser."
    );
    return;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Microphone permission denied";
    setMicError(
      `Microphone access blocked (${msg}). Allow microphone in browser Site Settings.`
    );
    return;
  }

  setIsRecording(true);

  // 1. Live Web Audio API visualizer for the minimalist dotted waveform
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const audioCtx = new AudioCtx();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    source.connect(analyser);
    audioContextRef.current = audioCtx;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const updateWaveform = () => {
      analyser.getByteFrequencyData(dataArray);
      const nextBars: number[] = [];
      for (let i = 0; i < TICK_COUNT; i++) {
        const distFromCenter = Math.abs(i - TICK_COUNT / 2);
        const binIndex = Math.min(
          dataArray.length - 1,
          Math.floor((distFromCenter / (TICK_COUNT / 2)) * 28)
        );
        const val = dataArray[binIndex] || 0;
        const height = Math.max(
          3,
          Math.min(18, Math.round((val / 255) * 18))
        );
        nextBars.push(height);
      }
      setWaveBars(nextBars);
      animFrameRef.current = requestAnimationFrame(updateWaveform);
    };
    animFrameRef.current = requestAnimationFrame(updateWaveform);
  } catch {
    // Visualizer optional
  }

  // 2. Record raw audio -> convert to 16kHz PCM WAV -> send ONLY to /api/stt (Azure Speech / Foundry)
  try {
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      stopAudioVisualizer();
      const shouldSend = sendAfterStopRef.current;
      sendAfterStopRef.current = false;

      if (chunksRef.current.length === 0) return;

            setIsTranscribing(true);
        try {
              const rawBlob = new Blob(chunksRef.current, {
                type: recorder.mimeType || "audio/webm",
              });
              const wavBlob = await convertBlobTo16kWav(rawBlob);
              const result = await transcribeAudioBlob(wavBlob, language);

              if(result.text) {
                const cleanTranscript = result.text.trim();
          setInput((prev) => {
            const merged = prev
              ? `${prev.trim()} ${cleanTranscript}`
              : cleanTranscript;
            if (shouldSend) {
              setTimeout(() => onSend(merged), 0);
            }
            return shouldSend ? "" : merged;
          });
        } else if (result.error) {
          setMicError(result.error);
        }
      } catch (err: unknown) {
        setMicError(
          err instanceof Error ? err.message : "Audio transcription failed"
        );
      } finally {
        setIsTranscribing(false);
      }
    };
    mediaRecorderRef.current = recorder;
    recorder.start();
  } catch (err: unknown) {
    setIsRecording(false);
    stopAudioVisualizer();
    setMicError(
      err instanceof Error ? err.message : "Could not start audio recorder"
    );
  }
};

const stopDictation = (andSend = false) => {
  sendAfterStopRef.current = andSend;

  if (
    mediaRecorderRef.current &&
    mediaRecorderRef.current.state !== "inactive"
  ) {
    mediaRecorderRef.current.stop();
    mediaRecorderRef.current = null;
  } else {
    stopAudioVisualizer();
  }

  setIsRecording(false);
};

const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (isRecording) {
      stopDictation(true);
      return;
    }
      if (input.trim() && !isStreaming) {
        onSend(input.trim());
      }
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-3 sm:px-4">
      <div
        style={{
          backgroundColor: "var(--bg-pill)",
          borderColor: "var(--border-color)",
          boxShadow: "var(--shadow-composer)",
        }}
        className="rounded-full border px-4 py-2 flex items-center gap-3 transition-all"
      >
        {isRecording ? (
          /* MINIMALIST GEMINI MICROPHONE WAVEFORM VIEW */
          <>
            <div className="flex-1 flex flex-col items-center justify-center py-1.5 overflow-hidden">
              <div className="flex items-center justify-center gap-[3px] h-5 w-full max-w-md">
                {waveBars.map((h, idx) => (
                  <span
                    key={idx}
                    style={{
                      height: `${h}px`,
                      backgroundColor:
                        h > 5 ? "var(--text-primary)" : "var(--text-muted)",
                    }}
                    className="w-[2px] rounded-full transition-all duration-75"
                  />
                ))}
              </div>
            </div>

            {/* Stop Recording Square Button (transcribes via Foundry/Azure Speech into input box) */}
            <button
              type="button"
              onClick={() => stopDictation(false)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-primary)",
              }}
              className="btn-interactive w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:opacity-85"
              title="Stop recording and transcribe to text box"
            >
              <i className="bi bi-stop-fill text-sm" />
            </button>

            {/* Blue Up-Arrow Send Button (transcribes & sends immediately) */}
            <button
              type="button"
              onClick={() => stopDictation(true)}
              className="btn-interactive w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-sm cursor-pointer"
              title="Transcribe and send immediately"
            >
              <i className="bi bi-arrow-up text-sm font-bold" />
            </button>
          </>
        ) : (
          /* DEFAULT TEXT + MIC + LIVE INPUT BAR */
          <>
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isTranscribing
                    ? "Transcribing audio with Microsoft Foundry Speech…"
                    : "Ask anything…"
              }
              style={{ color: "var(--text-primary)" }}
              className="flex-1 bg-transparent resize-none outline-none text-sm leading-relaxed py-1.5 px-1 max-h-28 placeholder:text-slate-500"
            />

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Mic Button */}
              <button
                type="button"
                disabled={isTranscribing}
                onClick={startDictation}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--text-secondary)",
                }}
                className="btn-interactive w-9 h-9 rounded-full flex items-center justify-center hover:text-blue-400 cursor-pointer disabled:opacity-50"
                title={`Voice input via Azure Speech (${activeLangOption.label})`}
              >
                <i
                  className={`bi ${isTranscribing ? "bi-hourglass-split animate-spin" : "bi-mic"
                    } text-sm`}
                />
              </button>

              {/* Send or Stop Button */}
              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="btn-interactive w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                  title="Stop generating"
                >
                  <i className="bi bi-stop-fill text-sm" />
                </button>
              ): input.trim() ? (
              <button
                type="button"
                onClick={() => onSend(input.trim())}
                className="btn-interactive w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow-sm cursor-pointer"
                title="Send message"
              >
                <i className="bi bi-arrow-up text-sm font-bold" />
              </button>
              ) : null}

              {/* Live Voice Button */}
              <button
                type="button"
                onClick={onOpenLiveVoice}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--text-primary)",
                }}
                className="btn-interactive w-9 h-9 rounded-full flex items-center justify-center hover:bg-blue-600 hover:text-white cursor-pointer"
                title="Live Voice AI"
              >
                <i className="bi bi-soundwave text-sm" />
              </button>
            </div>
          </>
        )}
      </div>

      {micError && (
        <div className="mt-2 px-3 flex items-center justify-center gap-2 text-xs text-rose-400">
          <i className="bi bi-exclamation-circle" />
          <span>{micError}</span>
          <button
            type="button"
            onClick={() => setMicError(null)}
            className="underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
