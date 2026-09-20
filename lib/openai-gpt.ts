import { AiVisionResult, extractJsonObject } from "@/lib/ai-json";

type OpenAiResponse = {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  error?: {
    message?: string;
  };
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
};

export function getDefaultOpenAiModel() {
  return process.env.OPENAI_MODEL || "gpt-4.1";
}

export async function runOpenAiVision({
  image,
  prompt,
  model = getDefaultOpenAiModel()
}: {
  image: Buffer;
  prompt: string;
  model?: string;
}): Promise<AiVisionResult> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: prompt },
            {
              type: "input_image",
              image_url: `data:image/png;base64,${image.toString("base64")}`,
              detail: "high"
            }
          ]
        }
      ]
    })
  });
  const body = await response.json() as OpenAiResponse;

  if (!response.ok) {
    throw new Error(body.error?.message || `OpenAI request failed (${response.status}).`);
  }

  const text = body.output_text || body.output
    ?.flatMap((item) => item.content || [])
    .map((content) => content.text || "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("OpenAI returned an empty response.");
  }

  return {
    text: extractJsonObject(text),
    usage: {
      inputTokens: body.usage?.input_tokens,
      outputTokens: body.usage?.output_tokens,
      totalTokens: body.usage?.total_tokens
    }
  };
}
