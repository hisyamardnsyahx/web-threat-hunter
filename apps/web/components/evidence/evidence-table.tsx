"use client";

import { useMemo, useState } from "react";
import {
  Eye,
  EyeOff,
  ShieldCheck,
  XCircle,
  Search,
  X,
} from "lucide-react";
import { ConfidenceBadge } from "@/components/badges/confidence-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PaymentEvidence, Screenshot } from "@/lib/types";
import { ScreenshotViewer } from "@/components/screenshots/screenshot-viewer";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { screenshotImageSrc } from "@/lib/screenshots";

export function EvidenceTable({
  evidence,
  screenshots,
}: {
  evidence: PaymentEvidence[];
  screenshots: Screenshot[];
}) {
  const [selectedItem, setSelectedItem] = useState<PaymentEvidence | null>(
    evidence[0] || null,
  );
  const screenshotById = useMemo(
    () => new Map(screenshots.map((item) => [item.id, item])),
    [screenshots],
  );

  return (
    <div
      className={`grid grid-cols-1 ${selectedItem ? "xl:grid-cols-3 gap-6 items-start" : "gap-6"}`}
    >
      <Card
        className={`border-foreground/10 overflow-hidden bg-muted/10 w-full min-h-0 ${selectedItem ? "xl:col-span-2" : ""}`}
      >
        <CardHeader className="bg-muted/20 border-b pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Evidence Items</CardTitle>
            <Badge variant="secondary" className="font-mono rounded-full px-3">
              {evidence.length} items
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-background/20 hover:bg-background/20 font-semibold border-b border-border/50">
                <TableHead className="pl-6 py-4">Type</TableHead>
                <TableHead className="py-4">Value</TableHead>
                <TableHead className="py-4">Bank / Provider</TableHead>
                <TableHead className="py-4">Source</TableHead>
                <TableHead className="py-4 text-center">Confidence</TableHead>
                <TableHead className="pr-6 py-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {evidence.map((item) => {
                const display = formatEvidenceDisplay(item);
                return (
                  <TableRow
                    className={`hover:bg-muted/30 transition-colors cursor-pointer group ${selectedItem?.id === item.id ? "bg-muted/50 border-l-2 border-l-primary" : ""}`}
                    key={item.id}
                    onClick={() => setSelectedItem(item)}
                  >
                    <TableCell className="font-mono text-sm pl-6 py-4">
                      {item.evidenceType}
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="flex max-w-72 flex-col">
                        <span className="truncate font-semibold">{display.title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {display.subtitle}
                        </span>
                      </div>
                    </TableCell>
                  <TableCell className="py-4 text-sm">
                    {item.bankName ? (
                      <div className="flex flex-col">
                        <span>{item.bankName}</span>
                        <span className="text-xs text-muted-foreground">
                          {item.accountHolder}
                        </span>
                      </div>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell className="py-4 text-sm text-muted-foreground max-w-32 truncate">
                    {item.sourceDomain}
                  </TableCell>
                  <TableCell className="py-4 text-center">
                    <ConfidenceBadge level={item.confidence} />
                  </TableCell>
                  <TableCell className="pr-6 py-4 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      {item.status === "hidden" ? (
                        <Eye size={14} className="mr-1" />
                      ) : (
                        <EyeOff size={14} className="mr-1" />
                      )}
                      View
                    </Button>
                  </TableCell>
                  </TableRow>
                );
              })}
              {evidence.length === 0 ? (
                <TableRow>
                  <TableCell
                    className="h-32 text-center text-muted-foreground"
                    colSpan={6}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Search className="h-8 w-8 text-muted-foreground/50" />
                      <p>No evidence found for this target.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selectedItem && (
        <Card className="overflow-hidden flex flex-col xl:col-span-1 border-primary/20 shadow-md">
          {/*
            Evidence screenshots must stay linked by screenshotId. Do not fall back to
            another target screenshot, otherwise the detail panel can show unrelated evidence.
          */}
          <EvidenceItemDetail
            item={selectedItem}
            screenshotUrl={screenshotImageSrc(
              screenshotById.get(selectedItem.screenshotId),
            )}
            onClose={() => setSelectedItem(null)}
          />
        </Card>
      )}
    </div>
  );
}

function EvidenceItemDetail({
  item,
  screenshotUrl,
  onClose,
}: {
  item: PaymentEvidence;
  screenshotUrl: string;
  onClose: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-muted/10">
      <div className="border-b bg-muted/20 p-6 pb-4 shrink-0">
        <div className="flex justify-between items-start gap-4 mb-2">
          <div className="flex flex-col space-y-1">
            <h2 className="text-lg font-bold tracking-tight break-all">
              {formatEvidenceDisplay(item).title}
            </h2>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                {item.evidenceType}
              </Badge>
              <ConfidenceBadge level={item.confidence} />
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 -mr-2 -mt-2 opacity-70 hover:opacity-100"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="p-6 shrink-0 grow flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-4 rounded-lg bg-background p-4 text-sm border border-border/50 shadow-sm">
          <div className="flex flex-col gap-1 col-span-2">
            <span className="text-muted-foreground text-[10px] sm:text-xs uppercase tracking-wider">
              Source
            </span>
            <span
              className="font-medium text-xs sm:text-sm truncate"
              title={item.sourceDomain}
            >
              {item.sourceDomain}
            </span>
          </div>
          <div className="flex flex-col gap-1 col-span-2">
            <span className="text-muted-foreground text-[10px] sm:text-xs uppercase tracking-wider">
              Extracted Value
            </span>
            <span className="break-all font-medium text-xs sm:text-sm">
              {formatEvidenceDisplay(item).value}
            </span>
          </div>
          <div className="flex flex-col gap-1 col-span-2">
            <span className="text-muted-foreground text-[10px] sm:text-xs uppercase tracking-wider">
              Source Context
            </span>
            <p className="mt-1 text-sm text-muted-foreground border-l-2 border-primary/20 bg-muted/30 p-2 pl-3 rounded-r-md">
              {item.surroundingText}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-[10px] sm:text-xs uppercase tracking-wider">
              Bank
            </span>
            <span className="font-medium text-xs sm:text-sm">
              {item.bankName || "-"}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-[10px] sm:text-xs uppercase tracking-wider">
              Holder
            </span>
            <span className="font-medium text-xs sm:text-sm">
              {item.accountHolder || "-"}
            </span>
          </div>
          <div className="flex flex-col gap-1 col-span-2">
            <span className="text-muted-foreground text-[10px] sm:text-xs uppercase tracking-wider">
              Discovered At
            </span>
            <span className="font-medium text-xs sm:text-sm">
              {formatDateTime(item.discoveredAt)}
            </span>
          </div>
        </div>

        <div className="rounded-lg overflow-hidden border shadow-sm">
          <div className="bg-muted/30 border-b px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Evidence Source Image
          </div>
          {screenshotUrl ? (
            <ScreenshotViewer
              src={screenshotUrl}
              alt={`Evidence screenshot for ${item.value}`}
            />
          ) : (
            <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
              <EyeOff className="h-8 w-8 opacity-20 mb-2" />
              <p className="text-sm">No screenshot available</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t">
          <Button size="sm" variant="default" className="shadow-sm">
            <ShieldCheck className="mr-2 h-4 w-4" />
            Confirm
          </Button>
          <Button size="sm" variant="secondary">
            <EyeOff className="mr-2 h-4 w-4" />
            Hide
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
          >
            <XCircle className="mr-2 h-4 w-4" />
            False Positive
          </Button>
        </div>
      </div>
    </div>
  );
}

function formatEvidenceDisplay(item: PaymentEvidence) {
  const typeLabel = item.evidenceType.replace("_", " ");
  if (item.evidenceType === "bank_account") {
    return {
      title: [item.bankName, item.value].filter(Boolean).join(" ") || item.value,
      subtitle: item.accountHolder ? `a/n ${item.accountHolder}` : "bank account",
      value: item.value,
    };
  }
  if (item.evidenceType === "ewallet") {
    const [provider, identifier] = item.value.split(":");
    return {
      title: `${provider}: ${identifier || item.value}`,
      subtitle: "e-wallet",
      value: identifier || item.value,
    };
  }
  if (item.evidenceType === "qris") {
    return {
      title: "QRIS",
      subtitle: "QRIS indicator",
      value: item.normalizedValue.toUpperCase() || "QRIS",
    };
  }
  if (item.evidenceType === "phone_number") {
    return {
      title: item.value,
      subtitle: "phone / WhatsApp",
      value: item.value,
    };
  }
  return {
    title: item.value,
    subtitle: typeLabel,
    value: item.value,
  };
}
