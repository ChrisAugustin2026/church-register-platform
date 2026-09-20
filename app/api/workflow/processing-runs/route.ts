import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { hasDatabaseUrl, query } from "@/lib/db";
import { pageSummary } from "@/lib/mock-data";
import { getPreviewBucketName, readObject } from "@/lib/storage-client";
import { runClaudeVision } from "@/lib/anthropic-claude";
import { runGeminiVision } from "@/lib/vertex-gemini";
import { runOpenAiVision } from "@/lib/openai-gpt";

function previewObjectName(driveFileId: string, page: number, rotate: number) {
  return `page-previews/${driveFileId}/page-${String(page).padStart(4, "0")}-rotate-${rotate}.png`;
}

function buildMarriageRegisterPrompt(expectedRecords: number) {
  return `
You are transcribing a historical church marriage register page.

Return strict JSON only. Do not include markdown.

Read the visible table and produce this shape:
{
  "recordCount": number,
  "records": [
    {
      "recordNumber": number,
      "fields": {
        "marriage_year": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "marriage_month": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "marriage_day": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_given_name": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_surname": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_age": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_marital_condition": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_rank_or_profession": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_residence": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_father_given_name": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party1_father_surname": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_given_name": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_surname": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_age": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_marital_condition": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_rank_or_profession": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_residence": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_father_given_name": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "party2_father_surname": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "banns_or_licence": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "witness_1": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "witness_2": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "officiant": {"value": string, "uncertainty": "low" | "medium" | "high"},
        "notes": {"value": string, "uncertainty": "low" | "medium" | "high"}
      }
    }
  ]
}

Expected visible marriage records: ${expectedRecords}.
Critical transcription rules:
- Do not use examples, prior pages, memory, or likely family names to fill missing text.
- If a cell is blank, unreadable, not visible, or only implied, return an empty string with high uncertainty.
- Never invent surnames. Only fill party1_surname, party2_surname, party1_father_surname, or party2_father_surname when a surname is clearly written in the surname column.
- If the writer used both the Christian/Given Name and Surname columns as one continuous given-name area, put the full visible name in the matching given_name field and leave the surname field empty.
- If the surname column repeats marks such as ditto, quotation marks, dashes, or unclear strokes, leave surname empty unless the repeated surname is explicitly readable in that row.
- Preserve what is written. Do not modernize spellings, expand initials, or infer caste/family names.
`.trim();
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const provider = body?.provider ?? "Google Gemini";
  const model = body?.model ?? "gemini-3.6-flash";
  const expectedRecords = Number(body?.expectedRecords || pageSummary.recordCount);

  if (["Google Gemini", "OpenAI GPT", "Anthropic Claude"].includes(provider)) {
    try {
      const sourcePage = body?.sourcePage;

      if (!sourcePage?.driveFileId) {
        return NextResponse.json(
          { message: `Select a Drive/PDF page before running ${provider}.` },
          { status: 400 }
        );
      }

      const image = await readObject(
        getPreviewBucketName(),
        previewObjectName(sourcePage.driveFileId, Number(sourcePage.pageNumber || 1), Number(sourcePage.rotationDegrees || 0))
      );

      if (!image) {
        return NextResponse.json(
          { message: "Preview image is not cached yet. Open the page in layout once, then run AI Processing." },
          { status: 400 }
        );
      }

      const prompt = buildMarriageRegisterPrompt(expectedRecords);
      let aiRun;

      if (provider === "Google Gemini") {
        aiRun = await runGeminiVision({ image, prompt, model });
      } else if (provider === "OpenAI GPT") {
        aiRun = await runOpenAiVision({ image, prompt, model });
      } else {
        aiRun = await runClaudeVision({ image, prompt, model });
      }

      const parsed = JSON.parse(aiRun.text) as { recordCount?: number; records?: unknown[] };
      const pageNumber = Number(sourcePage.pageNumber || 1);

      if (hasDatabaseUrl()) {
        await query(
          `
            update source_page_jobs
            set status = 'ai_processed', updated_at = now()
            where drive_file_id = $1 and page_number = $2 and status <> 'approved'
          `,
          [sourcePage.driveFileId, pageNumber]
        );
      }

      return NextResponse.json({
        run: {
          id: `run-${Date.now()}`,
          pageId: body?.pageId ?? "selected-drive-page",
          provider,
          model,
          status: "completed",
          requestedBy: auth.user.email,
          recordCount: parsed.recordCount ?? parsed.records?.length ?? expectedRecords
        },
        aiResult: parsed,
        usage: aiRun.usage,
        message: `${provider} processed this page and returned ${parsed.records?.length ?? 0} record(s). Review the output before sending to Admin Approval.`
      });
    } catch (error) {
      return NextResponse.json(
        {
          run: {
            id: `run-${Date.now()}`,
            pageId: body?.pageId ?? "selected-drive-page",
            provider,
            model,
            status: "failed",
            requestedBy: auth.user.email,
            recordCount: 0
          },
          message: error instanceof Error ? error.message : `${provider} processing failed.`
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    run: {
      id: `run-${Date.now()}`,
      pageId: body?.pageId ?? "page-1905-012",
      provider,
      model,
      status: "completed",
      requestedBy: auth.user.email,
      recordCount: expectedRecords
    },
    message: "AI run completed in mock mode. Cloud mode will enqueue a real OCR/vision job and store model output per field."
  });
}
