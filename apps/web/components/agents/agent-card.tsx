import { Bot, BrainCircuit, Clock3, FileText, Radio, ScanSearch, WalletCards, Waypoints } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/badges/status-badge";
import { AgentRuntime } from "@/lib/types";
import { formatDateTime } from "@/lib/format";

export function AgentCard({ agent }: { agent: AgentRuntime }) {
  const Icon = getAgentIcon(agent.id);

  return (
    <Card className="overflow-hidden border-foreground/10">
      <CardHeader>
        <CardTitle className="flex min-w-0 items-center gap-2 text-base">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted/40 text-foreground">
            <Icon className="size-4" />
          </span>
          <span className="truncate">{agent.name}</span>
        </CardTitle>
        <CardDescription className="line-clamp-2 min-h-10">{agent.lastEvent}</CardDescription>
        <CardAction>
          <div className="flex flex-col items-end gap-1">
            <StatusBadge status={agent.status} />
            <Badge variant={agent.health === "offline" ? "destructive" : agent.health === "stale" ? "outline" : "secondary"}>
              {agent.health}
            </Badge>
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Role</dt>
            <dd className="line-clamp-2 font-medium leading-snug">{agent.role}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Agent ID</dt>
            <dd className="mono font-medium">{agent.id}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Throughput</dt>
            <dd className="font-medium">{agent.throughput}</dd>
            <dd className="text-xs text-muted-foreground">{agent.throughputPerMinute}/min real events</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Latency</dt>
            <dd className="font-medium">{agent.latency}</dd>
            <dd className="text-xs text-muted-foreground">
              {agent.latencySamples > 0 ? `${agent.latencySamples} sample(s)` : "no duration samples"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Jobs</dt>
            <dd className="font-medium">
              {agent.jobsStarted} started / {agent.jobsCompleted} done
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Failures</dt>
            <dd className="font-medium">{agent.jobsFailed}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {agent.channels.map((channel) => (
            <Badge variant="outline" key={channel}>
              {channel}
            </Badge>
          ))}
        </div>
      </CardContent>
      <CardFooter className="gap-2 border-t bg-muted/20 text-sm text-muted-foreground">
        {agent.lastSeenAt ? (
          <>
            <Clock3 data-icon="inline-start" />
            Last seen {formatLastSeen(agent.lastSeenAt)}
            {agent.workerInstanceId ? ` by ${agent.workerInstanceId}` : ""}
          </>
        ) : (
          <>
            <Radio data-icon="inline-start" />
            No runtime heartbeat or job event recorded
          </>
        )}
      </CardFooter>
    </Card>
  );
}

function formatLastSeen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${formatDateTime(value)} WIB`;
}

function getAgentIcon(id: string) {
  if (id.includes("discovery")) {
    return ScanSearch;
  }
  if (id.includes("browser")) {
    return Waypoints;
  }
  if (id.includes("classifier")) {
    return BrainCircuit;
  }
  if (id.includes("extractor")) {
    return WalletCards;
  }
  if (id.includes("reporter")) {
    return FileText;
  }
  return Bot;
}
