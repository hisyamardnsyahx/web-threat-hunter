import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsArray, IsNumber, IsOptional, IsString, IsUrl, ValidateNested } from "class-validator";
import { InternalApiKeyGuard } from "../../auth/internal-api-key.guard";
import { QueueService } from "../../queues/queue.service";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { shouldQueueBrowserCrawl } from "../../services/discovery/crawl-intent";
import { AgentEventsService } from "../agent-events/agent-events.service";

class DiscoveryResultDto {
  @IsString()
  title!: string;

  @IsUrl({ require_tld: false })
  url!: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  highlights?: string[];

  @IsOptional()
  @IsNumber()
  score?: number;

  @IsOptional()
  @IsString()
  sourceQuery?: string;

  @IsOptional()
  @IsString()
  crawlIntent?: string;
}

class StoreDiscoveryResultsDto {
  @IsString()
  investigationId!: string;

  @IsOptional()
  @IsString()
  sourceAgent?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiscoveryResultDto)
  results!: DiscoveryResultDto[];
}

@Controller("internal/discovery-results")
@UseGuards(InternalApiKeyGuard)
export class InternalDiscoveryResultsController {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly queueService: QueueService,
    private readonly agentEvents: AgentEventsService,
  ) {}

  @Post()
  async store(@Body() body: StoreDiscoveryResultsDto) {
    const investigation = this.repository.getInvestigation(body.investigationId);
    const createdTargets: string[] = [];
    const queuedCrawlTargets: string[] = [];
    const skippedCrawlTargets: string[] = [];
    const skippedUrls: string[] = [];

    for (const result of body.results) {
      if (createdTargets.length >= investigation.maxResults) {
        break;
      }
      if (!this.isAllowedUrl(result.url)) {
        skippedUrls.push(result.url);
        continue;
      }

      const target = this.repository.addTarget({
        investigationId: body.investigationId,
        source: "exa",
        sourceQuery: result.sourceQuery || investigation.keywords.join(", "),
        url: result.url,
        title: result.title,
        snippet: result.summary || result.highlights?.join(" "),
        exaScore: result.score,
      });
      createdTargets.push(target.id);
      this.agentEvents.record({
        investigationId: body.investigationId,
        targetId: target.id,
        agentId: body.sourceAgent || "discovery-worker",
        agentName: "Discovery Worker",
        channel: "search",
        eventType: "discovered",
        message: `Discovered target from autonomous search: ${target.url}`,
        metadata: { sourceQuery: target.sourceQuery, score: target.exaScore, crawlIntent: result.crawlIntent },
      });
      if (!shouldQueueBrowserCrawl(result.crawlIntent)) {
        skippedCrawlTargets.push(target.id);
        this.agentEvents.record({
          investigationId: body.investigationId,
          targetId: target.id,
          agentId: body.sourceAgent || "discovery-worker",
          agentName: "Discovery Worker",
          channel: "search",
          eventType: "progress",
          message: `Skipped browser crawl for public-content-only target: ${target.url}`,
          metadata: { crawlIntent: result.crawlIntent },
        });
        continue;
      }
      await this.queueService.enqueue("crawl", "CRAWL_JOB", {
        investigationId: body.investigationId,
        targetId: target.id,
        url: target.url,
        depth: investigation.crawlDepth,
        crawlIntent: result.crawlIntent || "unknown",
      });
      queuedCrawlTargets.push(target.id);
    }

    return {
      stored: true,
      created: createdTargets.length,
      targetIds: createdTargets,
      queuedCrawlTargets,
      skippedCrawlTargets,
      skippedUrls,
    };
  }

  private isAllowedUrl(rawUrl: string): boolean {
    try {
      const settings = this.repository.getSettings();
      const parsed = new URL(rawUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return false;
      }
      const host = parsed.hostname.toLowerCase();
      if (settings.blocklist.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
        return false;
      }
      if (settings.allowlist.length > 0 && !settings.allowlist.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))) {
        return false;
      }
      return !isPrivateHost(host);
    } catch {
      return false;
    }
  }
}

function isPrivateHost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost")) {
    return true;
  }

  const parts = host.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  const [first, second] = parts;
  return (
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}
