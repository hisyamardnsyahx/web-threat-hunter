import { Injectable } from "@nestjs/common";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { AgentEventsService } from "../../routes/agent-events/agent-events.service";
import { QueueService } from "../../queues/queue.service";
import { ExaClient } from "./exa-client";
import { shouldQueueBrowserCrawl } from "../discovery/crawl-intent";
import { ExaQueryBuilder } from "./query-builder";
import { ExaResultRanker } from "./result-ranker";

@Injectable()
export class ExaDiscoveryAgent {
  constructor(
    private readonly exaClient: ExaClient,
    private readonly queryBuilder: ExaQueryBuilder,
    private readonly ranker: ExaResultRanker,
    private readonly repository: InMemoryRepository,
    private readonly queueService: QueueService,
    private readonly agentEvents: AgentEventsService,
  ) {}

  async discover(input: {
    investigationId: string;
    keywords: string[];
    searchMode: "fast" | "auto" | "deep";
    maxResults: number;
  }): Promise<Record<string, unknown>> {
    let created = 0;
    const seenQueries = new Set<string>();
    for (const keyword of input.keywords) {
      const queries = this.queryBuilder.build(keyword);
      for (let queryIndex = 0; queryIndex < queries.length; queryIndex += 1) {
        const query = queries[queryIndex];
        if (seenQueries.has(query)) {
          continue;
        }
        seenQueries.add(query);
        this.agentEvents.record({
          investigationId: input.investigationId,
          channel: "search",
          eventType: "progress",
          message: `Searching keywords: ${query}`,
          metadata: { keyword, query },
        });

        const results = await this.exaClient.search({
          query,
          numResults: input.maxResults,
          searchType: input.searchMode,
        });
        if (queries.length < input.maxResults * 2) {
          for (const followUpQuery of this.queryBuilder.buildFromResults(results)) {
            if (!seenQueries.has(followUpQuery) && !queries.includes(followUpQuery)) {
              queries.push(followUpQuery);
            }
          }
        }

        for (const result of this.ranker.dedupeAndRank(results)) {
          const target = this.repository.addTarget({
            investigationId: input.investigationId,
            source: "exa",
            sourceQuery: query,
            url: result.url,
            title: result.title,
            snippet: result.summary || result.highlights?.join(" "),
            exaScore: result.score,
          });
          created += 1;
          this.agentEvents.record({
            investigationId: input.investigationId,
            targetId: target.id,
            channel: "search",
            eventType: "discovered",
            message: `Search completed: discovered ${target.url} from search`,
            metadata: { query, score: result.score, crawlIntent: result.crawlIntent },
          });
          if (!shouldQueueBrowserCrawl(result.crawlIntent)) {
            this.agentEvents.record({
              investigationId: input.investigationId,
              targetId: target.id,
              channel: "search",
              eventType: "progress",
              message: `Skipped browser crawl for public-content-only target: ${target.url}`,
              metadata: { query, crawlIntent: result.crawlIntent },
            });
            continue;
          }
          await this.queueService.enqueue("crawl", "CRAWL_JOB", {
            investigationId: input.investigationId,
            targetId: target.id,
            url: target.url,
            depth: 1,
            crawlIntent: result.crawlIntent || "unknown",
          });
        }
      }
    }

    return { created };
  }
}
