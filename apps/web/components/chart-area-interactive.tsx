"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis, ResponsiveContainer } from "recharts"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"

export const description = "Investigation Targets Chart"

interface ChartAreaInteractiveProps {
  data?: any;
}

const chartConfig = {
  targets: {
    label: "Total Targets",
    color: "var(--primary)",
  },
  suspected: {
    label: "Suspected",
    color: "var(--destructive)",
  },
}

export function ChartAreaInteractive({ data }: ChartAreaInteractiveProps) {
  const chartData = (data?.investigations || []).slice(0, 7).map((inv: any) => {
    const targets = (data?.targets || []).filter((target: any) => target.investigationId === inv.id);
    return {
      name: inv.title.substring(0, 15) + (inv.title.length > 15 ? "..." : ""),
      targets: targets.length,
      suspected: targets.filter((target: any) => target.status === "confirmed" || Number(target.riskScore || 0) >= 70).length,
    };
  })

  if (chartData.length === 0) {
    chartData.push({ name: "No data", targets: 0, suspected: 0 });
  }

  return (
    <Card className="@container/card">
      <CardHeader>
        <CardTitle>Recent Investigations</CardTitle>
        <CardDescription>
          Overview of targets by investigation
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer config={chartConfig} className="h-75 w-full">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#888888" opacity={0.2} />
              <XAxis 
                dataKey="name" 
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                dy={10}
              />
              <YAxis 
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                dx={-10}
              />
              <ChartTooltip
                cursor={{ fill: "var(--color-muted)", opacity: 0.1 }}
                content={<ChartTooltipContent />}
              />
              <Bar dataKey="targets" fill="var(--color-targets)" radius={[4, 4, 0, 0]} maxBarSize={40} />
              <Bar dataKey="suspected" fill="var(--color-suspected)" radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
