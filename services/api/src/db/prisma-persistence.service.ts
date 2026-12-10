import { Injectable, Logger } from "@nestjs/common";
import {
  AgentEvent,
  AuditLog,
  Classification,
  CrawledPage,
  EvidenceStatus,
  Investigation,
  PaymentEvidence,
  Report,
  Screenshot,
  Settings,
  Target,
} from "../common/domain";
import { PrismaService } from "./prisma.service";

type PrismaClientLike = Record<string, any>;

const userDefaults: Record<string, { email: string; name: string; role: string }> = {
  user_admin: { email: "admin@judolhunter.local", name: "GamblingSweep Admin", role: "admin" },
  user_supervisor: { email: "supervisor@judolhunter.local", name: "Supervisor Intel", role: "supervisor" },
  user_analyst: { email: "analyst@judolhunter.local", name: "Payment Analyst", role: "analyst" },
  user_investigator: { email: "investigator@judolhunter.local", name: "Investigator", role: "investigator" },
  user_demo: { email: "demo@judolhunter.local", name: "Demo Operator", role: "admin" },
  user_system: { email: "system@judolhunter.local", name: "System Runtime", role: "admin" },
};

@Injectable()
export class PrismaPersistenceService {
  private readonly logger = new Logger(PrismaPersistenceService.name);
  private pending = Promise.resolve();

  constructor(private readonly prisma: PrismaService) {}

  persistInvestigation(investigation: Investigation): void {
    this.enqueue("investigation", async (db) => {
      await this.ensureUser(db, investigation.createdBy);
      await db.investigation.upsert({
        where: { id: investigation.id },
        create: {
          id: investigation.id,
          title: investigation.title,
          description: investigation.description,
          status: investigation.status,
          searchMode: investigation.searchMode,
          maxResults: investigation.maxResults,
          crawlDepth: investigation.crawlDepth,
          maxPagesPerDomain: investigation.maxPagesPerDomain,
          seedUrlsJson: investigation.seedUrls,
          creator: { connect: { id: investigation.createdBy } },
          keywords: { create: investigation.keywords.map((keyword) => ({ keyword })) },
          createdAt: toDate(investigation.createdAt),
          updatedAt: toDate(investigation.updatedAt),
        },
        update: {
          title: investigation.title,
          description: investigation.description,
          status: investigation.status,
          searchMode: investigation.searchMode,
          maxResults: investigation.maxResults,
          crawlDepth: investigation.crawlDepth,
          maxPagesPerDomain: investigation.maxPagesPerDomain,
          seedUrlsJson: investigation.seedUrls,
          updatedAt: toDate(investigation.updatedAt),
          keywords: {
            deleteMany: {},
            create: investigation.keywords.map((keyword) => ({ keyword })),
          },
        },
      });
    });
  }

  deleteInvestigation(id: string): void {
    this.enqueue("investigation.delete", async (db) => {
      await db.investigation.delete({ where: { id } }).catch(() => undefined);
    });
  }

  persistTarget(target: Target): void {
    this.enqueue("target", async (db) => {
      await db.target.upsert({
        where: { id: target.id },
        create: {
          id: target.id,
          investigation: { connect: { id: target.investigationId } },
          source: target.source,
          sourceQuery: target.sourceQuery,
          url: target.url,
          normalizedUrl: target.normalizedUrl,
          domain: target.domain,
          title: target.title,
          snippet: target.snippet,
          exaScore: target.exaScore,
          status: target.status,
          riskScore: target.riskScore,
          createdAt: toDate(target.createdAt),
          updatedAt: toDate(target.updatedAt),
        },
        update: {
          source: target.source,
          sourceQuery: target.sourceQuery,
          url: target.url,
          normalizedUrl: target.normalizedUrl,
          domain: target.domain,
          title: target.title,
          snippet: target.snippet,
          exaScore: target.exaScore,
          status: target.status,
          riskScore: target.riskScore,
          updatedAt: toDate(target.updatedAt),
        },
      });
    });
  }

  persistCrawledPage(page: CrawledPage, target: Target, screenshot?: Screenshot): void {
    this.enqueue("crawled_page", async (db) => {
      await db.crawledPage.upsert({
        where: { id: page.id },
        create: {
          id: page.id,
          target: { connect: { id: page.targetId } },
          url: page.url,
          finalUrl: page.finalUrl,
          statusCode: page.statusCode,
          title: page.title,
          metaDescription: page.metaDescription,
          visibleText: page.visibleText,
          linksJson: page.links,
          buttonsJson: page.buttons,
          formsJson: page.forms,
          paymentIndicatorsJson: page.paymentIndicators,
          gamblingIndicatorsJson: page.gamblingIndicators,
          screenshotId: page.screenshotId,
          crawlDepth: page.crawlDepth,
          sourceAgent: page.sourceAgent,
          crawledAt: toDate(page.crawledAt),
        },
        update: {
          url: page.url,
          finalUrl: page.finalUrl,
          statusCode: page.statusCode,
          title: page.title,
          metaDescription: page.metaDescription,
          visibleText: page.visibleText,
          linksJson: page.links,
          buttonsJson: page.buttons,
          formsJson: page.forms,
          paymentIndicatorsJson: page.paymentIndicators,
          gamblingIndicatorsJson: page.gamblingIndicators,
          screenshotId: page.screenshotId,
          crawlDepth: page.crawlDepth,
          sourceAgent: page.sourceAgent,
          crawledAt: toDate(page.crawledAt),
        },
      });

      if (screenshot) {
        await this.upsertScreenshot(db, screenshot);
      }

      await db.target.update({
        where: { id: target.id },
        data: { status: target.status, riskScore: target.riskScore, updatedAt: toDate(target.updatedAt) },
      });
    });
  }

  persistClassification(classification: Classification, target: Target): void {
    this.enqueue("classification", async (db) => {
      await db.classification.upsert({
        where: { id: classification.id },
        create: {
          id: classification.id,
          target: { connect: { id: classification.targetId } },
          crawledPage: classification.crawledPageId ? { connect: { id: classification.crawledPageId } } : undefined,
          label: classification.label,
          category: classification.category,
          confidence: classification.confidence,
          riskLevel: classification.riskLevel,
          reasoning: classification.reasoning,
          matchedKeywordsJson: classification.matchedKeywords,
          evidenceJson: classification.evidenceIndicators,
          falsePositiveRisk: classification.falsePositiveRisk,
          createdAt: toDate(classification.createdAt),
        },
        update: {
          label: classification.label,
          category: classification.category,
          confidence: classification.confidence,
          riskLevel: classification.riskLevel,
          reasoning: classification.reasoning,
          matchedKeywordsJson: classification.matchedKeywords,
          evidenceJson: classification.evidenceIndicators,
          falsePositiveRisk: classification.falsePositiveRisk,
        },
      });

      await db.target.update({
        where: { id: target.id },
        data: { status: target.status, riskScore: target.riskScore, updatedAt: toDate(target.updatedAt) },
      });
    });
  }

  persistPaymentEvidence(evidence: PaymentEvidence, target: Target): void {
    this.enqueue("payment_evidence", async (db) => {
      await db.paymentEvidence.upsert({
        where: { id: evidence.id },
        create: {
          id: evidence.id,
          target: { connect: { id: evidence.targetId } },
          crawledPage: evidence.crawledPageId ? { connect: { id: evidence.crawledPageId } } : undefined,
          screenshot: evidence.screenshotId ? { connect: { id: evidence.screenshotId } } : undefined,
          evidenceType: evidence.evidenceType,
          value: evidence.value,
          normalizedValue: evidence.normalizedValue,
          bankName: evidence.bankName,
          accountHolder: evidence.accountHolder,
          surroundingText: evidence.surroundingText,
          confidence: evidence.confidence,
          status: evidence.status,
          sourceDomain: evidence.sourceDomain,
          sourceAgent: evidence.sourceAgent,
          discoveredAt: toDate(evidence.discoveredAt),
          createdAt: toDate(evidence.createdAt),
        },
        update: {
          evidenceType: evidence.evidenceType,
          value: evidence.value,
          normalizedValue: evidence.normalizedValue,
          bankName: evidence.bankName,
          accountHolder: evidence.accountHolder,
          surroundingText: evidence.surroundingText,
          confidence: evidence.confidence,
          status: evidence.status,
          sourceDomain: evidence.sourceDomain,
          sourceAgent: evidence.sourceAgent,
        },
      });

      await db.target.update({
        where: { id: target.id },
        data: { status: target.status, riskScore: target.riskScore, updatedAt: toDate(target.updatedAt) },
      });
    });
  }

  persistEvent(event: AgentEvent): void {
    this.enqueue("agent_event", async (db) => {
      if (event.investigationId === "agent-runtime") {
        await this.ensureRuntimeInvestigation(db);
      }
      await db.agentEvent.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          investigation: { connect: { id: event.investigationId } },
          target: event.targetId ? { connect: { id: event.targetId } } : undefined,
          crawledPage: event.crawledPageId ? { connect: { id: event.crawledPageId } } : undefined,
          agentId: event.agentId,
          agentName: event.agentName,
          channel: event.channel,
          eventType: event.eventType,
          message: event.message,
          metadataJson: event.metadata,
          createdAt: toDate(event.createdAt),
        },
        update: {
          agentId: event.agentId,
          agentName: event.agentName,
          channel: event.channel,
          eventType: event.eventType,
          message: event.message,
          metadataJson: event.metadata,
        },
      });
    });
  }

  persistAuditLog(auditLog: AuditLog): void {
    this.enqueue("audit_log", async (db) => {
      if (auditLog.actorId) {
        await this.ensureUser(db, auditLog.actorId);
      }
      await db.auditLog.upsert({
        where: { id: auditLog.id },
        create: {
          id: auditLog.id,
          actor: auditLog.actorId ? { connect: { id: auditLog.actorId } } : undefined,
          action: auditLog.action,
          entityType: auditLog.entityType,
          entityId: auditLog.entityId,
          metadataJson: auditLog.metadata,
          createdAt: toDate(auditLog.createdAt),
        },
        update: {
          action: auditLog.action,
          entityType: auditLog.entityType,
          entityId: auditLog.entityId,
          metadataJson: auditLog.metadata,
        },
      });
    });
  }

  persistReport(report: Report, content: string): void {
    this.enqueue("report", async (db) => {
      await db.report.upsert({
        where: { id: report.id },
        create: {
          id: report.id,
          investigation: { connect: { id: report.investigationId } },
          format: report.format,
          storageUrl: report.storageUrl,
          fileHash: report.fileHash,
          content,
          generatedAt: toDate(report.generatedAt),
        },
        update: {
          format: report.format,
          storageUrl: report.storageUrl,
          fileHash: report.fileHash,
          content,
        },
      });
    });
  }

  persistSettings(settings: Settings): void {
    this.enqueue("settings", async (db) => {
      await db.setting.upsert({
        where: { key: "runtime" },
        create: { key: "runtime", valueJson: settings },
        update: { valueJson: settings },
      });
    });
  }

  updateEvidenceStatus(evidence: PaymentEvidence, status: EvidenceStatus): void {
    this.enqueue("evidence.status", async (db) => {
      await db.paymentEvidence.update({
        where: { id: evidence.id },
        data: { status },
      });
    });
  }

  private async upsertScreenshot(db: PrismaClientLike, screenshot: Screenshot): Promise<void> {
    await db.screenshot.upsert({
      where: { id: screenshot.id },
      create: {
        id: screenshot.id,
        target: { connect: { id: screenshot.targetId } },
        crawledPage: screenshot.crawledPageId ? { connect: { id: screenshot.crawledPageId } } : undefined,
        storageUrl: screenshot.storageUrl,
        fileHash: screenshot.fileHash,
        width: screenshot.width,
        height: screenshot.height,
        capturedAt: toDate(screenshot.capturedAt),
      },
      update: {
        crawledPage: screenshot.crawledPageId ? { connect: { id: screenshot.crawledPageId } } : undefined,
        storageUrl: screenshot.storageUrl,
        fileHash: screenshot.fileHash,
        width: screenshot.width,
        height: screenshot.height,
        capturedAt: toDate(screenshot.capturedAt),
      },
    });
  }

  private async ensureUser(db: PrismaClientLike, id: string): Promise<void> {
    const defaults = userDefaults[id] || {
      email: `${id.replace(/[^a-z0-9._-]/gi, "_")}@judolhunter.local`,
      name: id,
      role: "investigator",
    };
    await db.user.upsert({
      where: { id },
      create: { id, ...defaults },
      update: { name: defaults.name, email: defaults.email, role: defaults.role },
    });
  }

  private async ensureRuntimeInvestigation(db: PrismaClientLike): Promise<void> {
    await this.ensureUser(db, "user_system");
    await db.investigation.upsert({
      where: { id: "agent-runtime" },
      create: {
        id: "agent-runtime",
        title: "Global Agent Runtime",
        description: "Synthetic investigation used for worker heartbeat persistence.",
        status: "running",
        searchMode: "auto",
        maxResults: 0,
        crawlDepth: 1,
        maxPagesPerDomain: 1,
        seedUrlsJson: [],
        creator: { connect: { id: "user_system" } },
        keywords: { create: [] },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      update: {
        status: "running",
        updatedAt: new Date(),
      },
    });
  }

  private enqueue(label: string, task: (db: PrismaClientLike) => Promise<void>): void {
    if (!this.prisma.isEnabled()) {
      return;
    }

    this.pending = this.pending
      .then(async () => {
        const client = await this.prisma.getClient();
        if (!client) {
          return;
        }
        await task(client as PrismaClientLike);
      })
      .catch((error: unknown) => {
        this.logger.warn(`${label} persistence failed: ${error instanceof Error ? error.message : String(error)}`);
      });
  }
}

function toDate(value: string): Date {
  return new Date(value);
}
