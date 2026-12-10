import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { InMemoryRepository } from "../repositories/in-memory.repository";

@Injectable()
export class ReportGeneratorService {
  constructor(private readonly repository: InMemoryRepository) {}

  generateJson(investigationId: string): string {
    const investigation = this.repository.getInvestigation(investigationId);
    const targets = this.repository.listTargets(investigationId);
    const evidence = targets.flatMap((target) => this.repository.listEvidence(target.id));
    const screenshots = targets.flatMap((target) => this.repository.listScreenshots(target.id));
    const classifications = targets.flatMap((target) => this.repository.listClassifications(target.id));
    const events = this.repository.listEvents(investigationId);
    const summary = {
      totalTargets: targets.length,
      suspectedTargets: targets.filter((target) => target.riskScore >= 70).length,
      rejectedTargets: targets.filter((target) => ["rejected", "false_positive"].includes(target.status)).length,
      evidenceCount: evidence.length,
      screenshotsCount: screenshots.length,
    };

    const report = {
      reportId: createHash("sha256").update(`${investigationId}:${new Date().toISOString()}`).digest("hex").slice(0, 16),
      investigationId,
      title: investigation.title,
      createdBy: investigation.createdBy,
      generatedAt: new Date().toISOString(),
      summary,
      targets,
      classifications,
      evidence,
      screenshotAppendix: screenshots,
      agentActivityTimeline: events,
    };

    return JSON.stringify(report, null, 2);
  }

  generatePdfPlaceholder(investigationId: string): string {
    const investigation = this.repository.getInvestigation(investigationId);
    const stats = this.repository.getStats(investigationId);
    const lines = [
      "GamblingSweep Intelligence Report",
      `Investigation: ${investigation.title}`,
      `Generated: ${new Date().toISOString()}`,
      `Total targets: ${stats.totalTargets}`,
      `Suspected targets: ${stats.suspected}`,
      `Rejected targets: ${stats.rejected}`,
      `Evidence count: ${stats.evidence}`,
      `Screenshots: ${stats.screenshots}`,
    ];
    return buildMinimalPdf(lines);
  }
}

function buildMinimalPdf(lines: string[]): string {
  const text = lines.map((line, index) => `BT /F1 12 Tf 72 ${740 - index * 18} Td (${escapePdfText(line)}) Tj ET`).join("\n");
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${text.length} >> stream\n${text}\nendstream endobj`,
  ];
  let offset = "%PDF-1.4\n".length;
  const xref = ["0000000000 65535 f "];
  const body = objects
    .map((object) => {
      xref.push(`${String(offset).padStart(10, "0")} 00000 n `);
      offset += object.length + 1;
      return object;
    })
    .join("\n");
  const xrefStart = "%PDF-1.4\n".length + body.length + 1;
  return `%PDF-1.4\n${body}\nxref\n0 ${xref.length}\n${xref.join("\n")}\ntrailer << /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
}

function escapePdfText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}
