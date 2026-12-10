import Link from "next/link";
import { ArrowLeft, Target, Settings2, Activity } from "lucide-react";
import { getInvestigation } from "@/lib/api";
import { StatusBadge } from "@/components/badges/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default async function DashboardInvestigationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getInvestigation(id);

  if (!data) {
    return (
      <div className="flex h-full flex-col gap-6 p-4 md:p-8">
        <Button variant="ghost" size="sm" asChild className="w-fit -ml-3 text-muted-foreground hover:text-foreground">
          <Link href="/dashboard/investigations">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Investigations
          </Link>
        </Button>
        <div className="rounded-xl border border-dashed border-border/50 bg-muted/20 py-20 text-center">
          <h2 className="mb-2 text-xl font-semibold">Investigation not found</h2>
          <p className="text-muted-foreground">The API did not return a record for this investigation.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" asChild className="w-fit -ml-3 text-muted-foreground hover:text-foreground">
          <Link href="/dashboard/investigations">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Investigations
          </Link>
        </Button>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">{data.title}</h1>
              <StatusBadge status={data.status} />
            </div>
            <p className="max-w-2xl text-muted-foreground">{data.description || "No description provided."}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="bg-muted/10">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center text-sm font-medium text-muted-foreground">
              <Activity className="mr-2 h-4 w-4" />
              Pipeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm font-semibold">Discovery &gt; Crawl &gt; Classify &gt; Extract</div>
          </CardContent>
        </Card>
        <Card className="bg-muted/10">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center text-sm font-medium text-muted-foreground">
              <Settings2 className="mr-2 h-4 w-4" />
              Search Mode
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant="outline" className="font-mono uppercase">
              {data.searchMode}
            </Badge>
          </CardContent>
        </Card>
        <Card className="bg-muted/10">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center text-sm font-medium text-muted-foreground">
              <Target className="mr-2 h-4 w-4" />
              Keywords
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="truncate text-sm font-medium">
              {data.keywords.length > 0 ? data.keywords.join(", ") : <span className="italic text-muted-foreground">None</span>}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden border-foreground/10 bg-muted/10">
        <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/20 pb-3">
          <div>
            <CardTitle>Targets</CardTitle>
            <CardDescription>Domains discovered or imported during this investigation.</CardDescription>
          </div>
          <Badge variant="secondary" className="rounded-full px-3 font-mono text-xs">
            {data.targets.length} records
          </Badge>
        </CardHeader>
        <CardContent className="overflow-auto p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-border/50 bg-background/20 font-semibold hover:bg-background/20">
                <TableHead className="py-4 pl-6">Domain</TableHead>
                <TableHead className="py-4">Status</TableHead>
                <TableHead className="py-4">Risk</TableHead>
                <TableHead className="py-4 pr-6">Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.targets.length > 0 ? (
                data.targets.map((target) => (
                  <TableRow key={target.id} className="transition-colors hover:bg-muted/30">
                    <TableCell className="py-4 pl-6 font-medium">
                      <Link
                        href={`/dashboard/targets/${target.id}`}
                        className="flex items-center transition-all hover:text-primary hover:underline"
                      >
                        {target.domain}
                      </Link>
                    </TableCell>
                    <TableCell className="py-4">
                      <StatusBadge status={target.status} />
                    </TableCell>
                    <TableCell className="py-4">
                      <span
                        className={
                          typeof target.riskScore === "number" && target.riskScore > 75
                            ? "font-semibold text-destructive"
                            : typeof target.riskScore === "number" && target.riskScore > 40
                              ? "font-semibold text-orange-500"
                              : "font-semibold"
                        }
                      >
                        {target.riskScore}
                      </span>
                    </TableCell>
                    <TableCell className="py-4 pr-6 text-muted-foreground">
                      {target.sourceQuery || target.source || "Unknown"}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    No targets found.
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
