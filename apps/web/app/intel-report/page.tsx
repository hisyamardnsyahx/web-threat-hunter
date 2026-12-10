import { FileJson, FileText } from "lucide-react";
import { getDashboardData } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";

export default async function IntelReportPage() {
  const data = await getDashboardData();
  return (
    <div className="page-stack">
      <section className="hero-panel panel">
        <div>
          <p className="mono topbar-label">INTEL REPORT · EXPORT</p>
          <h2>Investigation Report</h2>
          <p>Compile target list, classification, evidence, screenshot appendix, timeline, and file hash.</p>
        </div>
        <div className="hero-actions">
          <Button variant="default">
            <FileJson size={14} />
            Export JSON
          </Button>
          <Button variant="secondary">
            <FileText size={14} />
            Export PDF
          </Button>
        </div>
      </section>
      <Panel className="report-panel">
        <h2>{data.activeInvestigation?.title || "No investigation selected"}</h2>
        <div className="report-grid">
          <span>Total targets: {data.stats.totalTargets}</span>
          <span>Suspected: {data.stats.suspected}</span>
          <span>Rejected: {data.stats.rejected}</span>
          <span>Evidence: {data.stats.evidence}</span>
          <span>Screenshots: {data.stats.screenshots}</span>
        </div>
        <h3>Evidence Summary</h3>
        <ul>
          {data.evidence.length > 0 ? (
            data.evidence.map((item) => (
              <li key={item.id}>
                {item.evidenceType}: {item.value} from {item.sourceDomain} via {item.sourceAgent}
              </li>
            ))
          ) : (
            <li>No evidence has been extracted yet.</li>
          )}
        </ul>
      </Panel>
    </div>
  );
}
