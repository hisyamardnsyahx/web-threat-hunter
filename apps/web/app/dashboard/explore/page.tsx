import Link from "next/link";
import { Plus, Radar } from "lucide-react";
import { getDashboardData } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/badges/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  const data = await getDashboardData();

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Explore</CardTitle>
          <CardDescription>Create keyword investigations and monitor discovery progress from the backend queue.</CardDescription>
          <CardAction>
            <Button asChild>
              <Link href="/dashboard/investigations/new">
                <Plus data-icon="inline-start" />
                New Investigation
              </Link>
            </Button>
          </CardAction>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Investigations</CardTitle>
          <CardDescription>{data.investigations.length} records from the backend</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Keywords</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.investigations.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link className="font-medium hover:underline" href={`/dashboard/investigations/${item.id}`}>
                      {item.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={item.status} />
                  </TableCell>
                  <TableCell>{item.searchMode}</TableCell>
                  <TableCell className="max-w-80 truncate">{item.keywords.join(", ") || "-"}</TableCell>
                  <TableCell>{formatDate(item.createdAt)}</TableCell>
                </TableRow>
              ))}
              {data.investigations.length === 0 ? (
                <TableRow>
                  <TableCell className="h-24 text-muted-foreground" colSpan={5}>
                    No investigations yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardContent className="flex items-center gap-3 text-sm text-muted-foreground">
          <Radar data-icon="inline-start" />
          Active backend: {data.activeInvestigation?.id || "no active investigation"}
        </CardContent>
      </Card>
    </div>
  );
}
