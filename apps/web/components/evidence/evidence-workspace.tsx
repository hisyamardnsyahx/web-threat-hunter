"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, EyeOff, Search, ShieldCheck, XCircle } from "lucide-react";
import { ConfidenceBadge } from "@/components/badges/confidence-badge";
import { StatusBadge } from "@/components/badges/status-badge";
import { ScreenshotViewer } from "@/components/screenshots/screenshot-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { screenshotImageSrc } from "@/lib/screenshots";
import { PaymentEvidence, TargetReview, TargetStatus } from "@/lib/types";

type Props = {
  targets: TargetReview[];
};

export function EvidenceWorkspace({ targets }: Props) {
  const [reviewTargets, setReviewTargets] = useState(targets);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(targets[0]?.id || "");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const filtered = useMemo(
    () =>
      reviewTargets.filter((target) => {
        const haystack =
          `${target.domain} ${target.title || ""} ${target.url} ${target.evidence.map((item) => `${item.value} ${item.surroundingText}`).join(" ")}`.toLowerCase();
        const matchesQuery = !query || haystack.includes(query.toLowerCase());
        const matchesFilter =
          filter === "all" ||
          (filter === "needs-review" &&
            target.status !== "confirmed" &&
            target.status !== "false_positive" &&
            target.status !== "rejected") ||
          (filter === "high-risk" && target.riskScore >= 70) ||
          (filter === "confirmed" && target.status === "confirmed") ||
          (filter === "false-positive" && target.status === "false_positive") ||
          (filter === "failed" && target.status === "failed");
        return matchesQuery && matchesFilter;
      }),
    [filter, query, reviewTargets],
  );

  const selected =
    reviewTargets.find((target) => target.id === selectedId) ||
    filtered[0] ||
    reviewTargets[0];
  const reviewSummary = useMemo(
    () => ({
      needsReview: reviewTargets.filter(
        (target) =>
          target.status !== "confirmed" &&
          target.status !== "false_positive" &&
          target.status !== "rejected",
      ).length,
      confirmed: reviewTargets.filter((target) => target.status === "confirmed")
        .length,
      falsePositive: reviewTargets.filter(
        (target) =>
          target.status === "false_positive" || target.status === "rejected",
      ).length,
      highRisk: reviewTargets.filter((target) => target.riskScore >= 70).length,
    }),
    [reviewTargets],
  );

  async function patchTargetStatus(targetId: string, status: TargetStatus) {
    const actionId = `target:${targetId}:${status}`;
    setBusyAction(actionId);
    setStatusMessage("");
    try {
      const response = await fetch(`/api/targets/${targetId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      const updated = (await response.json()) as TargetReview;
      setReviewTargets((current) =>
        current.map((target) =>
          target.id === targetId ? { ...target, ...updated } : target,
        ),
      );
      setStatusMessage(`Target marked as ${status.replace("_", " ")}.`);
    } catch {
      setStatusMessage("Failed to update target review status.");
    } finally {
      setBusyAction("");
    }
  }

  async function patchEvidenceStatus(
    evidenceId: string,
    status: PaymentEvidence["status"],
  ) {
    const actionId = `evidence:${evidenceId}:${status}`;
    setBusyAction(actionId);
    setStatusMessage("");
    try {
      const response = await fetch(`/api/evidence/${evidenceId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      const updated = (await response.json()) as PaymentEvidence;
      setReviewTargets((current) =>
        current.map((target) => ({
          ...target,
          evidence: target.evidence.map((item) =>
            item.id === evidenceId ? { ...item, ...updated } : item,
          ),
        })),
      );
      setStatusMessage(`Evidence marked as ${status.replace("_", " ")}.`);
    } catch {
      setStatusMessage("Failed to update evidence review status.");
    } finally {
      setBusyAction("");
    }
  }

  return (
    <div className="flex h-full flex-col gap-6 p-2 md:p-6 lg:gap-8 max-w-400 mx-auto w-full">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Evidence</h1>
        <p className="text-muted-foreground">
          Review target classification, screenshots, extracted text, and payment
          or contact evidence.
        </p>
      </div>

      <Card className="border-foreground/10 bg-muted/10">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div className="flex flex-col space-y-1.5">
            <CardTitle className="text-xl">Evidence Catalog</CardTitle>
            <CardDescription>
              Filtering through {reviewTargets.length} targets and{" "}
              {reviewTargets.reduce(
                (count, target) => count + target.evidence.length,
                0,
              )}{" "}
              total evidence records.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 border-b px-6 pb-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          <ReviewMetric
            label="Needs review"
            value={reviewSummary.needsReview}
          />
          <ReviewMetric label="Confirmed" value={reviewSummary.confirmed} />
          <ReviewMetric
            label="False positive"
            value={reviewSummary.falsePositive}
          />
          <ReviewMetric label="High risk" value={reviewSummary.highRisk} />
        </CardContent>
        <CardContent className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px] p-6 pt-0">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search evidence"
              className="pl-9 bg-background"
              placeholder="Search domain, URL, or evidence value"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger
              aria-label="Filter evidence targets"
              className="bg-background"
            >
              <SelectValue placeholder="Filter targets" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All targets</SelectItem>
                <SelectItem value="needs-review">Needs review</SelectItem>
                <SelectItem value="high-risk">High risk</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="false-positive">False positive</SelectItem>
                <SelectItem value="failed">Failed crawl</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(400px,0.75fr)] items-start">
        <Card className="border-foreground/10 overflow-hidden bg-muted/10">
          <CardHeader className="bg-muted/20 border-b pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Target Review Queue</CardTitle>
              <Badge
                variant="secondary"
                className="font-mono rounded-full px-3"
              >
                {filtered.length} targets
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-background/20 hover:bg-background/20 font-semibold border-b border-border/50">
                  <TableHead className="pl-6 py-4">Domain</TableHead>
                  <TableHead className="py-4">Status</TableHead>
                  <TableHead className="py-4">Risk</TableHead>
                  <TableHead className="py-4 text-center">Evidence</TableHead>
                  <TableHead className="pr-6 py-4">Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((target) => (
                  <TableRow
                    className={`hover:bg-muted/30 transition-colors cursor-pointer ${selected?.id === target.id ? "bg-muted/50" : ""}`}
                    key={target.id}
                    onClick={() => setSelectedId(target.id)}
                  >
                    <TableCell className="font-medium pl-6 py-4">
                      <div className="max-w-64 truncate text-left">
                        {target.domain}
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      <StatusBadge status={target.status} />
                    </TableCell>
                    <TableCell className="py-4">
                      <span
                        className={`font-semibold ${
                          typeof target.riskScore === "number" &&
                          target.riskScore > 75
                            ? "text-destructive"
                            : typeof target.riskScore === "number" &&
                                target.riskScore > 40
                              ? "text-orange-500"
                              : ""
                        }`}
                      >
                        {target.riskScore}
                      </span>
                    </TableCell>
                    <TableCell className="py-4 text-center font-mono">
                      {target.evidence.length}
                    </TableCell>
                    <TableCell className="py-4 pr-6 text-muted-foreground text-sm max-w-64 truncate">
                      {target.sourceQuery || target.source}
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell
                      className="h-32 text-center text-muted-foreground"
                      colSpan={5}
                    >
                      <div className="flex flex-col items-center gap-2">
                        <Search className="h-8 w-8 text-muted-foreground/50" />
                        <p>No targets match the current filters.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <EvidenceDetail
          busyAction={busyAction}
          note={selected ? notes[selected.id] || "" : ""}
          statusMessage={statusMessage}
          target={selected}
          onEvidenceStatusChange={patchEvidenceStatus}
          onNoteChange={(value) =>
            selected
              ? setNotes((current) => ({ ...current, [selected.id]: value }))
              : undefined
          }
          onTargetStatusChange={patchTargetStatus}
        />
      </div>
    </div>
  );
}

function ReviewMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-background p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function formatEvidenceDisplay(item: PaymentEvidence) {
  const typeLabel = item.evidenceType.replace("_", " ");
  if (item.evidenceType === "bank_account") {
    return {
      title: [item.bankName, item.value].filter(Boolean).join(" ") || item.value,
      subtitle: "bank account",
      value: item.value,
      meta: item.accountHolder ? `Account holder: ${item.accountHolder}` : item.bankName || "",
    };
  }
  if (item.evidenceType === "ewallet") {
    const [provider, identifier] = item.value.split(":");
    return {
      title: `${provider}: ${identifier || item.value}`,
      subtitle: "e-wallet",
      value: identifier || item.value,
      meta: `Provider: ${provider}`,
    };
  }
  if (item.evidenceType === "qris") {
    return {
      title: "QRIS",
      subtitle: "QRIS indicator",
      value: item.normalizedValue.toUpperCase() || "QRIS",
      meta: "QRIS evidence uses the linked source screenshot when available.",
    };
  }
  if (item.evidenceType === "phone_number") {
    return {
      title: item.value,
      subtitle: "phone / WhatsApp",
      value: item.value,
      meta: "",
    };
  }
  return {
    title: item.value,
    subtitle: typeLabel,
    value: item.value,
    meta: "",
  };
}

function EvidenceDetail({
  busyAction,
  note,
  statusMessage,
  target,
  onEvidenceStatusChange,
  onNoteChange,
  onTargetStatusChange,
}: {
  busyAction: string;
  note: string;
  statusMessage: string;
  target?: TargetReview;
  onEvidenceStatusChange: (
    evidenceId: string,
    status: PaymentEvidence["status"],
  ) => void;
  onNoteChange: (value: string) => void;
  onTargetStatusChange: (targetId: string, status: TargetStatus) => void;
}) {
  if (!target) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No Target Selected</CardTitle>
          <CardDescription>
            Targets will appear here after discovery and crawl tasks run.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const screenshotById = new Map(target.screenshots.map((item) => [item.id, item]));
  const screenshot = target.screenshots[0];
  const latestPage = target.crawledPages[0];
  const rawText =
    latestPage?.visibleText ||
    latestPage?.visible_text ||
    "No crawled page text has been stored for this target yet.";

  return (
    <Card className="xl:sticky xl:top-4 xl:self-start bg-muted/10 border-foreground/10">
      <CardHeader className="border-b bg-muted/20 pb-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col space-y-1">
            <CardTitle>{target.domain}</CardTitle>
            <CardDescription className="break-all">
              {target.url}
            </CardDescription>
          </div>
          <CardAction>
            <Button asChild size="sm" variant="outline" className="shadow-sm">
              <Link href={`/targets/${target.id}`}>Open</Link>
            </Button>
          </CardAction>
        </div>
      </CardHeader>
      <CardContent className="p-4 md:p-6">
        <Tabs defaultValue="classification">
          <TabsList className="w-full h-auto overflow-x-auto justify-start p-1 bg-background/50 border">
            <TabsTrigger value="classification" className="py-2">
              Classification
            </TabsTrigger>
            <TabsTrigger value="screenshot" className="py-2">
              Screenshot
            </TabsTrigger>
            <TabsTrigger value="text" className="py-2">
              Raw Text
            </TabsTrigger>
            <TabsTrigger value="evidence" className="py-2">
              Evidence
            </TabsTrigger>
          </TabsList>
          <div className="mt-4 rounded-xl border bg-background/40 p-4">
            <TabsContent
              className="flex flex-col gap-4 m-0"
              value="classification"
            >
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busyAction !== "" || target.status === "confirmed"}
                  size="sm"
                  type="button"
                  onClick={() => onTargetStatusChange(target.id, "confirmed")}
                >
                  <ShieldCheck data-icon="inline-start" />
                  Confirm Target
                </Button>
                <Button
                  disabled={
                    busyAction !== "" || target.status === "false_positive"
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() =>
                    onTargetStatusChange(target.id, "false_positive")
                  }
                >
                  <XCircle data-icon="inline-start" />
                  False Positive
                </Button>
                <Button
                  disabled={busyAction !== "" || target.status === "rejected"}
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => onTargetStatusChange(target.id, "rejected")}
                >
                  <EyeOff data-icon="inline-start" />
                  Reject
                </Button>
              </div>
              {statusMessage ? (
                <p className="text-xs text-muted-foreground">{statusMessage}</p>
              ) : null}
              <Textarea
                aria-label="Analyst review note"
                className="min-h-24"
                placeholder="Analyst note for this target"
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
              />
              {target.classification ? (
                <>
                  <div className="flex items-center gap-3">
                    <ConfidenceBadge level={target.classification.riskLevel} />
                    <span className="text-sm font-medium">Risk Level</span>
                  </div>
                  <p className="text-sm border-l-2 border-primary/20 bg-muted/30 p-3 rounded-r-md">
                    {target.classification.reasoning}
                  </p>
                  <div className="grid grid-cols-2 gap-4 rounded-lg bg-background p-4 text-sm border-border/50 border shadow-sm">
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground text-xs uppercase tracking-wider">
                        Label
                      </span>
                      <span className="font-medium">
                        {target.classification.label}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground text-xs uppercase tracking-wider">
                        Category
                      </span>
                      <span className="font-medium">
                        {target.classification.category}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground text-xs uppercase tracking-wider">
                        Confidence
                      </span>
                      <span className="font-medium">
                        {target.classification.confidence}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-muted-foreground text-xs uppercase tracking-wider">
                        False positive risk
                      </span>
                      <span className="font-medium">
                        {target.classification.falsePositiveRisk}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">
                    No classification result is available yet.
                  </p>
                </div>
              )}
            </TabsContent>
            <TabsContent className="m-0" value="screenshot">
              {screenshot ? (
                <div className="rounded-lg overflow-hidden border shadow-sm">
                  <ScreenshotViewer
                    src={screenshotImageSrc(screenshot)}
                    alt={`Screenshot for ${target.domain}`}
                  />
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">
                    No screenshot has been captured for this target.
                  </p>
                </div>
              )}
            </TabsContent>
            <TabsContent className="m-0" value="text">
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border bg-background p-4 text-xs font-mono leading-relaxed shadow-inner">
                {rawText}
              </pre>
            </TabsContent>
            <TabsContent className="flex flex-col gap-4 m-0" value="evidence">
              {target.evidence.map((item) => {
                const screenshotUrl = screenshotImageSrc(screenshotById.get(item.screenshotId));
                const display = formatEvidenceDisplay(item);
                return (
                  <div
                    className="rounded-lg border bg-background p-4 shadow-sm"
                    key={item.id}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-base">
                          {display.title}
                        </p>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {display.subtitle} · {item.sourceDomain}
                        </p>
                      </div>
                      <ConfidenceBadge level={item.confidence} />
                    </div>
                    <dl className="mt-4 grid gap-3 rounded-md border bg-muted/10 p-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Extracted value
                        </dt>
                        <dd className="mt-1 break-all font-medium">{display.value}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Normalized
                        </dt>
                        <dd className="mt-1 break-all font-mono text-xs">
                          {item.normalizedValue || "-"}
                        </dd>
                      </div>
                      {display.meta ? (
                        <div className="sm:col-span-2">
                          <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                            Detail
                          </dt>
                          <dd className="mt-1">{display.meta}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <p className="mt-4 text-sm text-muted-foreground border-l-2 bg-muted/20 p-2 pl-3">
                      {item.surroundingText}
                    </p>
                    <div className="mt-4 overflow-hidden rounded-lg border bg-muted/20">
                      <div className="border-b px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Evidence Source Screenshot
                      </div>
                      {screenshotUrl ? (
                        <ScreenshotViewer
                          src={screenshotUrl}
                          alt={`Evidence screenshot for ${display.title}`}
                        />
                      ) : (
                        <div className="p-6 text-center text-sm text-muted-foreground">
                          No screenshot linked to this evidence item.
                        </div>
                      )}
                    </div>
                    <div className="mt-4 pt-4 border-t flex flex-wrap gap-2 justify-between items-center">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={busyAction !== ""}
                          size="sm"
                          type="button"
                          variant="default"
                          className="shadow-sm"
                          onClick={() =>
                            onEvidenceStatusChange(item.id, "confirmed")
                          }
                        >
                          <ShieldCheck data-icon="inline-start" />
                          Confirm
                        </Button>
                        <Button
                          disabled={busyAction !== ""}
                          size="sm"
                          type="button"
                          variant="secondary"
                          onClick={() =>
                            onEvidenceStatusChange(item.id, "hidden")
                          }
                        >
                          <EyeOff data-icon="inline-start" />
                          Hide
                        </Button>
                        <Button
                          disabled={busyAction !== ""}
                          size="sm"
                          type="button"
                          variant="destructive"
                          onClick={() =>
                            onEvidenceStatusChange(item.id, "false_positive")
                          }
                        >
                          <XCircle data-icon="inline-start" />
                          FP
                        </Button>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                      >
                        <Download data-icon="inline-start" />
                        Save Log
                      </Button>
                    </div>
                    <div className="mt-2 text-right">
                      <span className="font-mono text-xs text-muted-foreground opacity-70">
                        {formatDateTime(item.discoveredAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
              {target.evidence.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">
                    No payment or contact evidence has been extracted yet.
                  </p>
                </div>
              ) : null}
            </TabsContent>
          </div>
        </Tabs>
      </CardContent>
    </Card>
  );
}
