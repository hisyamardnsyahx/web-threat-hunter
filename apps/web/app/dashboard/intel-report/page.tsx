import { getDashboardData } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ReportExportButtons } from "@/components/reports/report-export-buttons";

export const dynamic = "force-dynamic";

export default async function DashboardIntelReportPage() {
  const data = await getDashboardData();

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Investigation Report</CardTitle>
          <CardDescription>Compile target list, classification, evidence, screenshot appendix, timeline, and file hash.</CardDescription>
          <CardAction>
            <ReportExportButtons investigationId={data.activeInvestigation?.id} />
          </CardAction>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{data.activeInvestigation?.title || "No investigation selected"}</CardTitle>
          <CardDescription>Live report summary from backend investigation data</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
            <Badge variant="outline">Total targets: {data.stats.totalTargets}</Badge>
            <Badge variant="outline">Suspected: {data.stats.suspected}</Badge>
            <Badge variant="outline">Rejected: {data.stats.rejected}</Badge>
            <Badge variant="outline">Evidence: {data.stats.evidence}</Badge>
            <Badge variant="outline">Screenshots: {data.stats.screenshots}</Badge>
          </div>
          <h3 className="mt-6 font-semibold">Evidence Summary</h3>
          <ul className="mt-2 flex list-disc flex-col gap-2 pl-5 text-sm">
            {data.evidence.length > 0 ? (
              data.evidence.map((item) => (
                <li key={item.id}>
                  {item.evidenceType}: {item.value} from {item.sourceDomain} via {item.sourceAgent}
                </li>
              ))
            ) : (
              <li>No evidence has been extracted yet.</li>
            )}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
