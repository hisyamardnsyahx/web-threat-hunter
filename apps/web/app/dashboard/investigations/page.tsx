import Link from "next/link";
import { Plus, Search, Filter } from "lucide-react";
import { StatusBadge } from "@/components/badges/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { getDashboardData } from "@/lib/api";
import { AgentEvent, Investigation, Target } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardInvestigationsPage() {
  const data = await getDashboardData();

  return (
    <div className="flex h-full flex-col gap-6 p-2 md:p-6 lg:gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Investigations</h1>
          <p className="text-muted-foreground">Create, run, retry, and export OSINT investigations.</p>
        </div>
        <Button asChild className="shrink-0">
          <Link href="/dashboard/investigations/new">
            <Plus className="mr-2 h-4 w-4" />
            New Investigation
          </Link>
        </Button>
      </div>

      <Card className="flex flex-1 flex-col overflow-hidden border-foreground/10">
        <CardHeader className="pb-3">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="text-lg">Investigation Queue</CardTitle>
              <CardDescription>All active and past investigations.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search investigations..."
                  className="w-full bg-background pl-8 sm:w-50 lg:w-75"
                />
              </div>
              <Button variant="outline" size="icon" title="Filter">
                <Filter className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-auto p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-75 pl-6">Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Risk Summary</TableHead>
                <TableHead className="pr-6 text-right">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.investigations.length > 0 ? (
                data.investigations.map((item) => {
                  const progress = investigationProgress(item, data.targets, data.events);
                  const risk = investigationRiskSummary(item, data.targets);
                  return (
                  <TableRow key={item.id} className="transition-colors hover:bg-muted/30">
                    <TableCell className="pl-6 font-medium">
                      <Link
                        href={`/dashboard/investigations/${item.id}`}
                        className="transition-all hover:text-primary hover:underline"
                      >
                        {item.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={item.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{progress}%</span>
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                          <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Badge variant="outline" className="bg-destructive/10 text-destructive hover:bg-destructive/10">
                          {risk.suspected} suspected
                        </Badge>
                        <Badge variant="outline" className="bg-muted text-muted-foreground hover:bg-muted">
                          {risk.rejected} rejected
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="pr-6 text-right text-muted-foreground">{formatDate(item.createdAt)}</TableCell>
                  </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-3 p-8">
                      <div className="rounded-full bg-muted p-4">
                        <Search className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <p>No investigations have been created yet.</p>
                      <Button variant="outline" asChild className="mt-2">
                        <Link href="/dashboard/investigations/new">Create your first investigation</Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function investigationProgress(
  investigation: Investigation,
  targets: Target[],
  events: AgentEvent[],
): number {
  if (investigation.status === "completed") {
    return 100;
  }
  if (investigation.status === "failed" || investigation.status === "stopped") {
    return 100;
  }
  const relatedTargets = targets.filter((target) => target.investigationId === investigation.id);
  if (relatedTargets.length === 0) {
    return investigation.status === "queued" || investigation.status === "running" ? 10 : 0;
  }
  const stageWeight: Record<string, number> = {
    discovered: 20,
    crawling: 35,
    crawled: 55,
    classified: 75,
    extracted: 90,
    confirmed: 100,
    false_positive: 100,
    rejected: 100,
    failed: 100,
  };
  const targetProgress = relatedTargets.reduce(
    (total, target) => total + (stageWeight[target.status] ?? 0),
    0,
  ) / relatedTargets.length;
  const hasRecentEvents = events.some((event) => event.investigationId === investigation.id);
  const floor = hasRecentEvents || investigation.status === "running" ? 15 : 0;
  return Math.max(floor, Math.min(99, Math.round(targetProgress)));
}

function investigationRiskSummary(investigation: Investigation, targets: Target[]) {
  const relatedTargets = targets.filter((target) => target.investigationId === investigation.id);
  return {
    suspected: relatedTargets.filter((target) => target.status === "confirmed" || target.riskScore >= 70).length,
    rejected: relatedTargets.filter((target) => target.status === "rejected" || target.status === "false_positive").length,
  };
}
