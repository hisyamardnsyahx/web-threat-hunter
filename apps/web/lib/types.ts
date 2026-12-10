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

export type Investigation = {
  id: string;
  title: string;
  description: string;
  status: InvestigationStatus;
  searchMode: "fast" | "auto" | "deep";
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
  source: string;
  sourceQuery?: string;
  url: string;
  normalizedUrl: string;
  domain: string;
  title?: string;
  snippet?: string;
  status: TargetStatus;
  riskScore: number;
  createdAt: string;
  updatedAt: string;
};

export type AgentEvent = {
  id: string;
  investigationId: string;
  targetId?: string;
  crawledPageId?: string;
  agentId: string;
  agentName: string;
  channel: "search" | "browser" | "scrape" | "classify" | "extract" | "report" | "system";
  eventType: string;
  message: string;
  metadata: Record<string, unknown>;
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
  confidence: "low" | "medium" | "high" | "critical";
  status: "visible" | "hidden" | "confirmed" | "false_positive";
  sourceDomain: string;
  sourceAgent: string;
  discoveredAt: string;
  createdAt: string;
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
  label: string;
  category: string;
  confidence: number;
  riskLevel: "low" | "medium" | "high" | "critical";
  reasoning: string;
  matchedKeywords: string[];
  evidenceIndicators: string[];
  falsePositiveRisk: string;
  createdAt: string;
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

export type RuntimeSettings = {
  exaConfigured: boolean;
  browserUseApiKeyConfigured?: boolean;
  llmApiKeyConfigured?: boolean;
  browserUseMode: "local" | "cloud" | "auto";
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

export type AgentRuntime = {
  id: string;
  name: string;
  status: "standby" | "running" | "completed" | "failed" | "offline";
  health: "online" | "stale" | "offline";
  role: string;
  channels: string[];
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

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "investigator" | "analyst" | "supervisor" | "admin";
};

export type DashboardData = {
  investigations: Investigation[];
  activeInvestigation?: Investigation;
  targets: Target[];
  events: AgentEvent[];
  evidence: PaymentEvidence[];
  screenshots: Screenshot[];
  classification?: Classification;
  stats: Record<string, number>;
};

export type TargetReview = Target & {
  crawledPages: Array<{ visibleText?: string; visible_text?: string }>;
  screenshots: Screenshot[];
  classification?: Classification;
  evidence: PaymentEvidence[];
};
