import { Injectable, MessageEvent } from "@nestjs/common";
import { Observable, merge, of } from "rxjs";
import {
  AgentChannel,
  AgentEvent,
  AgentEventType,
  AgentRuntime,
  AgentRuntimeHealth,
  AgentRuntimeStatus,
  CANONICAL_RUNTIME_AGENTS,
} from "../../common/domain";
import { InMemoryRepository } from "../../repositories/in-memory.repository";
import { AgentEventBusService } from "./agent-event-bus.service";

const terminalEventTypes = new Set<AgentEventType>(["completed", "discovered", "classified", "extracted"]);
const failedEventTypes = new Set<AgentEventType>(["failed", "rejected"]);

@Injectable()
export class AgentEventsService {
  constructor(
    private readonly repository: InMemoryRepository,
    private readonly bus: AgentEventBusService,
  ) {}

  list(investigationId: string): AgentEvent[] {
    return this.repository.listEvents(investigationId);
  }

  record(input: {
    investigationId: string;
    targetId?: string;
    crawledPageId?: string;
    agentId?: string;
    agentName?: string;
    channel: AgentChannel;
    eventType: AgentEventType;
    message: string;
    metadata?: Record<string, unknown>;
  }): AgentEvent {
    const event = this.repository.appendEvent({
      investigationId: input.investigationId,
      targetId: input.targetId,
      crawledPageId: input.crawledPageId,
      agentId: input.agentId || "system-agent",
      agentName: input.agentName || "System Agent",
      channel: input.channel,
      eventType: input.eventType,
      message: input.message,
      metadata: input.metadata || {},
    });
    this.bus.publish(event);
    return event;
  }

  stream(investigationId: string): Observable<MessageEvent> {
    const history = this.list(investigationId).map((event) => ({ data: event }));
    return merge(of(...history), this.bus.stream(investigationId));
  }

  agents(investigationId: string): AgentRuntime[] {
    const latestGlobalEventsByAgent = latestEventsByAgent(
      this.list("agent-runtime").filter(isRuntimeEvent),
    );
    const investigationEvents = this.list(investigationId).filter(isRuntimeEvent);
    const investigationEventsByAgent = new Map<string, AgentEvent[]>();

    for (const event of investigationEvents) {
      const agentEvents = investigationEventsByAgent.get(event.agentId);
      if (agentEvents) {
        agentEvents.push(event);
      } else {
        investigationEventsByAgent.set(event.agentId, [event]);
      }
    }

    const agentIds = new Set([
      ...investigationEventsByAgent.keys(),
      ...latestGlobalEventsByAgent.keys(),
    ]);

    return [...agentIds]
      .map((agentId) => {
        const agentEvents = investigationEventsByAgent.get(agentId) || [];
        const globalLatest = latestGlobalEventsByAgent.get(agentId);
        return buildRuntime(agentId, agentEvents, globalLatest);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}

function eventStatus(eventType: AgentEventType): AgentRuntimeStatus {
  if (eventType === "heartbeat") {
    return "standby";
  }
  if (failedEventTypes.has(eventType)) {
    return "failed";
  }
  if (terminalEventTypes.has(eventType)) {
    return "completed";
  }
  return "running";
}

function latestEventsByAgent(events: AgentEvent[]): Map<string, AgentEvent> {
  const latestByAgent = new Map<string, AgentEvent>();
  for (const event of events) {
    const current = latestByAgent.get(event.agentId);
    if (!current || effectiveObservedTime(event) > effectiveObservedTime(current)) {
      latestByAgent.set(event.agentId, event);
    }
  }
  return latestByAgent;
}

function buildRuntime(
  agentId: string,
  investigationEvents: AgentEvent[],
  globalLatest: AgentEvent | undefined,
): AgentRuntime {
  const statusSourceEvents = statusEvents(investigationEvents);
  const statusEvent = statusSourceEvents.at(-1) || globalLatest;
  const healthEvent = latestEventByEffectiveObservedTime(
    globalLatest ? [...investigationEvents, globalLatest] : investigationEvents,
  ) || statusEvent;
  const metadataEvent = globalLatest || statusEvent;
  const metricEvents = statusSourceEvents.length > 0
    ? statusSourceEvents
    : globalLatest
      ? [globalLatest]
      : [];
  const canonical = CANONICAL_RUNTIME_AGENTS.find((agent) => agent.id === agentId);
  const health = healthEvent ? eventHealth(healthEvent) : "offline";
  const jobsStarted = metricEvents.filter((event) => event.eventType === "started").length;
  const jobsCompleted = metricEvents.filter((event) => terminalEventTypes.has(event.eventType)).length;
  const jobsFailed = metricEvents.filter((event) => failedEventTypes.has(event.eventType)).length;
  const latency = averageLatency(metricEvents);
  const lastSeenEvent = healthEvent || statusEvent;

  return {
    id: agentId,
    name: statusEvent?.agentName || metadataEvent?.agentName || canonical?.name || agentId,
    status: statusEvent ? statusWithHealth(eventStatus(statusEvent.eventType), health) : "offline",
    health,
    role: readMetadataString(statusEvent, "role") || readMetadataString(metadataEvent, "role") || canonical?.role || "Runtime worker",
    channels: readMetadataChannels(statusEvent) || readMetadataChannels(metadataEvent) || canonical?.channels || [...new Set(metricEvents.map((event) => event.channel))],
    throughput: `${jobsCompleted} completed / ${jobsFailed} failed`,
    throughputPerMinute: throughputPerMinute(metricEvents, jobsCompleted),
    latency: latency.averageMs === undefined ? "n/a" : formatDuration(latency.averageMs),
    latencyMs: latency.averageMs,
    latencySamples: latency.samples,
    jobsStarted,
    jobsCompleted,
    jobsFailed,
    lastEvent: statusEvent?.message || "No runtime events recorded",
    lastSeenAt: lastSeenEvent ? effectiveObservedAt(lastSeenEvent) : "",
    workerInstanceId: readMetadataString(healthEvent, "workerInstanceId") || readMetadataString(statusEvent, "workerInstanceId"),
  };
}

function statusEvents(events: AgentEvent[]): AgentEvent[] {
  const nonHeartbeatEvents = events.filter((event) => event.eventType !== "heartbeat");
  return nonHeartbeatEvents.length > 0 ? nonHeartbeatEvents : events;
}

function latestEventByEffectiveObservedTime(
  events: AgentEvent[],
): AgentEvent | undefined {
  return events.reduce<AgentEvent | undefined>((latest, event) => {
    if (!latest || effectiveObservedTime(event) > effectiveObservedTime(latest)) {
      return event;
    }
    return latest;
  }, undefined);
}

function statusWithHealth(
  status: AgentRuntimeStatus,
  health: AgentRuntimeHealth,
): AgentRuntimeStatus {
  if (health === "offline") {
    return "offline";
  }
  return status;
}

function eventHealth(event: AgentEvent): AgentRuntimeHealth {
  const ageMs = Date.now() - effectiveObservedTime(event);
  if (!Number.isFinite(ageMs) || ageMs < 0) {
    return "online";
  }
  if (ageMs > 120_000) {
    return "offline";
  }
  if (ageMs > 45_000) {
    return "stale";
  }
  return "online";
}

function effectiveObservedAt(event: AgentEvent): string {
  const observedAt = readMetadataString(event, "observedAt");
  if (!observedAt) {
    return event.createdAt;
  }
  const observedTime = new Date(observedAt).getTime();
  if (!Number.isFinite(observedTime) || observedTime > Date.now()) {
    return event.createdAt;
  }
  return observedAt;
}

function effectiveObservedTime(event: AgentEvent): number {
  return new Date(effectiveObservedAt(event)).getTime();
}

function throughputPerMinute(events: AgentEvent[], jobsCompleted: number): number {
  if (events.length === 0) {
    return 0;
  }
  const first = new Date(events[0].createdAt).getTime();
  const last = new Date(events.at(-1)?.createdAt || events[0].createdAt).getTime();
  const elapsedMinutes = Math.max(1, (last - first) / 60000);
  return Math.round((jobsCompleted / elapsedMinutes) * 100) / 100;
}

function averageLatency(events: AgentEvent[]): { averageMs?: number; samples: number } {
  const durations = events.map(readDurationMs).filter((duration): duration is number => duration !== undefined);
  if (durations.length === 0) {
    return { samples: 0 };
  }

  const averageMs = Math.round(durations.reduce((total, duration) => total + duration, 0) / durations.length);
  return { averageMs, samples: durations.length };
}

function isRuntimeEvent(event: AgentEvent): boolean {
  return CANONICAL_RUNTIME_AGENTS.some((agent) => agent.id === event.agentId);
}

function readMetadataString(event: AgentEvent | undefined, key: string): string | undefined {
  const value = event?.metadata[key];
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readMetadataChannels(event: AgentEvent | undefined): AgentChannel[] | undefined {
  const value = event?.metadata.channels;
  if (!Array.isArray(value)) {
    return undefined;
  }
  const channels = value.filter((item): item is AgentChannel => typeof item === "string" && isAgentChannel(item));
  return channels.length > 0 ? channels : undefined;
}

function isAgentChannel(value: string): value is AgentChannel {
  return ["search", "browser", "scrape", "classify", "extract", "report", "system"].includes(value);
}

function readDurationMs(event: AgentEvent): number | undefined {
  for (const key of ["durationMs", "latencyMs", "elapsedMs"]) {
    const value = event.metadata[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      return value;
    }
  }
  return undefined;
}

function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${durationMs}ms`;
  }
  return `${Math.round(durationMs / 1000)}s`;
}
