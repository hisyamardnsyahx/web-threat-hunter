import {
  AgentRuntime,
  AuthUser,
  AutonomousStatus,
  DashboardData,
  Investigation,
  PaymentEvidence,
  RuntimeSettings,
  Screenshot,
  Target,
  TargetReview,
} from "./types";

const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const EMPTY_STATS = {
  investigations: 0,
  totalTargets: 0,
  discovered: 0,
  suspected: 0,
  rejected: 0,
  evidence: 0,
  screenshots: 0,
};

let accessToken: string | undefined;

async function getAccessToken(): Promise<string | undefined> {
  if (accessToken) {
    return accessToken;
  }

  try {
    const credentials = getWebAuthCredentials();
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
      cache: "no-store",
    });
    if (!response.ok) {
      return undefined;
    }
    const payload = (await response.json()) as { accessToken?: string };
    accessToken = payload.accessToken;
    return accessToken;
  } catch {
    return undefined;
  }
}

function getWebAuthCredentials(): { email: string; password: string } {
  const email = process.env.WEB_AUTH_EMAIL;
  const password = process.env.WEB_AUTH_PASSWORD;
  if (!email || !password) {
    throw new Error("WEB_AUTH_EMAIL and WEB_AUTH_PASSWORD must be configured for dashboard backend access.");
  }
  return { email, password };
}

async function apiGet<T>(path: string): Promise<T | undefined> {
  try {
    const token = await getAccessToken();
    const response = await fetch(`${API_URL}/api${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
    });
    if (!response.ok) {
      return undefined;
    }
    return (await response.json()) as T;
  } catch {
    return undefined;
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  const investigations = (await apiGet<Investigation[]>("/investigations")) || [];
  const activeInvestigation =
    investigations.find((investigation) => investigation.status === "running") ||
    investigations.find((investigation) => investigation.status === "queued") ||
    investigations.find((investigation) => investigation.status === "completed") ||
    investigations[0];
  if (!activeInvestigation) {
    return {
      investigations,
      targets: [],
      events: [],
      evidence: [],
      screenshots: [],
      classification: undefined,
      stats: EMPTY_STATS,
    };
  }

  const detailResults = await Promise.all(
    investigations.map(async (investigation) => {
      const [targets, events, stats] = await Promise.all([
        apiGet<Target[]>(`/investigations/${investigation.id}/targets`),
        apiGet<DashboardData["events"]>(`/investigations/${investigation.id}/agent-events`),
        apiGet<Record<string, number>>(`/investigations/${investigation.id}/stats`),
      ]);
      return {
        targets: targets || [],
        events: events || [],
        stats: stats || {},
      };
    }),
  );

  const targets = detailResults.flatMap((result) => result.targets);
  const events = detailResults
    .flatMap((result) => result.events)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const stats = detailResults.reduce<Record<string, number>>(
    (current, result) => {
      for (const [key, value] of Object.entries(result.stats)) {
        if (key === "investigations") {
          continue;
        }
        current[key] = (current[key] || 0) + (Number.isFinite(value) ? value : 0);
      }
      return current;
    },
    { ...EMPTY_STATS, investigations: investigations.length },
  );
  stats.investigations = investigations.length;
  stats.totalTargets = stats.totalTargets || targets.length;
  stats.discovered = stats.discovered || targets.filter((target) => target.status === "discovered").length;
  stats.suspected = stats.suspected || targets.filter((target) => target.status === "confirmed" || target.riskScore >= 70).length;
  stats.confirmed = stats.confirmed || targets.filter((target) => target.status === "confirmed").length;
  stats.rejected =
    stats.rejected || targets.filter((target) => target.status === "rejected" || target.status === "false_positive").length;

  const activeTarget = activeInvestigation
    ? targets.find((target) => target.investigationId === activeInvestigation.id) || targets[0]
    : targets[0];
  if (!activeTarget) {
    return {
      investigations,
      activeInvestigation,
      targets,
      events,
      evidence: [],
      screenshots: [],
      classification: undefined,
      stats,
    };
  }

  const [evidence, screenshots, classification] = await Promise.all([
    apiGet<PaymentEvidence[]>(`/targets/${activeTarget.id}/evidence`),
    apiGet<Screenshot[]>(`/targets/${activeTarget.id}/screenshots`),
    apiGet<DashboardData["classification"]>(`/targets/${activeTarget.id}/classification`),
  ]);

  return {
    investigations,
    activeInvestigation,
    targets,
    events,
    evidence: evidence || [],
    screenshots: screenshots || [],
    classification,
    stats: { ...stats, evidence: stats.evidence || (evidence || []).length, screenshots: stats.screenshots || (screenshots || []).length },
  };
}

export async function getInvestigation(id: string): Promise<
  | (Investigation & {
      targets: Target[];
      stats: Record<string, number>;
    })
  | undefined
> {
  return apiGet(`/investigations/${id}`);
}

export async function getTarget(id: string): Promise<
  | TargetReview
  | undefined
> {
  return apiGet(`/targets/${id}`);
}

export async function getEvidenceReviewData(): Promise<TargetReview[]> {
  const data = await getDashboardData();

  return Promise.all(
    data.targets.map(async (target) => {
      const detail = await getTarget(target.id);
      return {
        ...target,
        crawledPages: detail?.crawledPages || [],
        screenshots: detail?.screenshots || [],
        classification: detail?.classification,
        evidence: detail?.evidence || [],
      };
    }),
  );
}

export async function getAutonomousStatus(): Promise<AutonomousStatus> {
  try {
    const response = await fetch(`${process.env.APP_URL || "http://localhost:3000"}/api/autonomous/status`, {
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Status failed with ${response.status}`);
    }
    return (await response.json()) as AutonomousStatus;
  } catch {
    return {
      enabled: false,
      running: false,
      intervalMinutes: 60,
      maxKeywordsPerRun: 8,
      maxInvestigationsPerDay: 24,
      runsToday: 0,
      lastKeywords: [],
      lastError: "Autonomous API unavailable",
    };
  }
}

export async function getRuntimeSettings(): Promise<RuntimeSettings | undefined> {
  try {
    const response = await fetch(`${process.env.APP_URL || "http://localhost:3000"}/api/settings`, {
      cache: "no-store",
    });
    if (!response.ok) {
      return undefined;
    }
    return (await response.json()) as RuntimeSettings;
  } catch {
    return undefined;
  }
}

export async function getInvestigationAgents(investigationId?: string): Promise<AgentRuntime[]> {
  if (!investigationId) {
    return [];
  }
  return (await apiGet<AgentRuntime[]>(`/investigations/${investigationId}/agents`)) || [];
}

export async function getCurrentUser(): Promise<AuthUser | undefined> {
  return apiGet<AuthUser>("/auth/me");
}
