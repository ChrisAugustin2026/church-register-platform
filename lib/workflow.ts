import { pageSummary, previewRecords, sampleFields } from "@/lib/mock-data";

export type PageStatus = "new" | "layout_saved" | "ai_processing" | "ai_processed" | "assigned" | "approved";

export type SourcePage = {
  id: string;
  fileName: string;
  driveFileId: string;
  originalUri: string;
  previewUri: string;
  pageLabel: string;
  status: PageStatus;
  expectedRecords: number;
};

export type LayoutBoundary = {
  id: string;
  kind: "header" | "record";
  recordNumber?: number;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

export type AiModelOption = {
  provider: "OpenAI" | "Google Gemini" | "Anthropic Claude";
  model: string;
  enabled: boolean;
  notes: string;
};

export type ProcessingRun = {
  id: string;
  pageId: string;
  provider: string;
  model: string;
  status: "queued" | "running" | "completed" | "failed";
  createdBy: string;
  recordCount: number;
};

export type ReviewerAssignment = {
  id: string;
  pageId: string;
  reviewerEmail: string;
  recordNumbers: number[];
  status: "draft" | "assigned" | "submitted";
};

export const aiModelOptions: AiModelOption[] = [
  {
    provider: "OpenAI",
    model: "gpt-4.1",
    enabled: false,
    notes: "Will be enabled after API key and prompt contract are configured."
  },
  {
    provider: "Google Gemini",
    model: "gemini-1.5-pro",
    enabled: false,
    notes: "Useful fallback because source images already live in Google infrastructure."
  },
  {
    provider: "Anthropic Claude",
    model: "claude-3.5-sonnet",
    enabled: false,
    notes: "Optional comparison run for hard handwriting pages."
  }
];

export const sourcePages: SourcePage[] = [
  {
    id: "page-1905-012",
    fileName: pageSummary.fileName,
    driveFileId: "google-drive-file-id-placeholder",
    originalUri: "gdrive://church-register-intake/IMG20260714182628.jpg",
    previewUri: "/assets/sample-marriage-register.jpg",
    pageLabel: pageSummary.pageLabel,
    status: "layout_saved",
    expectedRecords: pageSummary.recordCount
  },
  {
    id: "page-1905-013",
    fileName: "next-register-page.jpg",
    driveFileId: "next-google-drive-file-id-placeholder",
    originalUri: "gdrive://church-register-intake/next-register-page.jpg",
    previewUri: "/assets/sample-marriage-register.jpg",
    pageLabel: "Volume 1905, Page 13",
    status: "new",
    expectedRecords: 0
  }
];

export const savedLayout: LayoutBoundary[] = [
  { id: "header", kind: "header", topPercent: 7, heightPercent: 7, leftPercent: 4, widthPercent: 92 },
  ...previewRecords.map((record, index) => ({
    id: `record-${record.recordNumber}`,
    kind: "record" as const,
    recordNumber: record.recordNumber,
    topPercent: 20 + index * 14,
    heightPercent: 13.8,
    leftPercent: 4,
    widthPercent: 92
  }))
];

export const sampleProcessingRun: ProcessingRun = {
  id: "run-page-1905-012-001",
  pageId: "page-1905-012",
  provider: "Mock Vision Provider",
  model: "mock-marriage-register-v1",
  status: "completed",
  createdBy: "admin@example.com",
  recordCount: pageSummary.recordCount
};

export const sampleAssignment: ReviewerAssignment = {
  id: "assignment-page-1905-012-mary",
  pageId: "page-1905-012",
  reviewerEmail: "mary.reviewer@example.com",
  recordNumbers: [1, 2, 3, 4, 5],
  status: "assigned"
};

export function getNextUnprocessedPage() {
  return sourcePages.find((page) => page.status === "new") ?? null;
}

export function getWorkflowSnapshot() {
  return {
    project: pageSummary.project,
    pages: sourcePages,
    nextUnprocessedPage: getNextUnprocessedPage(),
    layout: savedLayout,
    aiModels: aiModelOptions,
    latestProcessingRun: sampleProcessingRun,
    assignment: sampleAssignment,
    sampleFields
  };
}
