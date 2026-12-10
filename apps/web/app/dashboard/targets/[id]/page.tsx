import Link from "next/link";
import { ArrowLeft, Monitor, FileText, Database } from "lucide-react";
import { getTarget } from "@/lib/api";
import { screenshotImageSrc } from "@/lib/screenshots";
import { ConfidenceBadge } from "@/components/badges/confidence-badge";
import { StatusBadge } from "@/components/badges/status-badge";
import { ScreenshotViewer } from "@/components/screenshots/screenshot-viewer";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";

export default async function TargetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const target = await getTarget(id);
  if (!target) {
    return (
      <div className="page-stack">
        <section className="hero-panel panel">
          <div>
            <p className="mono topbar-label">TARGET A� DETAIL</p>
            <h2>Target not found</h2>
            <p>The API did not return a record for this target.</p>
          </div>
        </section>
      </div>
    );
  }

  const screenshot = target.screenshots?.[0];
  const latestPage = target.crawledPages?.[0];

  return (
    <div className="flex h-full flex-col gap-6 p-4 md:p-8 lg:gap-8 max-w-6xl mx-auto w-full">
      <div className="flex flex-col gap-4">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="w-fit mb-2 -ml-3 text-muted-foreground hover:text-foreground"
        >
          <Link href="/dashboard/investigations">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Link>
        </Button>
        <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">
                {target.domain}
              </h1>
              <StatusBadge status={target.status} />
            </div>
            <p className="text-muted-foreground max-w-2xl break-all">
              {target.url}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px] items-start">
        <div className="flex flex-col gap-6">
          <Card className="border-foreground/10 bg-muted/10">
            <CardHeader className="border-b bg-muted/20 pb-4 flex flex-row justify-between items-center">
              <div>
                <CardTitle>Classification</CardTitle>
                <CardDescription>
                  AI-generated risk assessment and categorization
                </CardDescription>
              </div>
              {target.classification && (
                <ConfidenceBadge level={target.classification.riskLevel} />
              )}
            </CardHeader>
            <CardContent className="p-6">
              {target.classification ? (
                <div className="flex flex-col gap-6">
                  <p className="border-l-2 border-primary/20 bg-muted/30 p-4 rounded-r-lg text-sm">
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
                        FP Risk
                      </span>
                      <span className="font-medium">
                        {target.classification.falsePositiveRisk}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <p>No classification available yet.</p>
                </div>
              )}
            </CardContent>
            <CardFooter className="bg-muted/20 border-t p-4">
              <Button
                asChild
                variant="default"
                className="w-full sm:w-auto shadow-sm"
              >
                <Link href={`/dashboard/targets/${id}/evidence`}>
                  <Database className="mr-2 h-4 w-4" />
                  View Additional Evidence
                </Link>
              </Button>
            </CardFooter>
          </Card>

          <Card className="border-foreground/10 overflow-hidden bg-muted/10">
            <CardHeader className="bg-muted/20 border-b pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <FileText className="h-5 w-5 text-muted-foreground" />
                Raw Extracted Text Preview
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap p-6 text-xs font-mono leading-relaxed bg-background">
                {latestPage?.visibleText ||
                  latestPage?.visible_text ||
                  "No crawled page text has been stored for this target yet."}
              </pre>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="border-foreground/10 bg-muted/10 overflow-hidden">
            <CardHeader className="bg-muted/20 border-b pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <Monitor className="h-5 w-5 text-muted-foreground" />
                Screenshot Viewer
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {screenshot ? (
                <ScreenshotViewer
                  src={screenshotImageSrc(screenshot)}
                  alt={`Screenshot for ${target.domain}`}
                />
              ) : (
                <div className="flex h-48 flex-col gap-2 items-center justify-center bg-background/50 text-muted-foreground">
                  <Monitor className="h-8 w-8 opacity-20" />
                  <p className="text-sm">No screenshot available.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
