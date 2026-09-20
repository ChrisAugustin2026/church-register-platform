import { AiVisionResult, extractJsonObject } from "@/lib/ai-json";

type ClaudeResponse = {
  content?: Array<{ type?: string; text?: string }>;
  error?: {
    message?: string;
  };
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
};

export function getDefaultClaudeModel() {
  return process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
}

export async function runClaudeVision({
  image,
  prompt,
  model = getDefaultClaudeModel()
}: {
  image: Buffer;
  prompt: string;
  model?: string;
}): Promise<AiVisionResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY
    },
    body: JSON.stringify({
      model,
      max_tokens: 12000,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: "image/png",
                data: image.toString("base64")
              }
            },
            { type: "text", text: prompt }
          ]
        }
      ]
    })
  });
  const body = await response.json() as ClaudeResponse;

  if (!response.ok) {
    throw new Error(body.error?.message || `Claude request failed (${response.status}).`);
  }

  const text = body.content
    ?.filter((content) => content.type === "text")
    .map((content) => content.text || "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Claude returned an empty response.");
  }

  return {
    text: extractJsonObject(text),
    usage: {
      inputTokens: body.usage?.input_tokens,
      outputTokens: body.usage?.output_tokens,
      totalTokens: body.usage?.input_tokens !== undefined && body.usage?.output_tokens !== undefined
        ? body.usage.input_tokens + body.usage.output_tokens
        : undefined
    }
  };
}
