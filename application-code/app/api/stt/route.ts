import { NextRequest, NextResponse } from "next/server";

const LOCALE_MAP: Record<string, string> = {
  "en-US": "en-US",
  "ms-MY": "ms-MY",
  "zh-CN": "zh-CN",
  "ta-MY": "ta-IN",
  mix: "en-US",
};

// Known Whisper silence / mouse-click hallucinations on near-silent clips
const WHISPER_SILENCE_HALLUCINATIONS = new Set([
  "bye",
  "bye.",
  "bye!",
  "thank you",
  "thank you.",
  "thanks for watching.",
  "you",
  ".",
]);

/**
 * Pure Microsoft Foundry / Azure Speech-to-Text endpoint.
 * 1) Always calls Azure Speech Service REST API v1 first (does NOT hallucinate "Bye" on silence)
 * 2) Falls back to Foundry Whisper deployment only if needed, filtering out silence hallucinations.
 */
export async function POST(req: NextRequest) {
  try {
    const speechKey = (
      process.env.AZURE_SPEECH_KEY || process.env.FOUNDRY_API_KEY
    )?.trim();
    const foundryKey = process.env.FOUNDRY_API_KEY?.trim() || speechKey;
    const speechRegion = (
      process.env.AZURE_SPEECH_REGION || "swedencentral"
    ).trim();

    if (!speechKey) {
      return NextResponse.json(
        {
          text: null,
          error: "Missing AZURE_SPEECH_KEY / FOUNDRY_API_KEY in .env.local",
        },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const audioFile = formData.get("file");
    const langParam = (formData.get("language") as string) || "mix";
    const speechLocale = LOCALE_MAP[langParam] || "en-US";

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json({ error: "No audio file" }, { status: 400 });
    }

    const audioBuffer = await audioFile.arrayBuffer();

    // 1. Primary: Azure Speech Service REST API v1
    const speechUrl = `https://${speechRegion}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(
      speechLocale
    )}&format=simple`;

    const res = await fetch(speechUrl, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": speechKey,
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        Accept: "application/json",
      },
      body: audioBuffer,
    });

    if (res.ok) {
      const data = await res.json();
      const text = (data.DisplayText || data.Text || "").trim();
      if (text) {
        return NextResponse.json({
          text,
          provider: "azure-speech",
          locale: speechLocale,
        });
      }
      // If Azure Speech explicitly detected silence (InitialSilenceTimeout / NoMatch), return empty without calling Whisper
      if (
        data.RecognitionStatus === "InitialSilenceTimeout" ||
        data.RecognitionStatus === "NoMatch" ||
        data.RecognitionStatus === "BabbleTimeout"
      ) {
        return NextResponse.json({
          text: null,
          provider: "azure-speech",
          status: data.RecognitionStatus,
        });
      }
    }

    // 2. Fallback: Foundry Whisper deployment (if Azure Speech endpoint was unreachable)
    const rawOpenaiBase =
      process.env.FOUNDRY_OPENAI_ENDPOINT ||
      "https://isddemos-shared-foundry-swedencentral.openai.azure.com";
    const openaiOrigin = rawOpenaiBase
      .replace(/\/openai\/v1\/?$/, "")
      .replace(/\/$/, "");
    const whisperDeployment =
      process.env.WHISPER_DEPLOYMENT_NAME?.trim() || "whisper";

    if (foundryKey) {
      const whisperForm = new FormData();
      whisperForm.append(
        "file",
        new Blob([audioBuffer], { type: "audio/wav" }),
        "speech.wav"
      );

      const whisperUrl = `${openaiOrigin}/openai/deployments/${whisperDeployment}/audio/transcriptions?api-version=2024-06-01`;
      const wRes = await fetch(whisperUrl, {
        method: "POST",
        headers: {
          "api-key": foundryKey,
        },
        body: whisperForm,
      });

      if (wRes.ok) {
        const wData = await wRes.json();
        const rawText = (wData.text || "").trim();
        if (
          rawText &&
          !WHISPER_SILENCE_HALLUCINATIONS.has(rawText.toLowerCase())
        ) {
          return NextResponse.json({
            text: rawText,
            provider: "foundry-speech",
          });
        }
      }
    }

    return NextResponse.json({
      text: null,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { text: null, error: err instanceof Error ? err.message : "STT error" },
      { status: 500 }
    );
  }
}
