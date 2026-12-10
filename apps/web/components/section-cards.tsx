"use client"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { AlertCircle, CheckCircle2, FileSearch, FolderSearch, Target } from "lucide-react"

interface SectionCardsProps {
  stats?: Record<string, number>;
}

export function SectionCards({ stats }: SectionCardsProps) {
  const totalTargets = stats?.totalTargets || 0;
  const investigations = stats?.investigations || 0;
  const suspected = stats?.suspected || 0;
  const rejected = stats?.rejected || 0;
  const confirmed = stats?.confirmed || 0;
  const evidence = stats?.evidence || stats?.evidenceCount || 0;
  const reviewed = confirmed + rejected;

  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:shadow-xs @xl/main:grid-cols-2 @5xl/main:grid-cols-5">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Investigations</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {investigations}
          </CardTitle>
          <CardAction>
            <Badge variant="outline">
              <FolderSearch data-icon="inline-start" />
              Total
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-1 flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 flex gap-2 font-medium">
            Investigation records
          </div>
          <div className="text-muted-foreground">
            Across manual and autonomous runs
          </div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Total Targets</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {totalTargets}
          </CardTitle>
          <CardAction>
            <Badge variant="outline">
              <Target data-icon="inline-start" />
              Queue
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-1 flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 flex gap-2 font-medium">
            Discovered target URLs
          </div>
          <div className="text-muted-foreground">
            Awaiting crawl, review, or report
          </div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Suspected Gambling</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl text-destructive">
            {suspected}
          </CardTitle>
          <CardAction>
            <Badge variant="outline" className="text-destructive border-destructive/50">
              <AlertCircle data-icon="inline-start" />
              Risk
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-1 flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 flex gap-2 font-medium text-destructive">
            High risk targets
          </div>
          <div className="text-muted-foreground">Requires attention</div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Confirmed/Rejected</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {reviewed}
          </CardTitle>
          <CardAction>
            <Badge variant="outline">
              <CheckCircle2 data-icon="inline-start" />
              Review
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-1 flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 flex gap-2 font-medium">
            Investigator decisions
          </div>
          <div className="text-muted-foreground">{confirmed} confirmed, {rejected} rejected</div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>Evidence</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
            {evidence}
          </CardTitle>
          <CardAction>
            <Badge variant="outline">
              <FileSearch data-icon="inline-start" />
              Items
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className="flex-1 flex-col items-start gap-1.5 text-sm">
          <div className="line-clamp-1 flex gap-2 font-medium">
            Extracted signals
          </div>
          <div className="text-muted-foreground">Payment, contact, and screenshot evidence</div>
        </CardFooter>
      </Card>
    </div>
  )
}
