import { AiVisionResult } from "@/lib/ai-json";

type GeminiPart = {
  text?: string;
  inline_data?: {
    mimeType: string;
    data: string;
  };
};

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
  };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
};

export function getDefaultGeminiModel() {
  return process.env.GEMINI_MODEL || "gemini-3.6-flash";
}

export async function runGeminiVision({
  image,
  prompt,
  model = getDefaultGeminiModel()
}: {
  image: Buffer;
  prompt: string;
  model?: string;
}): Promise<AiVisionResult> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const parts: GeminiPart[] = [
    { text: prompt },
    {
      inline_data: {
        mimeType: "image/png",
        data: image.toString("base64")
      }
    }
  ];
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json"
        }
      })
    }
  );
  const body = await response.json() as GeminiResponse;

  if (!response.ok) {
    throw new Error(body.error?.message || `Gemini request failed (${response.status}).`);
  }

  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  return {
    text,
    usage: {
      inputTokens: body.usageMetadata?.promptTokenCount,
      outputTokens: body.usageMetadata?.candidatesTokenCount,
      totalTokens: body.usageMetadata?.totalTokenCount
    }
  };
}
