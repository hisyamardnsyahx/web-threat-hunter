import { Injectable, Logger } from "@nestjs/common";
import { InMemoryRepository } from "../../repositories/in-memory.repository";

export type ExaSearchInput = {
  query: string;
  numResults: number;
  searchType: "auto" | "fast" | "deep";
  includeDomains?: string[];
  excludeDomains?: string[];
};

export type ExaSearchResult = {
  title: string;
  url: string;
  publishedDate?: string;
  author?: string;
  text?: string;
  highlights?: string[];
  summary?: string;
  score?: number;
  crawlIntent?: string;
};

@Injectable()
export class ExaClient {
  private readonly logger = new Logger(ExaClient.name);
  private readonly baseUrl = process.env.EXA_BASE_URL || "https://api.exa.ai";

  constructor(private readonly repository: InMemoryRepository) {}

  async search(input: ExaSearchInput): Promise<ExaSearchResult[]> {
    const apiKey = this.repository.getSettings().exaApiKey || process.env.EXA_API_KEY;

    if (!apiKey) {
      this.logger.warn("EXA_API_KEY is not configured; returning empty discovery result.");
      return [];
    }

    const response = await fetch(`${this.baseUrl}/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        query: input.query,
        type: input.searchType === "deep" ? "neural" : "keyword",
        useAutoprompt: false,
        numResults: input.numResults,
        includeDomains: input.includeDomains,
        excludeDomains: input.excludeDomains,
        contents: {
          highlights: true,
          summary: true,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Exa search failed: ${response.status} ${errorText}`);
    }

    const payload = (await response.json()) as { results?: ExaSearchResult[] };
    return payload.results || [];
  }
}
