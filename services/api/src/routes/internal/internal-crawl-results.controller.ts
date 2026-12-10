import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { IsArray, IsIn, IsObject, IsOptional, IsString } from "class-validator";
import { InternalApiKeyGuard } from "../../auth/internal-api-key.guard";
import { QueueService } from "../../queues/queue.service";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { AgentEventsService } from "../agent-events/agent-events.service";

class CrawlResultDto {
  @IsString()
  url!: string;

  @IsString()
  final_url!: string;

  @IsIn(["success", "partial_success", "failed", "blocked"])
  status!: "success" | "partial_success" | "failed" | "blocked";

  @IsString()
  title!: string;

  @IsString()
  meta_description!: string;

  @IsString()
  visible_text!: string;

  @IsArray()
  @IsObject({ each: true })
  links!: Array<Record<string, unknown>>;

  @IsArray()
  @IsString({ each: true })
  buttons!: string[];

  @IsArray()
  @IsObject({ each: true })
  forms!: Array<Record<string, unknown>>;

  @IsArray()
  @IsString({ each: true })
  payment_indicators!: string[];

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  payment_accounts?: Array<Record<string, unknown>>;

  @IsArray()
  @IsString({ each: true })
  gambling_indicators!: string[];

  @IsOptional()
  @IsString()
  screenshot_path?: string;

  @IsOptional()
  @IsString()
  error?: string;
}

class StoreCrawlResultDto {
  @IsString()
  investigationId!: string;

  @IsString()
  targetId!: string;

  @IsString()
  sourceAgent!: string;

  @IsObject()
  result!: CrawlResultDto;
}

@Controller("internal/crawl-results")
@UseGuards(InternalApiKeyGuard)
export class InternalCrawlResultsController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly queueService: QueueService,
    private readonly agentEvents: AgentEventsService,
  ) {}

  @Post()
  async store(@Body() body: StoreCrawlResultDto) {
    if (!["success", "partial_success"].includes(body.result.status)) {
      this.repository.updateTargetStatus(body.targetId, body.result.status === "blocked" ? "rejected" : "failed");
      const investigation = this.repository.failInvestigationIfAllTargetsFailed(body.investigationId);
      this.agentEvents.record({
        investigationId: body.investigationId,
        targetId: body.targetId,
        agentId: body.sourceAgent || "browser-agent",
        agentName: "Browser Agent",
        channel: "browser",
        eventType: "failed",
        message: body.result.error || "Browser Use crawl did not complete successfully.",
        metadata: {
          status: body.result.status,
          error: body.result.error,
          url: body.result.url,
          finalUrl: body.result.final_url,
        },
      });
      if (investigation.status === "failed") {
        this.agentEvents.record({
          investigationId: body.investigationId,
          channel: "system",
          eventType: "failed",
          message: "Investigation failed because all crawl targets failed or were rejected.",
          metadata: { status: investigation.status },
        });
      }
      return { stored: false, status: body.result.status };
    }

    const stored = this.repository.addCrawledPage({
      targetId: body.targetId,
      url: body.result.url,
      finalUrl: body.result.final_url,
      title: body.result.title,
      metaDescription: body.result.meta_description,
      visibleText: body.result.visible_text,
      links: body.result.links,
      buttons: body.result.buttons,
      forms: body.result.forms,
      paymentIndicators: body.result.payment_indicators,
      paymentAccounts: body.result.payment_accounts || [],
      gamblingIndicators: body.result.gambling_indicators,
      screenshotPath: body.result.screenshot_path,
      crawlDepth: 1,
      sourceAgent: body.sourceAgent,
    });

    this.agentEvents.record({
      investigationId: body.investigationId,
      targetId: body.targetId,
      crawledPageId: stored.page.id,
      agentId: body.sourceAgent || "browser-agent",
      agentName: "Browser Agent",
      channel: "scrape",
      eventType: "completed",
      message: "Browser Use crawl result stored and classification job queued.",
      metadata: { screenshotId: stored.screenshot?.id, status: body.result.status },
    });

    await this.queueService.enqueue("classification", "CLASSIFICATION_JOB", {
      investigationId: body.investigationId,
      targetId: body.targetId,
      crawledPageId: stored.page.id,
      url: stored.page.url,
      final_url: stored.page.finalUrl,
      title: stored.page.title,
      meta_description: stored.page.metaDescription,
      visible_text: stored.page.visibleText,
      links: stored.page.links,
      buttons: stored.page.buttons,
      payment_indicators: stored.page.paymentIndicators,
      payment_accounts: stored.page.paymentAccounts,
      gambling_indicators: stored.page.gamblingIndicators,
    });

    return { stored: true, crawledPageId: stored.page.id, screenshotId: stored.screenshot?.id };
  }
}
