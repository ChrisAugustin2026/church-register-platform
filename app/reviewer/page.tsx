import { ReviewerRecordShell } from "@/components/ReviewerRecordShell";
import { StatusMetrics } from "@/components/StatusMetrics";
import { pageSummary, sampleFields } from "@/lib/mock-data";

export default function ReviewerPage() {
  return (
    <main>
      <StatusMetrics />

      <nav className="tabs" aria-label="Reviewer workspace">
        <button className="tab active" type="button">Reviewer Record</button>
      </nav>

      <ReviewerRecordShell fallbackGroups={sampleFields} fallbackRecordCount={pageSummary.recordCount} />
    </main>
  );
}
