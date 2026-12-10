export type InvestigationStatus = "draft" | "queued" | "running" | "completed" | "failed" | "stopped";
export type TargetStatus =
  | "discovered"
  | "crawling"
  | "crawled"
  | "classified"
  | "extracted"
  | "rejected"
  | "confirmed"
  | "false_positive"
  | "failed";
export type AgentChannel = "search" | "browser" | "scrape" | "classify" | "extract" | "report" | "system";
export type AgentEventType =
  | "started"
  | "heartbeat"
  | "progress"
  | "navigation"
  | "browser_action"
  | "discovered"
  | "rejected"
  | "extracted"
  | "classified"
  | "screenshot_captured"
  | "completed"
  | "failed";
export type EvidenceStatus = "visible" | "hidden" | "confirmed" | "false_positive";
export type EvidenceConfidence = "low" | "medium" | "high" | "critical";
export type SearchMode = "fast" | "auto" | "deep";

export type Investigation = {
  id: string;
  title: string;
  description: string;
  status: InvestigationStatus;
  searchMode: SearchMode;
  maxResults: number;
  crawlDepth: number;
  maxPagesPerDomain: number;
  keywords: string[];
  seedUrls: string[];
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

export type CrawledPage = {
  id: string;
  targetId: string;
  url: string;
  finalUrl: string;
  statusCode?: number;
  title: string;
  metaDescription: string;
  visibleText: string;
  links: Array<Record<string, unknown>>;
  buttons: string[];
  forms: Array<Record<string, unknown>>;
  paymentIndicators: string[];
  paymentAccounts: Array<Record<string, unknown>>;
  gamblingIndicators: string[];
  screenshotId?: string;
  crawlDepth: number;
  sourceAgent: string;
  crawledAt: string;
};

export type Screenshot = {
  id: string;
  targetId: string;
  crawledPageId: string;
  storageUrl: string;
  fileHash: string;
  width: number;
  height: number;
  capturedAt: string;
};

export type Classification = {
  id: string;
  targetId: string;
  crawledPageId: string;
  label: "non_gambling" | "possible_gambling" | "suspected_gambling" | "confirmed_gambling_indicator";
  category: "slot" | "casino" | "sportsbook" | "togel" | "poker" | "unknown" | "non_gambling";
  confidence: number;
  riskLevel: "low" | "medium" | "high" | "critical";
  reasoning: string;
  matchedKeywords: string[];
  evidenceIndicators: string[];
  falsePositiveRisk: string;
  createdAt: string;
};

export type PaymentEvidence = {
  id: string;
  targetId: string;
  crawledPageId: string;
  screenshotId: string;
  evidenceType: "phone_number" | "bank_account" | "ewallet" | "qris" | "payment_keyword" | "unknown";
  value: string;
  normalizedValue: string;
  bankName?: string;
  accountHolder?: string;
  surroundingText: string;
  confidence: EvidenceConfidence;
  status: EvidenceStatus;
  sourceDomain: string;
  sourceAgent: string;
  discoveredAt: string;
  createdAt: string;
};

export type AgentEvent = {
  id: string;
  investigationId: string;
  targetId?: string;
  crawledPageId?: string;
  agentId: string;
  agentName: string;
  channel: AgentChannel;
  eventType: AgentEventType;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type AgentRuntimeStatus =
  | "standby"
  | "running"
  | "completed"
  | "failed"
  | "offline";
export type AgentRuntimeHealth = "online" | "stale" | "offline";

export type AgentRuntime = {
  id: string;
  name: string;
  status: AgentRuntimeStatus;
  health: AgentRuntimeHealth;
  role: string;
  channels: AgentChannel[];
  throughput: string;
  throughputPerMinute: number;
  latency: string;
  latencyMs?: number;
  latencySamples: number;
  jobsStarted: number;
  jobsCompleted: number;
  jobsFailed: number;
  lastEvent: string;
  lastSeenAt: string;
  workerInstanceId?: string;
};

export const CANONICAL_RUNTIME_AGENTS = [
  {
    id: "discovery-agent",
    name: "Discovery Agent",
    role: "Exa query expansion and URL discovery",
    channels: ["search"] as AgentChannel[],
  },
  {
    id: "browser-agent",
    name: "Browser Agent",
    role: "Guarded Browser Use crawl and screenshot capture",
    channels: ["browser", "scrape"] as AgentChannel[],
  },
  {
    id: "classifier-agent",
    name: "Classifier Agent",
    role: "Risk classification and false-positive review",
    channels: ["classify"] as AgentChannel[],
  },
  {
    id: "extractor-agent",
    name: "Extractor Agent",
    role: "Payment and contact evidence extraction",
    channels: ["extract"] as AgentChannel[],
  },
  {
    id: "reporter-agent",
    name: "Reporter Agent",
    role: "Intel report assembly",
    channels: ["report"] as AgentChannel[],
  },
] as const;

export type Report = {
  id: string;
  investigationId: string;
  format: "json" | "pdf";
  storageUrl: string;
  fileHash: string;
  generatedAt: string;
};

export type AuditLog = {
  id: string;
  actorId?: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type Settings = {
  exaConfigured: boolean;
  exaApiKey?: string;
  browserUseApiKey?: string;
  browserUseApiKeyConfigured?: boolean;
  llmApiKey?: string;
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
