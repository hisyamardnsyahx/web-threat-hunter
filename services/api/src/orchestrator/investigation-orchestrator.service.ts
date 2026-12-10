import { Injectable } from "@nestjs/common";
import { InMemoryRepository } from "../repositories/in-memory.repository";
import { QueueService } from "../queues/queue.service";
import { AgentEventsService } from "../routes/agent-events/agent-events.service";

@Injectable()
export class InvestigationOrchestratorService {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly queueService: QueueService,
    private readonly agentEvents: AgentEventsService,
  ) {}

  async run(investigationId: string, actorId?: string): Promise<Record<string, unknown>> {
    const investigation = this.repository.updateInvestigation(investigationId, { status: "queued" }, actorId);
    this.repository.appendAuditLog({
      actorId: actorId || investigation.createdBy,
      action: "investigation.run",
      entityType: "investigation",
      entityId: investigationId,
      metadata: { searchMode: investigation.searchMode },
    });
    this.agentEvents.record({
      investigationId,
      channel: "system",
      eventType: "started",
      message: `Investigation queued: ${investigation.title}`,
      metadata: { searchMode: investigation.searchMode },
    });

    const queuedJobs: Record<string, unknown>[] = [];
    let discoveryQueued: Record<string, unknown> | undefined;
    if (investigation.keywords.length > 0) {
      const discoveryJob = {
        investigationId,
        keywords: investigation.keywords,
        seedUrls: investigation.seedUrls,
        searchMode: investigation.searchMode,
        maxResults: investigation.maxResults,
      };
      discoveryQueued = await this.queueService.enqueue("discovery", "DISCOVERY_JOB", discoveryJob);
      queuedJobs.push(discoveryQueued);
    }

    for (const target of this.repository.listTargets(investigationId)) {
      queuedJobs.push(
        await this.queueService.enqueue("crawl", "CRAWL_JOB", {
          investigationId,
          targetId: target.id,
          url: target.url,
          depth: investigation.crawlDepth,
        }),
      );
    }

    this.repository.updateInvestigation(investigationId, { status: "running" }, actorId);
    this.agentEvents.record({
      investigationId,
      channel: investigation.keywords.length > 0 ? "search" : "browser",
      eventType: "progress",
      message: investigation.keywords.length > 0 ? "Discovery and crawl jobs scheduled." : "Seed URL crawl jobs scheduled.",
      metadata: { queuedJobs },
    });
    return { investigationId, queued: discoveryQueued || queuedJobs, queuedJobs };
  }

  stop(investigationId: string, actorId?: string): Record<string, unknown> {
    const investigation = this.repository.updateInvestigation(investigationId, { status: "stopped" }, actorId);
    this.repository.appendAuditLog({
      actorId: actorId || investigation.createdBy,
      action: "investigation.stop",
      entityType: "investigation",
      entityId: investigationId,
      metadata: {},
    });
    this.agentEvents.record({
      investigationId,
      channel: "system",
      eventType: "completed",
      message: "Investigation stopped by operator.",
      metadata: { status: investigation.status },
    });
    return { investigationId, status: investigation.status };
  }

  async retry(investigationId: string, actorId?: string): Promise<Record<string, unknown>> {
    this.agentEvents.record({
      investigationId,
      channel: "system",
      eventType: "progress",
      message: "Retrying failed jobs for investigation.",
      metadata: {},
    });
    const investigation = this.repository.getInvestigation(investigationId);
    this.repository.appendAuditLog({
      actorId: actorId || investigation.createdBy,
      action: "investigation.retry",
      entityType: "investigation",
      entityId: investigationId,
      metadata: {},
    });
    return this.run(investigationId, actorId);
  }
}
