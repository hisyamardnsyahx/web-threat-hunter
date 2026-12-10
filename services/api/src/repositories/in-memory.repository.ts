import { Injectable, NotFoundException, Optional } from "@nestjs/common";
import { createHash } from "node:crypto";
import {
  AgentEvent,
  AuditLog,
  Classification,
  CrawledPage,
  EvidenceConfidence,
  EvidenceStatus,
  Investigation,
  PaymentEvidence,
  Report,
  Screenshot,
  Settings,
  Target,
  TargetStatus,
} from "../common/domain";
import { createId, nowIso } from "../common/id";
import { PrismaPersistenceService } from "../db/prisma-persistence.service";

type CreateInvestigationData = {
  title: string;
  description?: string;
  keywords: string[];
  seedUrls: string[];
  searchMode: "fast" | "auto" | "deep";
  maxResults: number;
  crawlDepth: number;
  maxPagesPerDomain: number;
};

@Injectable()
export class InMemoryRepository {
  private investigations: Investigation[] = [];
  private targets: Target[] = [];
  private pages: CrawledPage[] = [];
  private screenshots: Screenshot[] = [];
  private classifications: Classification[] = [];
  private evidence: PaymentEvidence[] = [];
  private events: AgentEvent[] = [];
  private auditLogs: AuditLog[] = [];
  private reports: Report[] = [];
  private reportContent = new Map<string, string>();
  private settings: Settings = {
    exaConfigured: Boolean(process.env.EXA_API_KEY),
    exaApiKey: process.env.EXA_API_KEY || undefined,
    browserUseApiKey: process.env.BROWSER_USE_API_KEY || undefined,
    browserUseApiKeyConfigured: Boolean(process.env.BROWSER_USE_API_KEY),
    llmApiKey:
      process.env.GOOGLE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.LLM_API_KEY ||
      undefined,
    llmApiKeyConfigured: Boolean(
      process.env.GOOGLE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.LLM_API_KEY,
    ),
    browserUseMode:
      process.env.BROWSER_USE_MODE === "cloud" ? "cloud" : "local",
    llmModel: process.env.LLM_MODEL || "ChatBrowserUse",
    crawlTimeoutSeconds: Number(process.env.BROWSER_TIMEOUT_SECONDS || 30),
    maxPagesPerDomain: 5,
    storageBucket: process.env.S3_BUCKET || "evidence-screenshots",
    rateLimitPerMinute: 60,
    blocklist: ["localhost", "127.0.0.1", "169.254.169.254"],
    allowlist: [],
    autonomousModeEnabled: false,
    autonomousIntervalMinutes: Number(
      process.env.AUTONOMOUS_INTERVAL_MINUTES || 60,
    ),
    autonomousMaxKeywordsPerRun: Number(
      process.env.AUTONOMOUS_MAX_KEYWORDS_PER_RUN || 8,
    ),
    autonomousMaxInvestigationsPerDay: Number(
      process.env.AUTONOMOUS_MAX_INVESTIGATIONS_PER_DAY || 24,
    ),
    autonomousSeedKeywords: (
      process.env.AUTONOMOUS_SEED_KEYWORDS ||
      "qris slot,deposit dana,bonus new member"
    )
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean),
  };

  constructor(
    @Optional() private readonly persistence?: PrismaPersistenceService,
  ) {}

  listInvestigations(): Investigation[] {
    return [...this.investigations].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }

  getInvestigation(id: string): Investigation {
    const investigation = this.investigations.find((item) => item.id === id);
    if (!investigation) {
      throw new NotFoundException(`Investigation ${id} not found`);
    }
    return investigation;
  }

  createInvestigation(
    data: CreateInvestigationData,
    actorId = "user_real",
  ): Investigation {
    const createdAt = nowIso();
    const investigation: Investigation = {
      id: createId("inv"),
      title: data.title,
      description: data.description || "",
      status: "draft",
      keywords: data.keywords,
      seedUrls: data.seedUrls,
      searchMode: data.searchMode,
      maxResults: data.maxResults,
      crawlDepth: data.crawlDepth,
      maxPagesPerDomain: data.maxPagesPerDomain,
      createdBy: actorId,
      createdAt,
      updatedAt: createdAt,
    };
    this.investigations.unshift(investigation);
    this.persistence?.persistInvestigation(investigation);
    this.appendAuditLog({
      actorId: investigation.createdBy,
      action: "investigation.create",
      entityType: "investigation",
      entityId: investigation.id,
      metadata: {
        keywords: investigation.keywords,
        seedUrls: investigation.seedUrls,
      },
    });

    for (const seedUrl of data.seedUrls) {
      this.addTarget({
        investigationId: investigation.id,
        source: "seed",
        sourceQuery: "manual seed",
        url: seedUrl,
        title: "Seed URL",
        snippet: "Manual seed target awaiting Browser Use crawl.",
        exaScore: undefined,
      });
    }

    return investigation;
  }

  updateInvestigation(
    id: string,
    data: Partial<
      CreateInvestigationData & { status: Investigation["status"] }
    >,
    actorId?: string,
  ): Investigation {
    const current = this.getInvestigation(id);
    Object.assign(current, data, { updatedAt: nowIso() });
    this.persistence?.persistInvestigation(current);
    this.appendAuditLog({
      actorId: actorId || current.createdBy,
      action: "investigation.update",
      entityType: "investigation",
      entityId: id,
      metadata: data,
    });
    return current;
  }

  deleteInvestigation(id: string): { deleted: true } {
    const current = this.getInvestigation(id);
    this.investigations = this.investigations.filter((item) => item.id !== id);
    this.targets = this.targets.filter((item) => item.investigationId !== id);
    this.events = this.events.filter((item) => item.investigationId !== id);
    this.persistence?.deleteInvestigation(id);
    this.appendAuditLog({
      actorId: current.createdBy,
      action: "investigation.delete",
      entityType: "investigation",
      entityId: id,
      metadata: {},
    });
    return { deleted: true };
  }

  addTarget(data: {
    investigationId: string;
    source: Target["source"];
    sourceQuery?: string;
    url: string;
    title?: string;
    snippet?: string;
    exaScore?: number;
  }): Target {
    const normalizedUrl = this.normalizeUrl(data.url);
    const createdAt = nowIso();
    const target: Target = {
      id: createId("target"),
      investigationId: data.investigationId,
      source: data.source,
      sourceQuery: data.sourceQuery,
      url: data.url,
      normalizedUrl,
      domain: new URL(normalizedUrl).hostname.replace(/^www\./, ""),
      title: data.title,
      snippet: data.snippet,
      exaScore: data.exaScore,
      status: "discovered",
      riskScore: 0,
      createdAt,
      updatedAt: createdAt,
    };
    this.targets.unshift(target);
    this.persistence?.persistTarget(target);
    return target;
  }

  addCrawledPage(data: {
    targetId: string;
    url: string;
    finalUrl: string;
    title: string;
    metaDescription: string;
    visibleText: string;
    links: Array<Record<string, unknown>>;
    buttons: string[];
    forms: Array<Record<string, unknown>>;
    paymentIndicators: string[];
    paymentAccounts?: Array<Record<string, unknown>>;
    gamblingIndicators: string[];
    screenshotPath?: string;
    crawlDepth: number;
    sourceAgent: string;
  }): { page: CrawledPage; screenshot?: Screenshot } {
    const target = this.getTarget(data.targetId);
    const page: CrawledPage = {
      id: createId("page"),
      targetId: data.targetId,
      url: sanitizeText(data.url),
      finalUrl: sanitizeText(data.finalUrl),
      statusCode: 200,
      title: sanitizeText(data.title),
      metaDescription: sanitizeText(data.metaDescription),
      visibleText: sanitizeText(data.visibleText),
      links: sanitizeJsonRecords(data.links),
      buttons: data.buttons.map(sanitizeText),
      forms: sanitizeJsonRecords(data.forms),
      paymentIndicators: data.paymentIndicators.map(sanitizeText),
      paymentAccounts: sanitizeJsonRecords(data.paymentAccounts || []),
      gamblingIndicators: data.gamblingIndicators.map(sanitizeText),
      crawlDepth: data.crawlDepth,
      sourceAgent: sanitizeText(data.sourceAgent),
      crawledAt: nowIso(),
    };
    this.pages.unshift(page);

    let screenshot: Screenshot | undefined;
    if (data.screenshotPath) {
      const screenshotPath = sanitizeText(data.screenshotPath);
      const fileHash = createHash("sha256")
        .update(screenshotPath)
        .digest("hex");
      screenshot = {
        id: createId("shot"),
        targetId: data.targetId,
        crawledPageId: page.id,
        storageUrl: screenshotPath,
        fileHash,
        width: 0,
        height: 0,
        capturedAt: nowIso(),
      };
      page.screenshotId = screenshot.id;
      this.screenshots.unshift(screenshot);
    }

    target.status = "crawled";
    target.riskScore = Math.max(target.riskScore, crawlRiskScore(data));
    target.updatedAt = nowIso();
    this.persistence?.persistCrawledPage(page, target, screenshot);
    return { page, screenshot };
  }

  listTargets(investigationId?: string): Target[] {
    return this.targets.filter(
      (target) =>
        !investigationId || target.investigationId === investigationId,
    );
  }

  getTarget(id: string): Target {
    const target = this.targets.find((item) => item.id === id);
    if (!target) {
      throw new NotFoundException(`Target ${id} not found`);
    }
    return target;
  }

  updateTargetStatus(id: string, status: TargetStatus): Target {
    const target = this.getTarget(id);
    target.status = status;
    target.updatedAt = nowIso();
    this.persistence?.persistTarget(target);
    return target;
  }

  failInvestigationIfAllTargetsFailed(investigationId: string): Investigation {
    const investigation = this.getInvestigation(investigationId);
    const targets = this.listTargets(investigationId);
    const failedStatuses: TargetStatus[] = ["failed", "rejected"];
    const allTargetsFailed =
      targets.length > 0 &&
      targets.every((target) => failedStatuses.includes(target.status));

    if (allTargetsFailed && investigation.status !== "failed") {
      return this.updateInvestigation(investigationId, { status: "failed" }, "user_system");
    }

    return investigation;
  }

  addClassification(data: {
    targetId: string;
    crawledPageId: string;
    label: Classification["label"];
    category: Classification["category"];
    confidence: number;
    riskLevel: Classification["riskLevel"];
    reasoning: string;
    matchedKeywords: string[];
    evidenceIndicators: string[];
    falsePositiveRisk: string;
  }): Classification {
    const target = this.getTarget(data.targetId);
    const classification: Classification = {
      id: createId("cls"),
      targetId: data.targetId,
      crawledPageId: data.crawledPageId,
      label: data.label,
      category: data.category,
      confidence: data.confidence,
      riskLevel: data.riskLevel,
      reasoning: data.reasoning,
      matchedKeywords: data.matchedKeywords,
      evidenceIndicators: data.evidenceIndicators,
      falsePositiveRisk: data.falsePositiveRisk,
      createdAt: nowIso(),
    };
    this.classifications.unshift(classification);

    target.status = "classified";
    target.riskScore = Math.max(target.riskScore, classificationRiskScore(data));
    target.updatedAt = nowIso();
    this.persistence?.persistClassification(classification, target);
    return classification;
  }

  addPaymentEvidence(data: {
    targetId: string;
    crawledPageId: string;
    screenshotId?: string;
    evidenceType: PaymentEvidence["evidenceType"];
    value: string;
    normalizedValue: string;
    bankName?: string;
    accountHolder?: string;
    surroundingText: string;
    confidence: EvidenceConfidence;
    sourceAgent: string;
  }): PaymentEvidence {
    const target = this.getTarget(data.targetId);
    const item: PaymentEvidence = {
      id: createId("evidence"),
      targetId: data.targetId,
      crawledPageId: data.crawledPageId,
      screenshotId: data.screenshotId || "",
      evidenceType: data.evidenceType,
      value: data.value,
      normalizedValue: data.normalizedValue,
      bankName: data.bankName,
      accountHolder: data.accountHolder,
      surroundingText: data.surroundingText,
      confidence: data.confidence,
      status: "visible",
      sourceDomain: target.domain,
      sourceAgent: data.sourceAgent,
      discoveredAt: nowIso(),
      createdAt: nowIso(),
    };
    this.evidence.unshift(item);

    target.status = "extracted";
    target.riskScore = Math.max(
      target.riskScore,
      confidenceScore(data.confidence),
    );
    target.updatedAt = nowIso();
    this.persistence?.persistPaymentEvidence(item, target);
    return item;
  }

  listCrawledPages(targetId?: string): CrawledPage[] {
    return this.pages.filter((page) => !targetId || page.targetId === targetId);
  }

  listScreenshots(targetId?: string): Screenshot[] {
    return this.screenshots.filter(
      (screenshot) => !targetId || screenshot.targetId === targetId,
    );
  }

  getScreenshot(id: string): Screenshot {
    const screenshot = this.screenshots.find((item) => item.id === id);
    if (!screenshot) {
      throw new NotFoundException(`Screenshot ${id} not found`);
    }
    return screenshot;
  }

  listClassifications(targetId?: string): Classification[] {
    return this.classifications.filter(
      (classification) => !targetId || classification.targetId === targetId,
    );
  }

  listEvidence(targetId?: string): PaymentEvidence[] {
    return this.evidence.filter(
      (item) => !targetId || item.targetId === targetId,
    );
  }

  getEvidence(id: string): PaymentEvidence {
    const item = this.evidence.find((entry) => entry.id === id);
    if (!item) {
      throw new NotFoundException(`Evidence ${id} not found`);
    }
    return item;
  }

  updateEvidenceStatus(id: string, status: EvidenceStatus): PaymentEvidence {
    const item = this.getEvidence(id);
    item.status = status;
    this.persistence?.updateEvidenceStatus(item, status);
    return item;
  }

  appendEvent(
    event: Omit<AgentEvent, "id" | "createdAt"> & {
      id?: string;
      createdAt?: string;
    },
  ): AgentEvent {
    const stored: AgentEvent = {
      ...event,
      id: event.id || createId("evt"),
      createdAt: event.createdAt || nowIso(),
    };
    this.events.push(stored);
    this.persistence?.persistEvent(stored);
    return stored;
  }

  appendAuditLog(input: Omit<AuditLog, "id" | "createdAt">): AuditLog {
    const stored: AuditLog = {
      ...input,
      id: createId("audit"),
      createdAt: nowIso(),
    };
    this.auditLogs.unshift(stored);
    this.persistence?.persistAuditLog(stored);
    return stored;
  }

  listAuditLogs(): AuditLog[] {
    return [...this.auditLogs];
  }

  listEvents(investigationId: string): AgentEvent[] {
    return this.events
      .filter((event) => event.investigationId === investigationId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  getStats(investigationId: string): Record<string, number> {
    const targets = this.listTargets(investigationId);
    const evidence = this.evidence.filter((item) =>
      targets.some((target) => target.id === item.targetId),
    );
    return {
      investigations: this.investigations.length,
      totalTargets: targets.length,
      discovered: targets.filter((target) => target.status === "discovered")
        .length,
      suspected: targets.filter((target) => target.riskScore >= 70).length,
      rejected: targets.filter(
        (target) =>
          target.status === "rejected" || target.status === "false_positive",
      ).length,
      evidence: evidence.length,
      screenshots: this.screenshots.filter((shot) =>
        targets.some((target) => target.id === shot.targetId),
      ).length,
    };
  }

  listReports(investigationId?: string): Report[] {
    return this.reports.filter(
      (report) =>
        !investigationId || report.investigationId === investigationId,
    );
  }

  addReport(
    investigationId: string,
    format: "json" | "pdf",
    content: string,
  ): Report {
    const hash = createHash("sha256").update(content).digest("hex");
    const report: Report = {
      id: createId("report"),
      investigationId,
      format,
      storageUrl: `/reports/${investigationId}/${format}/${hash.slice(0, 12)}`,
      fileHash: hash,
      generatedAt: nowIso(),
    };
    this.reports.unshift(report);
    this.reportContent.set(report.id, content);
    this.persistence?.persistReport(report, content);
    return report;
  }

  getReport(id: string): Report {
    const report = this.reports.find((item) => item.id === id);
    if (!report) {
      throw new NotFoundException(`Report ${id} not found`);
    }
    return report;
  }

  getReportContent(id: string): string {
    this.getReport(id);
    return this.reportContent.get(id) || "";
  }

  getSettings(): Settings {
    return { ...this.settings };
  }

  getPublicSettings(): Omit<
    Settings,
    "exaApiKey" | "browserUseApiKey" | "llmApiKey"
  > {
    const {
      exaApiKey: _exaApiKey,
      browserUseApiKey: _browserUseApiKey,
      llmApiKey: _llmApiKey,
      ...publicSettings
    } = this.settings;
    return {
      ...publicSettings,
      exaConfigured: Boolean(
        this.settings.exaApiKey || process.env.EXA_API_KEY,
      ),
      browserUseApiKeyConfigured: Boolean(
        this.settings.browserUseApiKey || process.env.BROWSER_USE_API_KEY,
      ),
      llmApiKeyConfigured: Boolean(
        this.settings.llmApiKey ||
        process.env.GOOGLE_API_KEY ||
        process.env.GEMINI_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.LLM_API_KEY,
      ),
    };
  }

  updateSettings(data: Partial<Settings>): Settings {
    const sanitized = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    );
    this.settings = {
      ...this.settings,
      ...sanitized,
      exaConfigured: Boolean(
        sanitized.exaApiKey ||
        this.settings.exaApiKey ||
        process.env.EXA_API_KEY,
      ),
      browserUseApiKeyConfigured: Boolean(
        sanitized.browserUseApiKey ||
        this.settings.browserUseApiKey ||
        process.env.BROWSER_USE_API_KEY,
      ),
      llmApiKeyConfigured: Boolean(
        sanitized.llmApiKey ||
        this.settings.llmApiKey ||
        process.env.GOOGLE_API_KEY ||
        process.env.GEMINI_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.LLM_API_KEY,
      ),
    };
    const settings = this.getSettings();
    this.persistence?.persistSettings(settings);
    return settings;
  }

  private normalizeUrl(url: string): string {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  }
}

function confidenceScore(confidence: EvidenceConfidence): number {
  if (confidence === "critical") {
    return 90;
  }
  if (confidence === "high") {
    return 75;
  }
  if (confidence === "medium") {
    return 50;
  }
  return 25;
}

function crawlRiskScore(data: {
  finalUrl: string;
  title: string;
  metaDescription: string;
  visibleText: string;
  links: Array<Record<string, unknown>>;
  buttons: string[];
  forms: Array<Record<string, unknown>>;
  paymentIndicators: string[];
  paymentAccounts?: Array<Record<string, unknown>>;
  gamblingIndicators: string[];
  screenshotPath?: string;
}): number {
  const haystack = [
    data.finalUrl,
    data.title,
    data.metaDescription,
    data.visibleText,
    data.buttons.join(" "),
    data.links.map((link) => `${link.text || ""} ${link.href || ""}`).join(" "),
  ].join(" ").toLowerCase();
  let score = 0;
  score += Math.min(data.gamblingIndicators.length * 10, 25);
  score += Math.min(data.paymentIndicators.length * 8, 32);
  score += Math.min((data.paymentAccounts || []).length * 15, 30);
  score += data.forms.length > 0 ? 8 : 0;
  score += data.screenshotPath ? 5 : 0;
  if (["daftar", "login", "register", "masuk"].some((term) => haystack.includes(term))) {
    score += 8;
  }
  if (["deposit", "depo", "qris", "rekening", "dana", "ovo", "gopay"].some((term) => haystack.includes(term))) {
    score += 8;
  }
  return Math.min(score, 85);
}

function sanitizeText(value: string): string {
  return value.replace(/\u0000/g, "");
}

function sanitizeJsonRecords(records: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return records.map((record) => sanitizeJsonValue(record) as Record<string, unknown>);
}

function sanitizeJsonValue(value: unknown): unknown {
  if (typeof value === "string") {
    return sanitizeText(value);
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeJsonValue);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [key, sanitizeJsonValue(nestedValue)]),
    );
  }
  return value;
}

function classificationRiskScore(data: {
  label: Classification["label"];
  confidence: number;
  riskLevel: Classification["riskLevel"];
  evidenceIndicators: string[];
}): number {
  const riskFloor: Record<Classification["riskLevel"], number> = {
    low: 15,
    medium: 45,
    high: 70,
    critical: 85,
  };
  const labelFloor: Record<Classification["label"], number> = {
    non_gambling: 0,
    possible_gambling: 40,
    suspected_gambling: 70,
    confirmed_gambling_indicator: 88,
  };
  const evidenceBoost = Math.min(data.evidenceIndicators.length * 3, 9);
  return Math.min(
    98,
    Math.max(Math.round(data.confidence * 100) + evidenceBoost, riskFloor[data.riskLevel], labelFloor[data.label]),
  );
}
