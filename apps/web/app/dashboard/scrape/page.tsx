import Link from "next/link";
import { getDashboardData } from "@/lib/api";
import { StatusBadge } from "@/components/badges/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function ScrapePage() {
  const data = await getDashboardData();

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Scrape</CardTitle>
          <CardDescription>Backend target crawl, classification, screenshot, and extracted evidence state.</CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Targets</CardTitle>
          <CardDescription>{data.targets.length} targets from the active backend pipeline</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Domain</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Risk</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Evidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.targets.map((target) => (
                <TableRow key={target.id}>
                  <TableCell>
                    <Link className="font-medium hover:underline" href={`/dashboard/targets/${target.id}`}>
                      {target.domain}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={target.status} />
                  </TableCell>
                  <TableCell>{target.riskScore}</TableCell>
                  <TableCell className="max-w-64 truncate">{target.sourceQuery || target.source}</TableCell>
                  <TableCell>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/dashboard/targets/${target.id}/evidence`}>Open</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {data.targets.length === 0 ? (
                <TableRow>
                  <TableCell className="h-24 text-muted-foreground" colSpan={5}>
                    No targets have been discovered yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
