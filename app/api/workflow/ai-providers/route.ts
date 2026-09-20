import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDefaultClaudeModel } from "@/lib/anthropic-claude";
import { getDefaultGeminiModel } from "@/lib/vertex-gemini";
import { getDefaultOpenAiModel } from "@/lib/openai-gpt";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  return NextResponse.json({
    providers: [
      {
        provider: "Google Gemini",
        enabled: Boolean(process.env.GEMINI_API_KEY),
        missingSecret: process.env.GEMINI_API_KEY ? null : "gemini-api-key",
        models: [
          getDefaultGeminiModel(),
          "gemini-3.6-flash",
          "gemini-3.5-flash-lite"
        ].filter((model, index, models) => models.indexOf(model) === index)
      },
      {
        provider: "OpenAI GPT",
        enabled: Boolean(process.env.OPENAI_API_KEY),
        missingSecret: process.env.OPENAI_API_KEY ? null : "openai-api-key",
        models: [
          getDefaultOpenAiModel(),
          "gpt-4.1",
          "gpt-4.1-mini"
        ].filter((model, index, models) => models.indexOf(model) === index)
      },
      {
        provider: "Anthropic Claude",
        enabled: Boolean(process.env.ANTHROPIC_API_KEY),
        missingSecret: process.env.ANTHROPIC_API_KEY ? null : "anthropic-api-key",
        models: [
          getDefaultClaudeModel(),
          "claude-sonnet-4-6",
          "claude-sonnet-5",
          "claude-haiku-4-5-20251001"
        ].filter((model, index, models) => models.indexOf(model) === index)
      }
    ]
  });
}
