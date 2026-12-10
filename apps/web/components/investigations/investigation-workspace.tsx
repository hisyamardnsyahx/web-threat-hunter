"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Play, Plus, RotateCcw, Search, Square } from "lucide-react";
import { StatusBadge } from "@/components/badges/status-badge";
import { NewInvestigationForm } from "@/components/investigations/new-investigation-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatDateTime } from "@/lib/format";
import { AgentEvent, DashboardData, Investigation, Target } from "@/lib/types";

type Props = {
  data: DashboardData;
};

export function InvestigationWorkspace({ data }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [mode, setMode] = useState("all");
  const [selectedId, setSelectedId] = useState(data.activeInvestigation?.id || data.investigations[0]?.id || "");

  const filtered = useMemo(
    () =>
      data.investigations.filter((item) => {
        const haystack = `${item.title} ${item.description} ${item.keywords.join(" ")}`.toLowerCase();
        const matchesQuery = !query || haystack.includes(query.toLowerCase());
        const matchesStatus = status === "all" || item.status === status;
        const matchesMode = mode === "all" || item.searchMode === mode;
        return matchesQuery && matchesStatus && matchesMode;
      }),
    [data.investigations, mode, query, status],
  );

  const selected = data.investigations.find((item) => item.id === selectedId) || filtered[0] || data.investigations[0];
  const selectedTargets = selected ? data.targets.filter((target) => target.investigationId === selected.id) : [];
  const selectedEvents = selected ? data.events.filter((event) => event.investigationId === selected.id) : [];

  return (
    <div className="flex h-full flex-col gap-6 p-2 md:p-6 lg:gap-8 max-w-400 mx-auto w-full">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Investigations</h1>
        <p className="text-muted-foreground">
          Create, filter, run, and review investigation work from one queue.
        </p>
      </div>

      <Card className="border-foreground/10 bg-muted/10">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div className="flex flex-col space-y-1.5">
            <CardTitle className="text-xl">Investigation Queue</CardTitle>
            <CardDescription>Filter and search through {data.investigations.length} total records.</CardDescription>
          </div>
          <CardAction>
            <Sheet>
              <SheetTrigger asChild>
                <Button className="font-semibold shadow-sm">
                  <Plus className="mr-2 h-4 w-4" />
                  New Investigation
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full overflow-y-auto sm:max-w-2xl border-l-border/50">
                <SheetHeader>
                  <SheetTitle>New Investigation</SheetTitle>
                  <SheetDescription>Define search terms, seed URLs, and crawl limits, then queue the run.</SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-4 mt-6">
                  <NewInvestigationForm />
                </div>
              </SheetContent>
            </Sheet>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[minmax(0,1fr)_180px_180px] p-6 pt-0">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search investigations"
              className="pl-9 bg-background"
              placeholder="Search title, notes, or keyword"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger aria-label="Filter investigation status" className="bg-background">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="queued">Queued</SelectItem>
                <SelectItem value="running">Running</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="stopped">Stopped</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger aria-label="Filter investigation mode" className="bg-background">
              <SelectValue placeholder="Mode" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All modes</SelectItem>
                <SelectItem value="fast">Manual fast</SelectItem>
                <SelectItem value="auto">Autonomous</SelectItem>
                <SelectItem value="deep">Deep crawl</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(400px,0.75fr)] items-start">
        <Card className="border-foreground/10 overflow-hidden bg-muted/10">
          <CardHeader className="bg-muted/20 border-b pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Filtered Queue</CardTitle>
              <Badge variant="secondary" className="font-mono rounded-full px-3">{filtered.length} matches</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-background/20 hover:bg-background/20 font-semibold border-b border-border/50">
                  <TableHead className="pl-6 py-4">Title</TableHead>
                  <TableHead className="py-4">Status</TableHead>
                  <TableHead className="py-4">Mode</TableHead>
                  <TableHead className="py-4 text-center">Targets</TableHead>
                  <TableHead className="py-4">Keywords</TableHead>
                  <TableHead className="pr-6 py-4 whitespace-nowrap">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <InvestigationRow
                    investigation={item}
                    key={item.id}
                    selected={selected?.id === item.id}
                    targets={data.targets.filter((target) => target.investigationId === item.id)}
                    onSelect={() => setSelectedId(item.id)}
                  />
                ))}
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell className="h-32 text-center text-muted-foreground" colSpan={6}>
                      <div className="flex flex-col items-center gap-2">
                        <Search className="h-8 w-8 text-muted-foreground/50" />
                        <p>No investigations match the current filters.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <InvestigationDetail investigation={selected} targets={selectedTargets} events={selectedEvents} />
      </div>
    </div>
  );
}

function InvestigationRow({
  investigation,
  onSelect,
  selected,
  targets,
}: {
  investigation: Investigation;
  onSelect: () => void;
  selected: boolean;
  targets: Target[];
}) {
  return (
    <TableRow className={selected ? "bg-muted/50" : undefined} onClick={onSelect}>
      <TableCell>
        <button className="text-left font-medium hover:underline" type="button">
          {investigation.title}
        </button>
      </TableCell>
      <TableCell>
        <StatusBadge status={investigation.status} />
      </TableCell>
      <TableCell>{investigation.searchMode}</TableCell>
      <TableCell>{targets.length}</TableCell>
      <TableCell className="max-w-72 truncate">{investigation.keywords.join(", ") || "-"}</TableCell>
      <TableCell>{formatDate(investigation.createdAt)}</TableCell>
    </TableRow>
  );
}

function InvestigationDetail({
  investigation,
  targets,
  events,
}: {
  investigation?: Investigation;
  targets: Target[];
  events: AgentEvent[];
}) {
  const [busyAction, setBusyAction] = useState<"run" | "stop" | "retry" | null>(null);
  const [controlStatus, setControlStatus] = useState("");

  async function callControl(action: "run" | "stop" | "retry") {
    if (!investigation) {
      setControlStatus("No investigation selected.");
      return;
    }
    setBusyAction(action);
    setControlStatus("");
    try {
      const response = await fetch(`/api/investigations/${investigation.id}/${action}`, { method: "POST" });
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const payload = await response.json();
      const status = typeof payload.status === "string" ? payload.status : "queued";
      setControlStatus(`${actionLabel(action)} request accepted: ${status}.`);
    } catch {
      setControlStatus(`${actionLabel(action)} failed. Backend API unavailable or request was rejected.`);
    } finally {
      setBusyAction(null);
    }
  }

  if (!investigation) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No Investigation Selected</CardTitle>
          <CardDescription>Create an investigation to begin discovery.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const confirmedTargets = targets.filter((target) => target.status === "confirmed").length;
  const rejectedTargets = targets.filter((target) => target.status === "rejected" || target.status === "false_positive").length;
  const highRiskTargets = targets.filter((target) => target.riskScore >= 70).length;
  const latestReportEvent = events.filter((event) => event.channel === "report").at(-1);

  return (
    <Card className="xl:sticky xl:top-4 xl:self-start">
      <CardHeader>
        <CardTitle>{investigation.title}</CardTitle>
        <CardDescription>{investigation.description || "No description provided."}</CardDescription>
        <CardAction>
          <StatusBadge status={investigation.status} />
        </CardAction>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="targets">
          <TabsList className="w-full overflow-x-auto">
            <TabsTrigger value="targets">Targets</TabsTrigger>
            <TabsTrigger value="timeline">Timeline</TabsTrigger>
            <TabsTrigger value="controls">Run Controls</TabsTrigger>
            <TabsTrigger value="report">Report</TabsTrigger>
          </TabsList>
          <TabsContent className="flex flex-col gap-3 pt-3" value="targets">
            {targets.slice(0, 8).map((target) => (
              <div className="flex items-start justify-between gap-3 rounded-md border p-3" key={target.id}>
                <div className="min-w-0">
                  <Link className="block truncate font-medium hover:underline" href={`/dashboard/targets/${target.id}`}>
                    {target.domain}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">{target.sourceQuery || target.source}</p>
                </div>
                <Badge variant={target.riskScore >= 70 ? "destructive" : "outline"}>{target.riskScore}</Badge>
              </div>
            ))}
            {targets.length === 0 ? <p className="text-sm text-muted-foreground">No targets have been discovered yet.</p> : null}
          </TabsContent>
          <TabsContent className="flex flex-col gap-3 pt-3" value="timeline">
            {events.slice(-8).reverse().map((event) => (
              <div className="rounded-md border p-3" key={event.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{event.channel}</Badge>
                  <span className="mono text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm">{event.message}</p>
              </div>
            ))}
            {events.length === 0 ? <p className="text-sm text-muted-foreground">No agent events for this investigation yet.</p> : null}
          </TabsContent>
          <TabsContent className="flex flex-col gap-3 pt-3" value="controls">
            <div className="grid grid-cols-3 gap-2">
              <Button disabled={busyAction !== null} onClick={() => callControl("run")} type="button" variant="outline">
                <Play data-icon="inline-start" />
                Run
              </Button>
              <Button disabled={busyAction !== null} onClick={() => callControl("stop")} type="button" variant="outline">
                <Square data-icon="inline-start" />
                Stop
              </Button>
              <Button disabled={busyAction !== null} onClick={() => callControl("retry")} type="button" variant="outline">
                <RotateCcw data-icon="inline-start" />
                Retry
              </Button>
            </div>
            {controlStatus ? <p className="mono text-xs text-muted-foreground">{controlStatus}</p> : null}
            <div className="rounded-md border p-3 text-sm text-muted-foreground">
              Mode {investigation.searchMode}, max {investigation.maxResults} results, crawl depth {investigation.crawlDepth}, {investigation.maxPagesPerDomain} pages per domain.
            </div>
          </TabsContent>
          <TabsContent className="flex flex-col gap-3 pt-3" value="report">
            <div className="grid grid-cols-2 gap-3">
              <ReportMetric label="Targets" value={targets.length} />
              <ReportMetric label="Confirmed" value={confirmedTargets} />
              <ReportMetric label="Rejected / FP" value={rejectedTargets} />
              <ReportMetric label="High Risk" value={highRiskTargets} />
            </div>
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">Report readiness</p>
              <p className="mt-1 text-muted-foreground">
                {confirmedTargets > 0
                  ? "Ready to export with confirmed target findings."
                  : highRiskTargets > 0
                    ? "Review high-risk targets before final export."
                    : "Waiting for confirmed target evidence."}
              </p>
              {latestReportEvent ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Last report event: {latestReportEvent.message} · {formatDateTime(latestReportEvent.createdAt)}
                </p>
              ) : null}
            </div>
            <Button asChild variant="outline">
              <Link href={`/dashboard/investigations/${investigation.id}`}>
                <FileText data-icon="inline-start" />
                Open Detail Route
              </Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/intel-report">
                <FileText data-icon="inline-start" />
                Open Intel Report
              </Link>
            </Button>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function ReportMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}

function actionLabel(action: "run" | "stop" | "retry") {
  if (action === "run") {
    return "Run";
  }
  if (action === "stop") {
    return "Stop";
  }
  return "Retry";
}
