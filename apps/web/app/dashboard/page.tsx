import Link from "next/link"
import { FileText, Play, Plus } from "lucide-react"
import { SystemLogPanel } from "@/components/agents/system-log-panel"
import { ChartAreaInteractive } from "@/components/chart-area-interactive"
import { SectionCards } from "@/components/section-cards"
import { StatusBadge } from "@/components/badges/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getDashboardData } from "@/lib/api"
import { formatDateTime } from "@/lib/format"

export const dynamic = "force-dynamic";

export default async function Page() {
  const data = await getDashboardData();
  const activeTargets = data.activeInvestigation
    ? data.targets.filter((target) => target.investigationId === data.activeInvestigation?.id)
    : [];
  const confirmedOrRejected = data.targets.filter((target) => target.status === "confirmed" || target.status === "rejected").length;

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 md:gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
          <CardDescription>Daily investigation workload, active pipeline, agent activity, and quick actions.</CardDescription>
          <CardAction>
            <Badge variant="outline">{confirmedOrRejected} reviewed</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/dashboard/investigations">
              <Plus data-icon="inline-start" />
              New Investigation
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/operations">
              <Play data-icon="inline-start" />
              Run Autonomous Once
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/intel-report">
              <FileText data-icon="inline-start" />
              Open Latest Report
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4 md:gap-6">
        <SectionCards stats={data.stats} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <ChartAreaInteractive data={data} />
          <Card>
            <CardHeader>
              <CardTitle>Active Investigation</CardTitle>
              <CardDescription>{data.activeInvestigation?.id || "No active investigation"}</CardDescription>
              {data.activeInvestigation ? (
                <CardAction>
                  <StatusBadge status={data.activeInvestigation.status} />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.activeInvestigation ? (
                <>
                  <div>
                    <p className="font-medium">{data.activeInvestigation.title}</p>
                    <p className="text-sm text-muted-foreground">{data.activeInvestigation.description || "No description provided."}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-md border p-3">
                      <p className="text-muted-foreground">Targets</p>
                      <p className="text-2xl font-semibold">{activeTargets.length}</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-muted-foreground">High Risk</p>
                      <p className="text-2xl font-semibold">{activeTargets.filter((target) => target.riskScore >= 70).length}</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-muted-foreground">Pipeline</p>
                      <p className="font-medium">Discovery to Report</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-muted-foreground">Mode</p>
                      <p className="font-medium">{data.activeInvestigation.searchMode}</p>
                    </div>
                  </div>
                  <Button asChild variant="outline">
                    <Link href={`/dashboard/investigations/${data.activeInvestigation.id}`}>Open Detail</Link>
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Create an investigation to begin the discovery pipeline.</p>
              )}
            </CardContent>
          </Card>
        </div>
        {data.activeInvestigation ? (
          <SystemLogPanel investigationId={data.activeInvestigation.id} initialEvents={data.events.slice(-20)} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Agent events appear after an investigation starts.</CardDescription>
            </CardHeader>
          </Card>
        )}
        <Card size="sm">
          <CardContent className="text-sm text-muted-foreground">
            Last event: {data.events.at(-1) ? formatDateTime(data.events.at(-1)!.createdAt) : "No event recorded"}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
