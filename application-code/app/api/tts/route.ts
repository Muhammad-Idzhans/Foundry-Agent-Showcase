import { NextRequest, NextResponse } from "next/server";

/**
 * Pure Azure Speech Service Neural Text-to-Speech (TTS) endpoint.
 * Uses Malaysian & Multilingual Neural Voices:
 * - Bahasa Melayu: ms-MY-YasminNeural
 * - Tamil (Malaysia): ta-MY-KaniNeural
 * - Chinese: zh-CN-XiaoxiaoNeural
 * - English / Mixed: en-US-AvaMultilingualNeural
 */
function pickNeuralVoice(text: string, language?: string): {
  lang: string;
  voice: string;
} {
  if (language === "zh-CN" || /[\u4e00-\u9fa5]/.test(text)) {
    return { lang: "zh-CN", voice: "zh-CN-XiaoxiaoNeural" };
  }
  if (language === "ta-MY" || /[\u0B80-\u0BFF]/.test(text)) {
    return { lang: "ta-MY", voice: "ta-MY-KaniNeural" };
  }
  const lower = text.toLowerCase();
  const looksMalay =
    language === "ms-MY" ||
    /\b(adalah|untuk|dengan|yang|boleh|dalam|syarikat|permohonan|dana|geran|sila|anda)\b/.test(
      lower
    );
  if (looksMalay) {
    return { lang: "ms-MY", voice: "ms-MY-YasminNeural" };
  }
  return { lang: "en-US", voice: "en-US-AvaMultilingualNeural" };
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function POST(req: NextRequest) {
  try {
    const speechKey = (
      process.env.AZURE_SPEECH_KEY || process.env.FOUNDRY_API_KEY
    )?.trim();
    const speechRegion = (
      process.env.AZURE_SPEECH_REGION || "swedencentral"
    ).trim();

    if (!speechKey) {
      return NextResponse.json(
        { error: "Missing AZURE_SPEECH_KEY / FOUNDRY_API_KEY in .env.local" },
        { status: 400 }
      );
    }

    const body = await req.json();
    const rawText: string = (body.text || "").trim();
    const language: string = body.language || "mix";

    if (!rawText) {
      return NextResponse.json({ error: "Empty text" }, { status: 400 });
    }

    // Strip markdown formatting and citation brackets [1] for natural spoken audio
    const cleanSpokenText = rawText
      .replace(/\[\d+\]/g, "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[#*_`|>-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 2200);

    const { lang, voice } = pickNeuralVoice(cleanSpokenText, language);
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${voice}">${escapeXml(
      cleanSpokenText
    )}</voice></speak>`;

    const ttsUrl = `https://${speechRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;

    const res = await fetch(ttsUrl, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": speechKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "FoundryAgentShowcase",
      },
      body: ssml,
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        {
          error: `Azure Speech TTS (${res.status}): ${
            errText || res.statusText
          }`,
        },
        { status: res.status }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS error" },
      { status: 500 }
    );
  }
}
