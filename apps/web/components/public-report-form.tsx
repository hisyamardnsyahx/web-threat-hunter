"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Radar, SearchCheck, Send, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPopularDomain } from "@/lib/popular-domains";

type TargetStatus =
  | "discovered"
  | "crawling"
  | "crawled"
  | "classified"
  | "extracted"
  | "rejected"
  | "confirmed"
  | "false_positive"
  | "failed";

type InvestigationDetail = {
  id: string;
  status: "draft" | "queued" | "running" | "completed" | "failed" | "stopped";
  title: string;
  targets: Array<{
    id: string;
    url: string;
    domain: string;
    status: TargetStatus;
    riskScore: number;
  }>;
  stats: Record<string, number>;
};

type BlockCheck = {
  kind: "checking" | "blocked" | "popular" | "clear" | "error";
  domain?: string;
  status?: string;
};

type SubmissionState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "checked"; url: string; blockCheck: BlockCheck }
  | { kind: "queued"; investigationId: string; url: string; detail?: InvestigationDetail; blockCheck?: BlockCheck }
  | { kind: "error"; message: string };

function normalizeSubmittedUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function getDomain(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}

function getBlockStatus(submissionKind: SubmissionState["kind"], blockCheck?: BlockCheck, detail?: InvestigationDetail) {
  if (submissionKind === "idle" || submissionKind === "error") {
    return {
      label: "Belum dicek",
      description: "Masukkan URL untuk mulai cek.",
      variant: "outline" as const,
      icon: Radar,
    };
  }

  if (submissionKind === "submitting") {
    return {
      label: "Menunggu pengecekan",
      description: "Memproses URL...",
      variant: "outline" as const,
      icon: Loader2,
    };
  }

  if (blockCheck?.kind === "blocked") {
    return {
      label: "Domain diblokir",
      description: "TrustPositif menandai domain ini.",
      variant: "destructive" as const,
      icon: ShieldAlert,
    };
  }

  if (blockCheck?.kind === "popular") {
    return {
      label: "Domain umum/populer",
      description: "Domain populer tidak diproses sebagai target OSINT.",
      variant: "secondary" as const,
      icon: ShieldAlert,
    };
  }

  if (blockCheck?.kind === "clear") {
    return {
      label: "Tidak diblokir",
      description: "URL tidak ada di daftar blokir.",
      variant: "secondary" as const,
      icon: CheckCircle2,
    };
  }

  if (blockCheck?.kind === "error") {
    return {
      label: "Pengecekan gagal",
      description: "Status blokir belum terbaca.",
      variant: "destructive" as const,
      icon: AlertCircle,
    };
  }

  const target = detail?.targets[0];
  if (!detail || !target) {
    return {
      label: "Sedang menunggu hasil",
      description: "Target dibuat, menunggu crawl.",
      variant: "outline" as const,
      icon: SearchCheck,
    };
  }

  if (target.status === "rejected") {
    return {
      label: "Terindikasi diblokir ISP/pemerintah",
      description: "Crawler menandai akses sebagai blocked.",
      variant: "destructive" as const,
      icon: ShieldAlert,
    };
  }

  if (target.status === "failed") {
    return {
      label: "Pengecekan gagal",
      description: "URL gagal dibaca.",
      variant: "destructive" as const,
      icon: AlertCircle,
    };
  }

  if (["crawled", "classified", "extracted", "confirmed", "false_positive"].includes(target.status)) {
    return {
      label: "Belum terdeteksi blokir",
      description: "URL bisa dicrawl dan lanjut dianalisis.",
      variant: "secondary" as const,
      icon: CheckCircle2,
    };
  }

  return {
    label: "Sedang dicek",
    description: "Menunggu hasil crawl URL.",
    variant: "outline" as const,
    icon: SearchCheck,
  };
}

export function PublicReportForm() {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<SubmissionState>({ kind: "idle" });

  const normalizedUrl = useMemo(() => normalizeSubmittedUrl(url), [url]);
  const latestDetail = state.kind === "queued" ? state.detail : undefined;
  const latestBlockCheck = state.kind === "queued" || state.kind === "checked" ? state.blockCheck : undefined;
  const blockStatus = getBlockStatus(state.kind, latestBlockCheck, latestDetail);
  const BlockIcon = blockStatus.icon;
  const queuedInvestigationId = state.kind === "queued" ? state.investigationId : undefined;
  const targetStatus = state.kind === "queued" ? state.detail?.targets[0]?.status : undefined;
  const statusDomain =
    state.kind === "queued" || state.kind === "checked"
      ? latestBlockCheck?.domain || latestDetail?.targets[0]?.domain || getDomain(state.url)
      : normalizedUrl
        ? getDomain(normalizedUrl)
        : "Belum ada domain yang dicek";
  const rawBlockStatus = latestBlockCheck?.status || (state.kind === "queued" ? targetStatus : undefined);
  const statusPanelClass =
    blockStatus.variant === "destructive"
      ? "border-destructive/25 bg-destructive/5"
      : blockStatus.variant === "secondary"
        ? "border-emerald-500/25 bg-emerald-500/5"
        : "border-border bg-muted/30";
  const statusIconClass =
    blockStatus.variant === "destructive"
      ? "bg-destructive/10 text-destructive"
      : blockStatus.variant === "secondary"
        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        : "bg-background text-muted-foreground";

  useEffect(() => {
    if (!queuedInvestigationId || targetStatus === "rejected" || targetStatus === "failed") {
      return;
    }

    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      attempts += 1;
      try {
        const response = await fetch(`/api/investigations/${queuedInvestigationId}`, { cache: "no-store" });
        if (response.ok) {
          const detail = (await response.json()) as InvestigationDetail;
          if (!cancelled) {
            setState((current) => (current.kind === "queued" ? { ...current, detail } : current));
          }
        }
      } catch {
        // Keep the queued state visible; the submit already succeeded.
      }

      if (!cancelled && attempts < 20) {
        window.setTimeout(poll, 4000);
      }
    };

    const timeout = window.setTimeout(poll, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [queuedInvestigationId, targetStatus]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reportUrl = normalizeSubmittedUrl(url);
    const domain = getDomain(reportUrl);

    if (!reportUrl) {
      setState({ kind: "error", message: "URL wajib diisi." });
      return;
    }

    try {
      new URL(reportUrl);
    } catch {
      setState({ kind: "error", message: "Format URL tidak valid." });
      return;
    }

    setState({ kind: "submitting" });

    try {
      const blockCheckResponse = await fetch("/api/trustpositif/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: reportUrl }),
      });
      const blockCheckPayload = blockCheckResponse.ok
        ? ((await blockCheckResponse.json()) as { domain: string; blocked: boolean; status: string })
        : undefined;
      if (!blockCheckPayload) {
        setState({ kind: "checked", url: reportUrl, blockCheck: { kind: "error", domain } });
        return;
      }

      if (blockCheckPayload.blocked) {
        setState({
          kind: "checked",
          url: reportUrl,
          blockCheck: { kind: "blocked", domain: blockCheckPayload.domain, status: blockCheckPayload.status },
        });
        return;
      }

      if (isPopularDomain(blockCheckPayload.domain)) {
        setState({
          kind: "checked",
          url: reportUrl,
          blockCheck: { kind: "popular", domain: blockCheckPayload.domain, status: "popular_domain" },
        });
        return;
      }

      const blockCheck = { kind: "clear", domain: blockCheckPayload.domain, status: blockCheckPayload.status } satisfies BlockCheck;

      const createdResponse = await fetch("/api/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `Laporan publik: ${domain}`,
          description: `Laporan URL judi online dari landing page publik: ${reportUrl}`,
          keywords: ["judi online", "slot", "deposit", "rekening", "qris", domain],
          seedUrls: [reportUrl],
          searchMode: "auto",
          maxResults: 10,
          crawlDepth: 1,
          maxPagesPerDomain: 5,
        }),
      });

      if (!createdResponse.ok) {
        throw new Error(`Create failed with status ${createdResponse.status}`);
      }

      const created = (await createdResponse.json()) as { id: string };
      const runResponse = await fetch(`/api/investigations/${created.id}/run`, { method: "POST" });

      if (!runResponse.ok) {
        throw new Error(`Run failed with status ${runResponse.status}`);
      }

      setState({ kind: "queued", investigationId: created.id, url: reportUrl, blockCheck });
    } catch {
      setState({
        kind: "error",
        message: "Laporan belum bisa dikirim karena API tidak tersedia atau kredensial backend gagal.",
      });
    }
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="report-url">URL judi online</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="report-url"
              name="url"
              type="text"
              inputMode="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="contoh-domain.com"
              required
              aria-invalid={state.kind === "error"}
              className="h-10"
            />
            <Button type="submit" size="lg" disabled={state.kind === "submitting"} className="sm:w-36">
              {state.kind === "submitting" ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Send data-icon="inline-start" />}
              Kirim
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            URL akan dicek TrustPositif, difilter dari domain populer, lalu dianalisis OSINT read-only.
          </p>
          {normalizedUrl ? <p className="mono text-xs text-muted-foreground">Target: {normalizedUrl}</p> : null}
          {state.kind === "error" ? <p className="text-sm text-destructive">{state.message}</p> : null}
        </div>
      </form>

      <aside className={`flex flex-col justify-between gap-4 rounded-xl border p-4 md:flex-row md:items-center ${statusPanelClass}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg border ${statusIconClass}`}>
              <BlockIcon className={BlockIcon === Loader2 ? "animate-spin" : undefined} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium">Status domain</p>
              <p className="truncate font-heading text-lg font-semibold">{statusDomain}</p>
              <Badge variant={blockStatus.variant} className="mt-2 w-fit">
                {blockStatus.label}
              </Badge>
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:min-w-max">
          {blockStatus.description ? (
            <p className="text-sm leading-relaxed text-muted-foreground md:whitespace-nowrap md:text-right">{blockStatus.description}</p>
          ) : null}
          <div className="grid gap-2 rounded-lg border bg-background/70 p-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Sumber</span>
              <span className="font-medium">TrustPositif</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Hasil mentah</span>
              <span className="mono truncate font-medium">{rawBlockStatus || "Belum dicek"}</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
