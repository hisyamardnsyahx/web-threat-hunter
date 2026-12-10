import { getDashboardData } from "@/lib/api";
import { SystemLogPanel } from "@/components/agents/system-log-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function DashboardSystemLogPage() {
  const data = await getDashboardData();

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>System Log</CardTitle>
          <CardDescription>Live backend event stream for search, browser, scrape, classify, extract, and report agents.</CardDescription>
        </CardHeader>
      </Card>
      {data.activeInvestigation ? (
        <SystemLogPanel investigationId={data.activeInvestigation.id} initialEvents={data.events} />
      ) : (
        <Card>
          <CardContent className="text-sm text-muted-foreground">No investigation is available for event streaming.</CardContent>
        </Card>
      )}
    </div>
  );
}
