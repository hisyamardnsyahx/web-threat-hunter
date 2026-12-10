import Link from "next/link";
import { ExternalLink, RotateCcw } from "lucide-react";
import { StatusBadge } from "@/components/badges/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { AgentEvent, DashboardData, Investigation, Target } from "@/lib/types";

type JobRow = {
  id: string;
  investigationId: string;
  label: string;
  stage: string;
  status: string;
  attempts: number;
  lastEvent?: AgentEvent;
  href: string;
};

const failedTypes = new Set(["failed", "rejected"]);
const activeTargetStatuses = new Set(["discovered", "crawling", "crawled", "classified", "extracted"]);

export function JobMonitor({ data }: { data: DashboardData }) {
  const jobs = buildJobs(data).slice(0, 14);
  const failingJobs = jobs.filter((job) => job.status === "failed").length;
  const activeJobs = jobs.filter((job) => job.status === "running" || job.status === "queued").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Queue / Job Monitor</CardTitle>
        <CardDescription>Latest discovery, crawl, classification, extraction, and report work derived from runtime events.</CardDescription>
        <CardAction>
          <Badge variant={failingJobs > 0 ? "destructive" : activeJobs > 0 ? "secondary" : "outline"}>
            {failingJobs > 0 ? `${failingJobs} failing` : `${activeJobs} active`}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Job</TableHead>
              <TableHead>Stage</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Last event</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.map((job) => (
              <TableRow key={job.id}>
                <TableCell className="max-w-64">
                  <p className="truncate font-medium">{job.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{job.id}</p>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{job.stage}</Badge>
                </TableCell>
                <TableCell>
                  <StatusBadge status={job.status} />
                </TableCell>
                <TableCell>{job.attempts}</TableCell>
                <TableCell className="max-w-80">
                  {job.lastEvent ? (
                    <div className="min-w-0">
                      <p className="truncate text-sm">{job.lastEvent.message}</p>
                      {job.status === "failed" ? (
                        <p className="line-clamp-2 text-xs text-destructive">{failureReason(job.lastEvent)}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">{formatDateTime(job.lastEvent.createdAt)}</p>
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground">No event recorded</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    {job.status === "failed" ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/dashboard/investigations/${job.investigationId}`}>
                          <RotateCcw data-icon="inline-start" />
                          Retry
                        </Link>
                      </Button>
                    ) : null}
                    <Button asChild size="sm" variant="ghost">
                      <Link href={job.href}>
                        <ExternalLink data-icon="inline-start" />
                        Open
                      </Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {jobs.length === 0 ? (
              <TableRow>
                <TableCell className="h-24 text-center text-muted-foreground" colSpan={6}>
                  No queued work yet.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function buildJobs(data: DashboardData): JobRow[] {
  const investigationJobs = data.investigations
    .filter((investigation) => investigation.keywords.length > 0)
    .map((investigation) => buildInvestigationJob(investigation, data.events));
  const targetJobs = data.targets
    .filter((target) => activeTargetStatuses.has(target.status) || target.status === "failed")
    .map((target) => buildTargetJob(target, data.events));
  return [...investigationJobs, ...targetJobs].sort((a, b) => {
    const aTime = a.lastEvent ? new Date(a.lastEvent.createdAt).getTime() : 0;
    const bTime = b.lastEvent ? new Date(b.lastEvent.createdAt).getTime() : 0;
    return bTime - aTime;
  });
}

function buildInvestigationJob(investigation: Investigation, events: AgentEvent[]): JobRow {
  const relatedEvents = events.filter((event) => event.investigationId === investigation.id);
  return {
    id: investigation.id,
    investigationId: investigation.id,
    label: investigation.title,
    stage: "discovery",
    status: investigation.status,
    attempts: countAttempts(relatedEvents),
    lastEvent: relatedEvents.at(-1),
    href: `/dashboard/investigations/${investigation.id}`,
  };
}

function buildTargetJob(target: Target, events: AgentEvent[]): JobRow {
  const relatedEvents = events.filter((event) => event.targetId === target.id);
  return {
    id: target.id,
    investigationId: target.investigationId,
    label: target.domain,
    stage: targetStage(target),
    status: failedTypes.has(target.status) ? "failed" : target.status === "discovered" ? "queued" : "running",
    attempts: countAttempts(relatedEvents),
    lastEvent: relatedEvents.at(-1),
    href: `/dashboard/targets/${target.id}`,
  };
}

function failureReason(event: AgentEvent) {
  const metadata = event.metadata || {};
  const candidates = [
    metadata.error,
    metadata.browser_use_error,
    metadata.fallback_error,
    metadata.status,
    metadata.url,
  ];
  return candidates.filter((item): item is string => typeof item === "string" && item.trim().length > 0).join(" · ") || event.message;
}

function countAttempts(events: AgentEvent[]) {
  const started = events.filter((event) => event.eventType === "started").length;
  return Math.max(1, started);
}

function targetStage(target: Target) {
  if (target.status === "discovered" || target.status === "crawling" || target.status === "crawled") {
    return "crawl";
  }
  if (target.status === "classified") {
    return "classify";
  }
  if (target.status === "extracted") {
    return "extract";
  }
  return "review";
}
