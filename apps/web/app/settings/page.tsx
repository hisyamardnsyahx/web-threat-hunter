import { AutonomousControls } from "@/components/settings/autonomous-controls";
import { RuntimeSettingsForm } from "@/components/settings/runtime-settings-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAutonomousStatus, getRuntimeSettings } from "@/lib/api";

export default async function SettingsPage() {
  const [autonomousStatus, runtimeSettings] = await Promise.all([getAutonomousStatus(), getRuntimeSettings()]);

  return (
    <div className="flex h-full flex-col gap-6 p-2 md:p-6 lg:gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">System Settings</h1>
        <p className="text-muted-foreground">
          Kelola konfigurasi runtime pipeline, guardrails crawler, dan agen autonomous 24/7.
        </p>
      </div>

      <div className="grid gap-8 xl:grid-cols-[1fr_300px]">
        {/* Left Column: Form Settings */}
        <div className="flex flex-col gap-8">
          {runtimeSettings ? (
            <RuntimeSettingsForm initialSettings={runtimeSettings} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Runtime Settings Unavailable</CardTitle>
                <CardDescription>
                  Backend settings could not be loaded, so this page is not showing guessed configuration values.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>

        {/* Right Column: Status & Overviews */}
        <div className="flex flex-col gap-6">
          <Card className="border-foreground/10 bg-muted/30">
             <CardHeader>
               <CardTitle>Connection</CardTitle>
               <CardDescription>
                 Status koneksi runtime backend saat ini.
               </CardDescription>
             </CardHeader>
             <CardContent>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Settings Source</span>
                  <Badge variant={runtimeSettings ? "secondary" : "default"}>
                    {runtimeSettings ? "Connected" : "Unavailable"}
                  </Badge>
                </div>
             </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 text-sm">
              <CardTitle className="text-base font-semibold">Autonomous Status</CardTitle>
              <CardDescription className="text-xs">Monitor dan kontrol manual autonomous scheduler.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <div className="grid gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <Badge variant={autonomousStatus.enabled ? "default" : "secondary"}>
                    {autonomousStatus.enabled ? "Active" : "Paused"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Runs Today</span>
                  <span className="font-medium">{autonomousStatus.runsToday} / {autonomousStatus.maxInvestigationsPerDay}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Interval</span>
                  <span className="font-medium">{autonomousStatus.intervalMinutes} min</span>
                </div>
                {autonomousStatus.lastError && (
                  <div className="flex flex-col gap-1 rounded-md border border-destructive/20 bg-destructive/10 p-2 text-destructive">
                    <span className="font-semibold text-xs text-destructive">Last Error</span>
                    <span className="text-xs">{autonomousStatus.lastError}</span>
                  </div>
                )}
                {autonomousStatus.lastKeywords.length > 0 && (
                  <div className="flex flex-col gap-1 rounded-md border bg-muted/40 p-2">
                    <span className="font-semibold text-xs text-muted-foreground">Last Keywords</span>
                    <span className="text-xs break-all">{autonomousStatus.lastKeywords.join(", ")}</span>
                  </div>
                )}
              </div>
              
              <div className="pt-2">
                <AutonomousControls initialStatus={autonomousStatus} />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
