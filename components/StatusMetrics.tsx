"use client";

import { useEffect, useState } from "react";

type WorkflowStats = {
  importedFiles: number;
  pagesTotal: number;
  layoutRequiredPages: number;
  layoutReadyPages: number;
  aiProcessedPages: number;
  approvedPages: number;
  pendingAdminRecords: number;
  approvedRecords: number;
  exportReadyRecords: number;
};

export function StatusMetrics() {
  const [stats, setStats] = useState<WorkflowStats | null>(null);
  const [status, setStatus] = useState("Loading live workflow status...");

  useEffect(() => {
    let isMounted = true;

    async function loadStats() {
      const response = await fetch("/api/workflow/status", { cache: "no-store" });
      const result = await response.json();

      if (!isMounted) return;

      if (result.stats) {
        setStats(result.stats);
        setStatus(`Live from ${result.persistence === "database" ? "Cloud SQL" : "mock mode"}.`);
      } else {
        setStatus(result.message || "Workflow status is not available.");
      }
    }

    loadStats().catch(() => {
      if (isMounted) setStatus("Could not load live workflow status.");
    });

    return () => {
      isMounted = false;
    };
  }, []);

  if (!stats) {
    return (
      <section className="dashboard dashboard--live" aria-label="Project status">
        <article className="metric metric--wide">
          <span>-</span>
          <label>{status}</label>
        </article>
      </section>
    );
  }

  return (
    <section className="dashboard dashboard--live" aria-label="Project status">
      <article className="metric">
        <span>{stats.importedFiles}</span>
        <label>Imported source files</label>
      </article>
      <article className="metric">
        <span>{stats.pagesTotal}</span>
        <label>PDF/image page jobs</label>
      </article>
      <article className="metric">
        <span>{stats.pendingAdminRecords}</span>
        <label>Records awaiting approval</label>
      </article>
      <article className="metric">
        <span>{stats.exportReadyRecords}</span>
        <label>Records ready for CSV</label>
      </article>
      <article className="metric metric--wide">
        <strong>Page pipeline</strong>
        <label>
          Layout required {stats.layoutRequiredPages} · Layout ready {stats.layoutReadyPages} · AI processed {stats.aiProcessedPages} · Approved {stats.approvedPages}
        </label>
      </article>
      <article className="metric metric--wide">
        <strong>Export status</strong>
        <label>{stats.approvedRecords} approved record(s). {status}</label>
      </article>
    </section>
  );
}
