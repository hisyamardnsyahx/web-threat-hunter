import { AgentCard } from "@/components/agents/agent-card";
import { SystemLogPanel } from "@/components/agents/system-log-panel";
import { JobMonitor } from "@/components/operations/job-monitor";
import { AutonomousControls } from "@/components/settings/autonomous-controls";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { getAutonomousStatus, getDashboardData, getInvestigationAgents, getRuntimeSettings } from "@/lib/api";
import { AutonomousStatus, RuntimeSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardOperationsPage() {
  const [data, autonomousStatus, runtimeSettings] = await Promise.all([
    getDashboardData(),
    getAutonomousStatus(),
    getRuntimeSettings(),
  ]);
  const agents = await getInvestigationAgents(data.activeInvestigation?.id);
  const runtimeRows = buildRuntimeRows(autonomousStatus, runtimeSettings);
  const guardrailRows = buildGuardrailRows(runtimeSettings);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Operations</CardTitle>
          <CardDescription>Monitor agents, stream system logs, run manual discovery, and review runtime guardrails.</CardDescription>
          <CardAction>
            <Badge variant={autonomousStatus.running ? "secondary" : "outline"}>
              {autonomousStatus.running ? "manual run active" : "manual run only"}
            </Badge>
          </CardAction>
        </CardHeader>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {agents.map((agent) => (
          <AgentCard agent={agent} key={agent.id} />
        ))}
      </div>
      {agents.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No Runtime Agents</CardTitle>
            <CardDescription>No active investigation is available for runtime agent metrics.</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <JobMonitor data={data} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        {data.activeInvestigation ? (
          <SystemLogPanel investigationId={data.activeInvestigation.id} initialEvents={data.events} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>System Log</CardTitle>
              <CardDescription>No investigation is available for event streaming.</CardDescription>
            </CardHeader>
          </Card>
        )}

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Manual Discovery Run</CardTitle>
              <CardDescription>Queue one discovery cycle from the dashboard button.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <AutonomousControls initialStatus={autonomousStatus} />
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Schedule</TableCell>
                    <TableCell>disabled</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Keywords/run</TableCell>
                    <TableCell>{autonomousStatus.maxKeywordsPerRun}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Daily limit</TableCell>
                    <TableCell>{autonomousStatus.runsToday}/{autonomousStatus.maxInvestigationsPerDay}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Runtime Settings</CardTitle>
              <CardDescription>Configuration sources used by workers and backend.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableBody>
                  {runtimeRows.map(([label, value]) => (
                    <TableRow key={label}>
                      <TableCell className="font-medium">{label}</TableCell>
                      <TableCell>{value}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Security Guardrails</CardTitle>
              <CardDescription>Runtime protections for crawler and external calls.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableBody>
                  {guardrailRows.map(([label, value]) => (
                    <TableRow key={label}>
                      <TableCell className="font-medium">{label}</TableCell>
                      <TableCell>{value}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function buildRuntimeRows(
  autonomousStatus: AutonomousStatus,
  settings?: RuntimeSettings,
): Array<[string, string]> {
  return [
    ["Schedule", "manual run only"],
    ["Max keywords", `${autonomousStatus.maxKeywordsPerRun} per run`],
    ["Daily limit", `${autonomousStatus.runsToday}/${autonomousStatus.maxInvestigationsPerDay} runs today`],
    ["Browser mode", settings?.browserUseMode || "unavailable"],
    ["LLM", settings?.llmModel || "unavailable"],
    ["Exa", settings?.exaConfigured ? "configured" : settings ? "not configured" : "unavailable"],
    ["Storage", settings?.storageBucket || "unavailable"],
  ];
}

function buildGuardrailRows(settings?: RuntimeSettings): Array<[string, string]> {
  if (!settings) {
    return [
      ["Settings", "unavailable"],
      ["Blocklist", "unavailable"],
      ["Allowlist", "unavailable"],
      ["Rate limit", "unavailable"],
    ];
  }

  return [
    ["Blocklist", settings.blocklist.length > 0 ? settings.blocklist.join(", ") : "empty"],
    ["Allowlist", settings.allowlist.length > 0 ? settings.allowlist.join(", ") : "not restricted"],
    ["Rate limit", `${settings.rateLimitPerMinute} requests/minute`],
    ["Secret readiness", secretReadiness(settings)],
  ];
}

function secretReadiness(settings: RuntimeSettings): string {
  const configured = [
    settings.exaConfigured ? "Exa" : undefined,
    settings.browserUseApiKeyConfigured ? "Browser Use" : undefined,
    settings.llmApiKeyConfigured ? "LLM" : undefined,
  ].filter(Boolean);
  return configured.length > 0 ? configured.join(", ") : "no external keys configured";
}
