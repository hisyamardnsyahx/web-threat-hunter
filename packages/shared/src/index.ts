import { z } from "zod";

export const investigationStatuses = ["draft", "queued", "running", "completed", "failed", "stopped"] as const;
export const targetStatuses = [
  "discovered",
  "crawling",
  "crawled",
  "classified",
  "extracted",
  "rejected",
  "confirmed",
  "false_positive",
  "failed",
] as const;
export const agentChannels = ["search", "browser", "scrape", "classify", "extract", "report", "system"] as const;
export const agentEventTypes = [
  "started",
  "progress",
  "navigation",
  "browser_action",
  "discovered",
  "rejected",
  "extracted",
  "classified",
  "screenshot_captured",
  "completed",
  "failed",
] as const;
export const evidenceTypes = ["phone_number", "bank_account", "ewallet", "qris", "payment_keyword", "unknown"] as const;
export const confidenceLevels = ["low", "medium", "high", "critical"] as const;
export const searchModes = ["fast", "auto", "deep"] as const;

export type InvestigationStatus = (typeof investigationStatuses)[number];
export type TargetStatus = (typeof targetStatuses)[number];
export type AgentChannel = (typeof agentChannels)[number];
export type AgentEventType = (typeof agentEventTypes)[number];
export type EvidenceType = (typeof evidenceTypes)[number];
export type ConfidenceLevel = (typeof confidenceLevels)[number];
export type SearchMode = (typeof searchModes)[number];

export type RuntimeSettings = {
  exaConfigured: boolean;
  browserUseApiKeyConfigured?: boolean;
  llmApiKeyConfigured?: boolean;
  browserUseMode: "local" | "cloud";
  llmModel: string;
  crawlTimeoutSeconds: number;
  maxPagesPerDomain: number;
  storageBucket: string;
  rateLimitPerMinute: number;
  blocklist: string[];
  allowlist: string[];
  autonomousModeEnabled: boolean;
  autonomousIntervalMinutes: number;
  autonomousMaxKeywordsPerRun: number;
  autonomousMaxInvestigationsPerDay: number;
  autonomousSeedKeywords: string[];
};

export type AutonomousStatus = {
  enabled: boolean;
  running: boolean;
  intervalMinutes: number;
  maxKeywordsPerRun: number;
  maxInvestigationsPerDay: number;
  runsToday: number;
  lastRunAt?: string;
  nextRunAt?: string;
  lastInvestigationId?: string;
  lastKeywords: string[];
  lastError?: string;
};

export const createInvestigationSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().max(2000).optional().default(""),
  keywords: z.array(z.string().min(2).max(120)).min(1),
  seedUrls: z.array(z.string().url()).default([]),
  searchMode: z.enum(searchModes).default("auto"),
  maxResults: z.number().int().min(1).max(100).default(20),
  crawlDepth: z.number().int().min(1).max(5).default(1),
  maxPagesPerDomain: z.number().int().min(1).max(20).default(5),
});

export const crawlJobSchema = z.object({
  investigationId: z.string().min(1),
  targetId: z.string().min(1),
  url: z.string().url(),
  depth: z.number().int().min(0).max(5).default(1),
});

export type CreateInvestigationInput = z.infer<typeof createInvestigationSchema>;
export type CrawlJob = z.infer<typeof crawlJobSchema>;

export type AgentEvent = {
  id: string;
  investigationId: string;
  targetId?: string | null;
  crawledPageId?: string | null;
  agentId: string;
  agentName: string;
  channel: AgentChannel;
  eventType: AgentEventType;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type Investigation = {
  id: string;
  title: string;
  description: string;
  status: InvestigationStatus;
  keywords: string[];
  seedUrls: string[];
  searchMode: SearchMode;
  maxResults: number;
  crawlDepth: number;
  maxPagesPerDomain: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type Target = {
  id: string;
  investigationId: string;
  source: "exa" | "seed" | "manual";
  sourceQuery?: string;
  url: string;
  normalizedUrl: string;
  domain: string;
  title?: string;
  snippet?: string;
  exaScore?: number;
  status: TargetStatus;
  riskScore: number;
  createdAt: string;
  updatedAt: string;
};

export type PaymentEvidence = {
  id: string;
  targetId: string;
  crawledPageId: string;
  screenshotId?: string;
  evidenceType: EvidenceType;
  value: string;
  normalizedValue: string;
  bankName?: string;
  accountHolder?: string;
  surroundingText: string;
  confidence: ConfidenceLevel;
  status: "visible" | "hidden" | "confirmed" | "false_positive";
  sourceDomain: string;
  sourceAgent: string;
  discoveredAt: string;
  createdAt: string;
};
