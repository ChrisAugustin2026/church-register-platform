"use client";

import { PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { AdminReviewWorkspace } from "@/components/AdminReviewWorkspace";
import { ReviewerPreview } from "@/components/ReviewerPreview";
import { StatusMetrics } from "@/components/StatusMetrics";
import { pageSummary, sampleFields } from "@/lib/mock-data";

type Panel = "layout" | "processing" | "admin-review" | "export";
type BoundaryBox = { top: number; height: number; left: number; width: number };
type Region = BoundaryBox & { id: number };
type SavedBoundary = {
  kind: "header" | "record" | "column";
  recordNumber?: number;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};
type IntakeFile = {
  driveFileId: string;
  fileName: string;
  mimeType: string;
  fileKind: "image" | "pdf" | "unsupported";
  importStatus: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
  contentHash: string | null;
  duplicateOfDriveFileId: string | null;
  duplicateOverride: boolean;
  errorMessage: string | null;
};
type SourcePageJob = {
  id: string;
  driveFileId: string;
  fileName: string;
  fileKind: "image" | "pdf" | "unsupported";
  pageNumber: number;
  status: "layout_required" | "layout_ready" | "ai_processed" | "assigned" | "approved";
  rotationDegrees: number;
};
type AiRecordPreview = {
  recordNumber?: number;
  fields?: Record<string, { value?: string; uncertainty?: string }>;
};
type AiUsage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};
type AiProviderConfig = {
  provider: string;
  enabled: boolean;
  missingSecret: string | null;
  models: string[];
};
type DragEdge = "top" | "bottom" | "left" | "right" | "move";
type DragState = {
  target: "header" | "record";
  id?: number;
  edge: DragEdge;
  startX: number;
  startY: number;
  startBox: BoundaryBox;
};

const initialRegions: Region[] = [
  { id: 1, top: 20, height: 13.8, left: 4, width: 92 },
  { id: 2, top: 34, height: 13.8, left: 4, width: 92 },
  { id: 3, top: 48, height: 13.8, left: 4, width: 92 },
  { id: 4, top: 62, height: 13.8, left: 4, width: 92 },
  { id: 5, top: 76, height: 13.8, left: 4, width: 92 }
];

const initialHeader: BoundaryBox = { top: 11.6, height: 8, left: 4, width: 92 };
const minBoundaryHeight = 3;
const minBoundaryWidth = 12;
const fallbackAiProviders: AiProviderConfig[] = [
  {
    provider: "Google Gemini",
    enabled: true,
    missingSecret: null,
    models: ["gemini-3.6-flash", "gemini-3.5-flash-lite"]
  },
  {
    provider: "OpenAI GPT",
    enabled: false,
    missingSecret: "openai-api-key",
    models: ["gpt-4.1", "gpt-4.1-mini"]
  },
  {
    provider: "Anthropic Claude",
    enabled: false,
    missingSecret: "anthropic-api-key",
    models: ["claude-sonnet-4-6", "claude-sonnet-5", "claude-haiku-4-5-20251001"]
  }
];

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function formatAiUsage(usage?: AiUsage) {
  if (!usage || (!usage.inputTokens && !usage.outputTokens && !usage.totalTokens)) {
    return "";
  }

  const input = usage.inputTokens ?? "not reported";
  const output = usage.outputTokens ?? "not reported";
  const total = usage.totalTokens ?? "not reported";

  return ` Token metrics: input ${input}, output ${output}, total ${total}.`;
}

export default function AdminPage() {
  const pageFrameRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel>("layout");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [postProcessOpen, setPostProcessOpen] = useState(false);
  const [layoutStatus, setLayoutStatus] = useState("Nothing saved yet.");
  const [uploadStatus, setUploadStatus] = useState(`Sample page: ${pageSummary.fileName}`);
  const [driveFolderId, setDriveFolderId] = useState("1BoCO1-I2d8ZBJTK76sWoIsCXev1XKP3M");
  const [driveQueue, setDriveQueue] = useState<IntakeFile[]>([]);
  const [sourcePages, setSourcePages] = useState<SourcePageJob[]>([]);
  const [driveStatus, setDriveStatus] = useState("Drive folder configured. Scan when ready.");
  const [driveBusy, setDriveBusy] = useState(false);
  const [activeDriveFile, setActiveDriveFile] = useState<IntakeFile | null>(null);
  const [activePdfPage, setActivePdfPage] = useState(1);
  const [sourceRotation, setSourceRotation] = useState(0);
  const [sourceZoom, setSourceZoom] = useState(1);
  const [provider, setProvider] = useState("Google Gemini");
  const [model, setModel] = useState("gemini-3.6-flash");
  const [aiProviders, setAiProviders] = useState<AiProviderConfig[]>(fallbackAiProviders);
  const [processingBusy, setProcessingBusy] = useState(false);
  const [processingComplete, setProcessingComplete] = useState(false);
  const [aiResultSummary, setAiResultSummary] = useState("No AI run completed yet.");
  const [aiRecords, setAiRecords] = useState<AiRecordPreview[]>([]);
  const [workflowStatus, setWorkflowStatus] = useState("Workflow API ready for cloud connectors.");
  const [assignmentStatus, setAssignmentStatus] = useState("No records have been sent to Admin Approval in this session.");
  const [headerBoundary, setHeaderBoundary] = useState<BoundaryBox>(initialHeader);
  const [regions, setRegions] = useState<Region[]>(initialRegions);
  const [activeRegionId, setActiveRegionId] = useState(1);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const activeRegion = useMemo(
    () => regions.find((region) => region.id === activeRegionId) || regions[0],
    [activeRegionId, regions]
  );
  const previewRecordsFromLayout = useMemo(
    () => regions.map((region) => ({ ...region, recordNumber: region.id })),
    [regions]
  );
  const visibleSourcePages = useMemo(
    () => activeDriveFile
      ? sourcePages.filter((page) => page.driveFileId === activeDriveFile.driveFileId)
      : sourcePages,
    [activeDriveFile, sourcePages]
  );
  const pageStatusCounts = useMemo(() => {
    const counts: Record<SourcePageJob["status"], number> = {
      layout_required: 0,
      layout_ready: 0,
      ai_processed: 0,
      assigned: 0,
      approved: 0
    };

    for (const page of visibleSourcePages) {
      counts[page.status] += 1;
    }

    return counts;
  }, [visibleSourcePages]);
  const driveQueueCounts = useMemo(() => ({
    usable: driveQueue.filter((file) => file.fileKind === "pdf" || file.fileKind === "image").length,
    unsupported: driveQueue.filter((file) => file.fileKind === "unsupported").length,
    imported: driveQueue.filter((file) => file.importStatus === "imported").length,
    duplicate: driveQueue.filter((file) => file.importStatus === "duplicate").length,
    skipped: driveQueue.filter((file) => file.importStatus === "skipped").length
  }), [driveQueue]);
  const activeSourceImageSrc = activeDriveFile
    ? `/api/workflow/drive-file-preview/${activeDriveFile.driveFileId}?page=${activePdfPage}&rotate=${sourceRotation}`
    : "/assets/sample-marriage-register.jpg";
  const selectedProviderConfig = useMemo(
    () => aiProviders.find((option) => option.provider === provider) || aiProviders[0],
    [aiProviders, provider]
  );
  const selectedProviderReady = Boolean(selectedProviderConfig?.enabled);
  const selectedProviderModels = selectedProviderConfig?.models?.length
    ? selectedProviderConfig.models
    : [model];

  async function refreshDriveIntake({ selectFirstImported = false } = {}) {
    const response = await fetch("/api/workflow/drive-intake");
    const result = await response.json();

    if (result.folderId) setDriveFolderId(result.folderId);
    if (Array.isArray(result.queue)) {
      setDriveQueue(result.queue);
      if (selectFirstImported) {
        const imported = result.queue.find((file: IntakeFile) => file.importStatus === "imported");
        if (imported) setActiveDriveFile(imported);
      }
    }
    if (Array.isArray(result.sourcePages)) setSourcePages(result.sourcePages);
  }

  useEffect(() => {
    let isMounted = true;

    async function loadSavedLayout() {
      const layoutUrl = activeDriveFile
        ? `/api/workflow/layout?driveFileId=${encodeURIComponent(activeDriveFile.driveFileId)}&page=${activePdfPage}`
        : "/api/workflow/layout";
      const response = await fetch(layoutUrl);
      const result = await response.json();

      if (!isMounted) return;

      if (!result.layout?.boundaries?.length) {
        setHeaderBoundary(initialHeader);
        setRegions(initialRegions);
        setActiveRegionId(1);
        setLayoutStatus(activeDriveFile
          ? `No saved layout for ${activeDriveFile.fileName} page ${activePdfPage}. Using default boundaries.`
          : "No saved database layout found. Using default boundaries.");
        return;
      }

      const boundaries = result.layout.boundaries as SavedBoundary[];
      const savedHeader = boundaries.find((boundary) => boundary.kind === "header");
      const savedRecords = boundaries
        .filter((boundary) => boundary.kind === "record" && boundary.recordNumber)
        .sort((a, b) => (a.recordNumber || 0) - (b.recordNumber || 0))
        .map((boundary) => ({
          id: boundary.recordNumber || 1,
          top: boundary.topPercent,
          height: boundary.heightPercent,
          left: boundary.leftPercent,
          width: boundary.widthPercent
        }));

      if (savedHeader) {
        setHeaderBoundary({
          top: savedHeader.topPercent,
          height: savedHeader.heightPercent,
          left: savedHeader.leftPercent,
          width: savedHeader.widthPercent
        });
      }

      if (savedRecords.length) {
        setRegions(savedRecords);
        setActiveRegionId(savedRecords[0].id);
      }

      setLayoutStatus(result.message);
      setWorkflowStatus(`Loaded ${boundaries.length} boundaries using ${result.persistence} persistence.`);
    }

    loadSavedLayout().catch(() => {
      if (isMounted) {
        setWorkflowStatus("Could not load saved layout. Using default boundaries.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, [activeDriveFile, activePdfPage]);

  useEffect(() => {
    let isMounted = true;

    refreshDriveIntake({ selectFirstImported: true }).catch(() => {
      if (isMounted) {
        setDriveStatus("Drive queue not loaded yet. Scan after deployment permissions are set.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadAiProviders() {
      const response = await fetch("/api/workflow/ai-providers");
      const result = await response.json();

      if (!isMounted || !Array.isArray(result.providers)) return;

      setAiProviders(result.providers);
      const current = result.providers.find((option: AiProviderConfig) => option.provider === provider);
      if (current?.models?.length && !current.models.includes(model)) {
        setModel(current.models[0]);
      }
    }

    loadAiProviders().catch(() => {
      if (isMounted) {
        setWorkflowStatus("AI provider availability could not be refreshed. Gemini remains selected.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, [model, provider]);

  useEffect(() => {
    if (!dragState) return;
    const activeDrag = dragState;

    function applyDrag(event: globalThis.PointerEvent) {
      const frame = pageFrameRef.current;
      if (!frame) return;

      const rect = frame.getBoundingClientRect();
      const deltaX = ((event.clientX - activeDrag.startX) / rect.width) * 100;
      const deltaY = ((event.clientY - activeDrag.startY) / rect.height) * 100;
      const nextBox = resizeBoundary(activeDrag.startBox, activeDrag.edge, deltaX, deltaY);

      if (activeDrag.target === "header") {
        setHeaderBoundary(nextBox);
      } else {
        setRegions((current) =>
          current.map((region) => (region.id === activeDrag.id ? { ...region, ...nextBox } : region))
        );
      }
    }

    function stopDrag() {
      setDragState(null);
      setLayoutStatus("Boundary adjusted. Save Layout when the header and entries look right.");
    }

    window.addEventListener("pointermove", applyDrag);
    window.addEventListener("pointerup", stopDrag);

    return () => {
      window.removeEventListener("pointermove", applyDrag);
      window.removeEventListener("pointerup", stopDrag);
    };
  }, [dragState]);

  function resizeBoundary(box: BoundaryBox, edge: DragEdge, deltaX: number, deltaY: number): BoundaryBox {
    if (edge === "move") {
      return {
        ...box,
        top: clamp(box.top + deltaY, 0, 100 - box.height),
        left: clamp(box.left + deltaX, 0, 100 - box.width)
      };
    }

    if (edge === "top") {
      const top = clamp(box.top + deltaY, 0, box.top + box.height - minBoundaryHeight);
      return { ...box, top, height: box.height + box.top - top };
    }

    if (edge === "bottom") {
      return { ...box, height: clamp(box.height + deltaY, minBoundaryHeight, 100 - box.top) };
    }

    if (edge === "left") {
      const left = clamp(box.left + deltaX, 0, box.left + box.width - minBoundaryWidth);
      return { ...box, left, width: box.width + box.left - left };
    }

    return { ...box, width: clamp(box.width + deltaX, minBoundaryWidth, 100 - box.left) };
  }

  function startBoundaryDrag(event: PointerEvent, dragStateNext: DragState) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragState(dragStateNext);
  }

  function getDragEdge(event: PointerEvent<HTMLElement>): DragEdge {
    const rect = event.currentTarget.getBoundingClientRect();
    const edgeGrip = 20;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const distances: Array<{ edge: DragEdge; value: number }> = [
      { edge: "left", value: x },
      { edge: "right", value: rect.width - x },
      { edge: "top", value: y },
      { edge: "bottom", value: rect.height - y }
    ];
    const nearest = distances.sort((a, b) => a.value - b.value)[0];

    return nearest.value <= edgeGrip ? nearest.edge : "move";
  }

  function startBoxDrag(event: PointerEvent<HTMLElement>, target: "header" | "record", box: BoundaryBox, edgeId?: number) {
    const edge = getDragEdge(event);
    startBoundaryDrag(event, {
      target,
      id: edgeId,
      edge,
      startX: event.clientX,
      startY: event.clientY,
      startBox: box
    });
  }

  function renderHandles(box: BoundaryBox, target: "header" | "record", edgeId?: number) {
    return (["top", "bottom", "left", "right"] as DragEdge[]).map((edge) => (
      <span
        aria-label={`Drag ${edge} crop line`}
        className={`resize-handle resize-handle--${edge}`}
        key={edge}
        role="separator"
        onPointerDown={(event) =>
          startBoundaryDrag(event, {
            target,
            id: edgeId,
            edge,
            startX: event.clientX,
            startY: event.clientY,
            startBox: box
          })
        }
      />
    ));
  }

  function addRecord() {
    const last = regions[regions.length - 1];
    const next = { id: regions.length + 1, top: Math.min((last?.top || 20) + (last?.height || 12) + 1, 88), height: 12, left: last?.left || 4, width: last?.width || 92 };
    setRegions([...regions, next]);
    setActiveRegionId(next.id);
    setLayoutStatus(`Added Entry ${next.id}. Drag its edges in the production layout tool.`);
  }

  function splitSelected() {
    setRegions((current) =>
      current.flatMap((region) => {
        if (region.id !== activeRegionId || region.height < 8) return [region];
        const half = region.height / 2;
        return [
          { ...region, height: half },
          { id: current.length + 1, top: region.top + half, height: half, left: region.left, width: region.width }
        ];
      }).sort((a, b) => a.top - b.top).map((region, index) => ({ ...region, id: index + 1 }))
    );
    setLayoutStatus("Split selected entry into two boundaries.");
  }

  function mergeWithNext() {
    const index = regions.findIndex((region) => region.id === activeRegionId);
    if (index < 0 || index === regions.length - 1) {
      setLayoutStatus("Select an entry that has another entry below it to merge.");
      return;
    }
    const current = regions[index];
    const next = regions[index + 1];
    const merged = { ...current, height: Math.max(current.top + current.height, next.top + next.height) - current.top };
    setRegions(
      [...regions.slice(0, index), merged, ...regions.slice(index + 2)].map((region, nextIndex) => ({
        ...region,
        id: nextIndex + 1
      }))
    );
    setLayoutStatus(`Merged Entry ${activeRegionId} with the next boundary.`);
  }

  async function saveLayout() {
    const response = await fetch("/api/workflow/layout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageId: "page-1905-012",
        sourcePage: activeDriveFile ? {
          driveFileId: activeDriveFile.driveFileId,
          fileName: activeDriveFile.fileName,
          mimeType: activeDriveFile.mimeType,
          pageNumber: activePdfPage,
          rotationDegrees: sourceRotation
        } : undefined,
        boundaries: [
          { id: "header", kind: "header", topPercent: headerBoundary.top, heightPercent: headerBoundary.height, leftPercent: headerBoundary.left, widthPercent: headerBoundary.width },
          ...regions.map((region) => ({
            id: `record-${region.id}`,
            kind: "record",
            recordNumber: region.id,
            topPercent: region.top,
            heightPercent: region.height,
            leftPercent: region.left,
            widthPercent: region.width
          }))
        ]
      })
    });
    const result = await response.json();
    setLayoutStatus(result.message);
    setWorkflowStatus(`Saved ${result.boundaryCount} boundaries for ${activeDriveFile ? `${activeDriveFile.fileName} page ${activePdfPage}` : result.pageId} using ${result.persistence} persistence.`);
    setSourcePages((current) =>
      current.map((page) =>
        page.driveFileId === activeDriveFile?.driveFileId && page.pageNumber === activePdfPage
          ? { ...page, status: "layout_ready", rotationDegrees: sourceRotation }
          : page
      )
    );
  }

  async function loadNextPage() {
    const response = await fetch("/api/workflow/next-page");
    const result = await response.json();
    setUploadStatus(result.page ? `Next page: ${result.page.fileName}` : result.message);
    setWorkflowStatus(result.message);
  }

  async function runDriveIntake(action: "scan" | "import-next") {
    setDriveBusy(true);
    setDriveStatus(action === "scan" ? "Scanning Google Drive folder..." : "Importing next Drive file...");

    try {
      const response = await fetch("/api/workflow/drive-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      });
      const result = await response.json();

      if (!response.ok) {
        setDriveStatus(`${result.message} Share the Drive folder with ${result.serviceAccountHint}.`);
        return;
      }

      if (result.folderId) setDriveFolderId(result.folderId);
      if (Array.isArray(result.imported)) setDriveQueue(result.imported);
      if (Array.isArray(result.sourcePages)) setSourcePages(result.sourcePages);
      if (result.importedFile) {
        setDriveQueue((current) =>
          current.map((file) => file.driveFileId === result.importedFile.driveFileId ? result.importedFile : file)
        );
        setActiveDriveFile(result.importedFile);
        setActivePdfPage(1);
        setSourceRotation(0);
        setSourceZoom(1);
        setUploadStatus(`Drive import: ${result.importedFile.fileName}`);
      }
      setDriveStatus(result.message);
      setWorkflowStatus(result.message);
    } catch (error) {
      setDriveStatus(error instanceof Error ? error.message : "Drive intake failed.");
    } finally {
      setDriveBusy(false);
    }
  }

  async function useDriveFileInLayout(file: IntakeFile) {
    setDriveBusy(true);
    setDriveStatus(`Preparing page jobs for ${file.fileName}...`);

    try {
      const response = await fetch("/api/workflow/drive-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create-page-jobs", driveFileId: file.driveFileId, fileKind: file.fileKind })
      });
      const result = await response.json();

      if (Array.isArray(result.sourcePages)) setSourcePages(result.sourcePages);

      if (result.duplicateFile) {
        setDriveQueue((current) =>
          current.map((item) => item.driveFileId === result.duplicateFile.driveFileId ? result.duplicateFile : item)
        );
        setDriveStatus(result.message);
        return;
      }

      setActiveDriveFile(file);
      setActivePdfPage(1);
      setSourceRotation(0);
      setSourceZoom(1);
      setUploadStatus(`Layout source: ${file.fileName}`);
      setDriveStatus(`${file.fileName} is now shown in the layout canvas. ${result.message || ""}`);
    } catch (error) {
      setDriveStatus(error instanceof Error ? error.message : "Could not prepare page jobs.");
    } finally {
      setDriveBusy(false);
    }
  }

  async function processDuplicateAnyway(file: IntakeFile) {
    setDriveBusy(true);
    setDriveStatus(`Admin override: preparing duplicate ${file.fileName}...`);

    try {
      const response = await fetch("/api/workflow/drive-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "process-duplicate", driveFileId: file.driveFileId })
      });
      const result = await response.json();

      if (Array.isArray(result.sourcePages)) setSourcePages(result.sourcePages);
      if (result.importedFile) {
        setDriveQueue((current) =>
          current.map((item) => item.driveFileId === result.importedFile.driveFileId ? result.importedFile : item)
        );
        setActiveDriveFile(result.importedFile);
        setActivePdfPage(1);
      }
      setDriveStatus(result.message);
      setUploadStatus(`Layout source: ${file.fileName}`);
    } catch (error) {
      setDriveStatus(error instanceof Error ? error.message : "Could not override duplicate.");
    } finally {
      setDriveBusy(false);
    }
  }

  async function startAiRun() {
    setProcessingBusy(true);
    setProcessingComplete(false);
    setAiRecords([]);
    setWorkflowStatus("AI is processing the selected page. This can take a minute.");
    setAiResultSummary("Reading source image and extracting register fields...");

    try {
      const response = await fetch("/api/workflow/processing-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: "page-1905-012",
          provider,
          model,
          expectedRecords: regions.length,
          sourcePage: activeDriveFile ? {
            driveFileId: activeDriveFile.driveFileId,
            fileName: activeDriveFile.fileName,
            pageNumber: activePdfPage,
            rotationDegrees: sourceRotation
          } : undefined
        })
      });
      const result = await response.json();
      const records = Array.isArray(result.aiResult?.records) ? result.aiResult.records : [];
      const mismatch = records.length && records.length !== regions.length
        ? ` Expected ${regions.length}, but AI returned ${records.length}. Check crop boundaries or rerun after adjustment.`
        : "";

      setProcessingComplete(response.ok);
      setWorkflowStatus(result.message);
      setAiRecords(records);
      setAiResultSummary(result.aiResult
        ? `${provider} returned ${records.length} record(s) for ${activeDriveFile?.fileName || "selected page"} page ${activePdfPage}.${mismatch}${formatAiUsage(result.usage)}`
        : result.message);
      if (activeDriveFile && response.ok) {
        setSourcePages((current) => current.map((page) => (
          page.driveFileId === activeDriveFile.driveFileId && page.pageNumber === activePdfPage
            ? { ...page, status: "ai_processed" }
            : page
        )));
      }
      setPostProcessOpen(false);
    } catch (error) {
      setWorkflowStatus(error instanceof Error ? error.message : "AI processing failed.");
      setAiResultSummary("AI run failed before returning records.");
    } finally {
      setProcessingBusy(false);
    }
  }

  function availableRecordNumbers() {
    const fromAi = aiRecords
      .map((record, index) => Number(record.recordNumber || index + 1))
      .filter((recordNumber) => Number.isFinite(recordNumber) && recordNumber > 0);
    return fromAi.length ? fromAi : regions.map((region) => region.id);
  }

  async function routeAiRecords(target: "reviewer" | "admin_review", recordNumbers = availableRecordNumbers()) {
    const response = await fetch("/api/workflow/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageId: "page-1905-012",
        reviewerEmail: "crystalsameelan.uk@gmail.com",
        recordNumbers,
        sourcePage: activeDriveFile ? {
          driveFileId: activeDriveFile.driveFileId,
          fileName: activeDriveFile.fileName,
          mimeType: activeDriveFile.mimeType,
          pageNumber: activePdfPage,
          rotationDegrees: sourceRotation
        } : undefined,
        aiRecords,
        target
      })
    });
    const result = await response.json();
    setAssignmentStatus(result.message || `${result.assignment.reviewerEmail} assigned records ${result.assignment.recordNumbers.join(", ")}.`);
    setWorkflowStatus(`${result.message} Persistence: ${result.persistence}.`);
    if (target === "admin_review") {
      setPanel("admin-review");
    }
  }

  async function assignReviewer(recordNumbers = availableRecordNumbers()) {
    return routeAiRecords("reviewer", recordNumbers);
  }

  async function sendToAdminApproval(recordNumbers = availableRecordNumbers()) {
    return routeAiRecords("admin_review", recordNumbers);
  }

  return (
    <main>
      <StatusMetrics />

      <nav className="tabs" aria-label="Admin stages">
        <button className={`tab ${panel === "layout" ? "active" : ""}`} type="button" onClick={() => setPanel("layout")}>
          1. Upload & Layout
        </button>
        <button className={`tab ${panel === "processing" ? "active" : ""}`} type="button" onClick={() => setPanel("processing")}>
          2. AI Processing
        </button>
        <button className={`tab ${panel === "admin-review" ? "active" : ""}`} type="button" onClick={() => setPanel("admin-review")}>
          3. Admin Review
        </button>
        <button className={`tab ${panel === "export" ? "active" : ""}`} type="button" onClick={() => setPanel("export")}>
          4. Export
        </button>
      </nav>

      {panel === "layout" && (
        <section>
          <section className="upload-card">
            <div>
              <p className="eyebrow">Page Intake</p>
              <h2>Google Drive intake</h2>
              <p className="helper">Default folder: {driveFolderId}. Images become one work page. PDFs are detected first, then split into page jobs in the next step.</p>
            </div>
            <div className="upload-actions">
              <label className="file-button">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setUploadStatus(event.target.files?.[0]?.name ? `Selected: ${event.target.files[0].name}` : `Sample page: ${pageSummary.fileName}`)}
                />
                Choose Image
              </label>
              <button className="secondary" type="button" onClick={() => runDriveIntake("scan")} disabled={driveBusy}>
                Scan Drive Folder
              </button>
              <button className="secondary" type="button" onClick={() => runDriveIntake("import-next")} disabled={driveBusy}>
                Import Next File
              </button>
              <span>{uploadStatus}</span>
            </div>
          </section>

          <section className="quiet-section intake-panel">
            <div className="record-header">
              <div>
                <p className="eyebrow">Drive Queue</p>
                <h2>Files found for intake</h2>
                <p className="helper">
                  Usable PDF/image {driveQueueCounts.usable} · Imported {driveQueueCounts.imported} · Duplicate {driveQueueCounts.duplicate} · Skipped/unsupported {driveQueueCounts.skipped || driveQueueCounts.unsupported}
                </p>
              </div>
              <span className="status">{driveQueue.length} file(s)</span>
            </div>
            {driveQueue.length ? (
              <div className="intake-list">
                {driveQueue.map((file) => (
                  <div className="intake-row" key={file.driveFileId}>
                    <div>
                      <strong>{file.fileName}</strong>
                      <span>{file.fileKind.toUpperCase()} · {file.mimeType}</span>
                      {file.contentHash && <span>SHA-256: {file.contentHash.slice(0, 12)}...</span>}
                      {file.errorMessage && <span>{file.errorMessage}</span>}
                    </div>
                    <div className="intake-row__actions">
                      <span className={file.importStatus === "imported" ? "status" : "status status--muted"}>
                        {file.importStatus}
                      </span>
                      {file.importStatus === "duplicate" && (
                        <button
                          className="secondary"
                          type="button"
                          onClick={() => processDuplicateAnyway(file)}
                        >
                          Process Anyway
                        </button>
                      )}
                      {file.importStatus === "imported" && (
                        <button
                          className="secondary"
                          type="button"
                          onClick={() => useDriveFileInLayout(file)}
                        >
                          Use In Layout
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="helper">No Drive files scanned yet.</p>
            )}
            <p className="saved-state">{driveStatus}</p>
          </section>

          {sourcePages.length > 0 && (
            <section className="quiet-section intake-panel">
              <div className="record-header">
                <div>
                  <p className="eyebrow">PDF Page Jobs</p>
                  <h2>{activeDriveFile ? activeDriveFile.fileName : "Pages ready for layout"}</h2>
                  <p className="helper">
                    Showing {visibleSourcePages.length} page job(s){activeDriveFile ? " for the selected source file" : " across imported files"}.
                  </p>
                </div>
                <span className="status">{visibleSourcePages.length} of {sourcePages.length} page(s)</span>
              </div>
              <div className="status-summary" aria-label="Page status summary">
                <span>Layout required: {pageStatusCounts.layout_required}</span>
                <span>Layout ready: {pageStatusCounts.layout_ready}</span>
                <span>AI processed: {pageStatusCounts.ai_processed}</span>
                <span>Approved: {pageStatusCounts.approved}</span>
              </div>
              <div className="page-job-list">
                {visibleSourcePages.map((page) => (
                  <button
                    className={`page-job page-job--${page.status} ${activeDriveFile?.driveFileId === page.driveFileId && activePdfPage === page.pageNumber ? "active" : ""}`}
                    key={page.id}
                    type="button"
                    onClick={() => {
                      const file = driveQueue.find((item) => item.driveFileId === page.driveFileId);
                      if (file) setActiveDriveFile(file);
                      setActivePdfPage(page.pageNumber);
                      setSourceRotation(page.rotationDegrees || 0);
                      setSourceZoom(1);
                      setUploadStatus(`Layout source: ${page.fileName} page ${page.pageNumber}`);
                      setDriveStatus(`${page.fileName} page ${page.pageNumber} is now shown in the layout canvas.`);
                    }}
                  >
                    <strong>{page.fileName}</strong>
                    <span>Page {page.pageNumber} · {page.status.replaceAll("_", " ")}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="workspace workspace--prep">
            <div className="image-stage">
              <div className="stage-toolbar">
                <span className="toolbar-label">View</span>
                {activeDriveFile && <span className="toolbar-label">Source: {activeDriveFile.fileName}</span>}
                {activeDriveFile?.fileKind === "pdf" && (
                  <label className="pdf-page-control">
                    <span>PDF page</span>
                    <input
                      min="1"
                      type="number"
                      value={activePdfPage}
                      onChange={(event) => setActivePdfPage(Math.max(Number(event.target.value || "1"), 1))}
                    />
                  </label>
                )}
                <button
                  type="button"
                  title="Zoom in"
                  onClick={() => {
                    setSourceZoom((current) => clamp(Number((current + 0.15).toFixed(2)), 1, 2.5));
                    setLayoutStatus("View zoomed in. Boundaries stay attached to the source page.");
                  }}
                >
                  +
                </button>
                <button
                  type="button"
                  title="Zoom out"
                  onClick={() => {
                    setSourceZoom((current) => clamp(Number((current - 0.15).toFixed(2)), 1, 2.5));
                    setLayoutStatus("View zoomed out.");
                  }}
                >
                  -
                </button>
                <button
                  type="button"
                  title="Rotate 90 degrees anticlockwise"
                  onClick={() => {
                    setSourceRotation((current) => (current + 270) % 360);
                    setLayoutStatus("Source rotated anticlockwise. Adjust and save boundaries after the page is upright.");
                  }}
                >
                  Rotate Left
                </button>
                <button
                  type="button"
                  title="Rotate 90 degrees clockwise"
                  onClick={() => {
                    setSourceRotation((current) => (current + 90) % 360);
                    setLayoutStatus("Source rotated clockwise. Adjust and save boundaries after the page is upright.");
                  }}
                >
                  Rotate Right
                </button>
                <button
                  type="button"
                  title="Reset"
                  onClick={() => {
                    setSourceRotation(0);
                    setSourceZoom(1);
                    setLayoutStatus("View reset.");
                  }}
                >
                  Reset
                </button>
              </div>
              <div className="page-frame">
                <div className="page-canvas" ref={pageFrameRef} style={{ width: `${sourceZoom * 100}%` }}>
                  <img
                    key={activeSourceImageSrc}
                    className="page-frame__image"
                    src={activeSourceImageSrc}
                    alt={activeDriveFile ? `${activeDriveFile.fileName} preview` : "Sample marriage register page"}
                    onError={() => setDriveStatus("Could not render this source. For PDFs, confirm the deployed container includes PDF preview support.")}
                  />
                  <div
                    className={`overlay overlay--header ${dragState?.target === "header" ? "dragging" : ""}`}
                    role="group"
                    onPointerDown={(event) => startBoxDrag(event, "header", headerBoundary)}
                    style={{ left: `${headerBoundary.left}%`, width: `${headerBoundary.width}%`, top: `${headerBoundary.top}%`, height: `${headerBoundary.height}%` }}
                  >
                    <span>Header</span>
                    {renderHandles(headerBoundary, "header")}
                  </div>
                  {regions.map((region) => (
                    <div
                      className={`overlay overlay--record ${region.id === activeRegionId ? "active" : ""} ${dragState?.target === "record" && dragState.id === region.id ? "dragging" : ""}`}
                      key={region.id}
                      onClick={() => setActiveRegionId(region.id)}
                      onPointerDown={(event) => {
                        setActiveRegionId(region.id);
                        startBoxDrag(event, "record", region, region.id);
                      }}
                      role="button"
                      tabIndex={0}
                      style={{ left: `${region.left}%`, width: `${region.width}%`, top: `${region.top}%`, height: `${region.height}%` }}
                    >
                      <span>{region.id}</span>
                      {renderHandles(region, "record", region.id)}
                    </div>
                  ))}
                  <div className="overlay overlay--column c1" />
                  <div className="overlay overlay--column c2" />
                  <div className="overlay overlay--column c3" />
                </div>
              </div>
            </div>

            <aside className="side-panel side-panel--workflow">
              <h2>Layout Actions</h2>
              <p className="helper">Drag boundaries in the production tool. In this MVP, click a record to select it and use the main actions.</p>
              <details className="advanced-tools">
                <summary>Advanced boundary tools</summary>
                <p className="helper">Only needed when an entry is missing, split, or merged incorrectly.</p>
                <div className="workflow-actions workflow-actions--secondary">
                  <button className="secondary" type="button" onClick={addRecord}>Add Record</button>
                  <button className="secondary" type="button" onClick={splitSelected}>Split Selected</button>
                  <button className="secondary" type="button" onClick={mergeWithNext}>Merge With Next</button>
                </div>
              </details>
              <div className="workflow-actions">
                <button className="primary" type="button" onClick={saveLayout}>
                  Save Layout
                </button>
                <button className="primary" type="button" onClick={() => setPreviewOpen(true)}>
                  Generate Preview
                </button>
                <button className="primary" type="button" onClick={() => setPanel("processing")}>
                  Continue to AI Processing
                </button>
              </div>
              <p className="saved-state">{layoutStatus}</p>
              <p className="saved-state">Selected: Entry {activeRegion?.id}</p>
              <p className="saved-state">{workflowStatus}</p>
            </aside>
          </div>
        </section>
      )}

      {panel === "processing" && (
        <section className="split">
          <section className="quiet-section">
            <h2>AI Processing</h2>
              <p className="notice">Choose one configured provider for this page. You can rerun the same saved crop with another provider to compare output before Admin Approval.</p>
            <div className="model-picker">
              <label className="field">
                <span>AI provider</span>
                <select
                  value={provider}
                  onChange={(event) => {
                    const nextProvider = event.target.value;
                    const nextConfig = aiProviders.find((option) => option.provider === nextProvider);
                    setProvider(nextProvider);
                    setModel(nextConfig?.models?.[0] || "");
                    setAiResultSummary("No AI run completed yet.");
                  }}
                >
                  {aiProviders.map((option) => (
                    <option key={option.provider} value={option.provider} disabled={!option.enabled}>
                      {option.enabled ? option.provider : `${option.provider} - needs API key`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Model</span>
                <select value={model} onChange={(event) => setModel(event.target.value)}>
                  {selectedProviderModels.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
            </div>
            {!selectedProviderReady && (
              <p className="notice notice--warning">
                {provider} is not configured yet. Add the {selectedProviderConfig?.missingSecret} Secret Manager value before running this provider.
              </p>
            )}
            <div className="run-card">
              <dl>
                <div><dt>Page</dt><dd>{activeDriveFile ? `${activeDriveFile.fileName} page ${activePdfPage}` : pageSummary.pageLabel}</dd></div>
                <div><dt>Provider</dt><dd>{provider}</dd></div>
                <div><dt>Model</dt><dd>{model}</dd></div>
                <div><dt>Run number</dt><dd>1</dd></div>
                <div><dt>Expected records</dt><dd>{regions.length}</dd></div>
              </dl>
              <button className="primary" type="button" onClick={startAiRun} disabled={processingBusy || !selectedProviderReady}>
                {processingBusy ? "Processing..." : processingComplete ? "Run Again" : "Start Selected AI Run"}
              </button>
            </div>
            {processingBusy && (
              <div className="processing-state" role="status" aria-live="polite">
                <span />
                <strong>Processing selected source image</strong>
                <p>{provider} is reading the page and returning structured register fields.</p>
              </div>
            )}
            <p className="saved-state">{workflowStatus}</p>
            <p className="saved-state">{aiResultSummary}</p>
            {aiRecords.length > 0 && (
              <div className="workflow-actions">
                <button className="primary" type="button" onClick={() => sendToAdminApproval()}>
                  Send to Admin Approval
                </button>
              </div>
            )}
            {aiRecords.length > 0 && (
              <div className="ai-result-panel">
                <h3>AI output preview</h3>
                {aiRecords.map((record, index) => {
                  const fields = record.fields || {};
                  const visibleFields = Object.entries(fields)
                    .filter(([, value]) => value?.value);

                  return (
                    <article className="ai-result-record" key={record.recordNumber || index}>
                      <strong>Record {record.recordNumber || index + 1}</strong>
                      {visibleFields.length ? (
                        <dl>
                          {visibleFields.map(([key, value]) => (
                            <div key={key}>
                              <dt>{key.replaceAll("_", " ")}</dt>
                              <dd>{value.value} <span>{value.uncertainty}</span></dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="helper">No readable values returned for this record.</p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="quiet-section">
            <div className="record-header">
              <div>
                <p className="eyebrow">Full Page Reference</p>
                <h2>{activeDriveFile ? `${activeDriveFile.fileName} page ${activePdfPage}` : pageSummary.pageLabel}</h2>
              </div>
              <span className="status">{provider}</span>
            </div>
            <div className="ai-full-page-reference">
              <img src={activeSourceImageSrc} alt={activeDriveFile ? `${activeDriveFile.fileName} page ${activePdfPage}` : "Selected source page"} />
            </div>
            <div className="processing-notes">
              <h3>Next step</h3>
              <p className="helper">After checking AI output, send all extracted records to Admin Approval. Admin can approve each record and then export approved records.</p>
              <p className="saved-state">{assignmentStatus}</p>
            </div>
          </section>
        </section>
      )}

      {panel === "admin-review" && (
        <AdminReviewWorkspace recordCount={regions.length} onApprovalQueueChanged={() => refreshDriveIntake()} />
      )}

      {panel === "export" && (
          <section className="quiet-section">
            <div className="record-header">
              <div>
                <p className="eyebrow">Approved Export</p>
                <h2>Download approved marriage records</h2>
              <p className="helper">Exports include only Admin-approved Approved Export Values. Unapproved AI readings are excluded.</p>
            </div>
            <span className="status">CSV</span>
          </div>
          <div className="run-card">
            <dl>
              <div><dt>Format</dt><dd>CSV</dd></div>
              <div><dt>Records</dt><dd>Approved only</dd></div>
              <div><dt>Values</dt><dd>Approved Export Value</dd></div>
              <div><dt>Source</dt><dd>Cloud SQL</dd></div>
            </dl>
            <a className="primary link-button" href="/api/admin/exports/approved-records">
              Download CSV
            </a>
          </div>
          <p className="saved-state">Excel .xlsx export can be added after CSV columns are confirmed.</p>
        </section>
      )}

      {previewOpen && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="previewTitle">
          <div className="modal__panel">
            <div className="modal__header">
              <div>
                <p className="eyebrow">Preview</p>
                <h2 id="previewTitle">Header and five marriage-entry previews</h2>
              </div>
              <button className="secondary" type="button" onClick={() => setPreviewOpen(false)}>Close Preview</button>
            </div>
            <ReviewerPreview headerBoundary={headerBoundary} records={previewRecordsFromLayout} sourceImageSrc={activeSourceImageSrc} />
          </div>
        </div>
      )}

      {postProcessOpen && provider !== "Google Gemini" && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="postProcessTitle">
          <div className="modal__panel modal__panel--narrow">
            <div className="modal__header">
              <div>
                <p className="eyebrow">AI Processing Complete</p>
                <h2 id="postProcessTitle">Choose the next step for Page 12</h2>
              </div>
              <button className="secondary" type="button" onClick={() => setPostProcessOpen(false)}>Close</button>
            </div>
            <div className="next-step-grid">
              <button className="primary" type="button" onClick={() => sendToAdminApproval()}>Send to Admin Approval</button>
              <button className="secondary" type="button" onClick={() => { setPostProcessOpen(false); setPanel("layout"); loadNextPage(); }}>Prepare Next Page</button>
            </div>
            <p className="saved-state">{assignmentStatus}</p>
          </div>
        </div>
      )}
    </main>
  );
}
