import { getDashboardData, getInvestigationAgents } from "@/lib/api";
import { AgentCard } from "@/components/agents/agent-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function DashboardAgentsPage() {
  const data = await getDashboardData();
  const agents = await getInvestigationAgents(data.activeInvestigation?.id);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Active Agents</CardTitle>
          <CardDescription>Runtime status returned by the backend agent endpoint for the active investigation.</CardDescription>
        </CardHeader>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {agents.map((agent) => <AgentCard agent={agent} key={agent.id} />)}
      </div>
      {agents.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No Runtime Agents</CardTitle>
            <CardDescription>No active investigation is available for runtime agent metrics.</CardDescription>
          </CardHeader>
        </Card>
      ) : null}
      <Card size="sm">
        <CardContent className="text-sm text-muted-foreground">
          Active investigation: {data.activeInvestigation?.id || "none"} · Events loaded: {data.events.length}
        </CardContent>
      </Card>
    </div>
  );
}
