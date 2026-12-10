"use client";

import { useState } from "react";
import { Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AutonomousStatus } from "@/lib/types";

type Props = {
  initialStatus?: AutonomousStatus;
};

export function AutonomousControls({ initialStatus }: Props) {
  const [status, setStatus] = useState<AutonomousStatus | undefined>(initialStatus);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(action: "run-once") {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/autonomous/${action}`, { method: "POST" });
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const payload = await response.json();
      setStatus((payload.status || payload) as AutonomousStatus);
      setMessage(`Investigation queued: ${payload.investigation?.id || "created"}`);
    } catch {
      setMessage("Autonomous API unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" disabled={busy} onClick={() => call("run-once")}>
        <Radar data-icon="inline-start" />
        Run
      </Button>
      <span className="mono text-xs text-muted-foreground">
        {message || (status?.running ? "Running" : "Manual run only")}
      </span>
    </div>
  );
}
