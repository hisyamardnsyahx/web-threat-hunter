"use client";

import { useState } from "react";
import { FileJson, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReportExportButtons({ investigationId }: { investigationId?: string }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function exportReport(format: "json" | "pdf") {
    if (!investigationId) {
      setStatus("No investigation selected.");
      return;
    }
    setBusy(format);
    setStatus("");
    try {
      const response = await fetch(`/api/investigations/${investigationId}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format }),
      });
      if (!response.ok) {
        throw new Error(`Export failed with status ${response.status}`);
      }
      const report = await response.json();
      setStatus(`Generated ${format.toUpperCase()} report: ${report.id}`);
    } catch {
      setStatus("Report API unavailable.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="default" disabled={busy !== null} onClick={() => exportReport("json")}>
        <FileJson size={14} />
        Export JSON
      </Button>
      <Button variant="secondary" disabled={busy !== null} onClick={() => exportReport("pdf")}>
        <FileText size={14} />
        Export PDF
      </Button>
      {status ? <span className="mono text-xs text-muted-foreground">{status}</span> : null}
    </div>
  );
}
