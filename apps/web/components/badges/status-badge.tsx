import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "failed" || status === "rejected"
      ? "destructive"
      : status === "running" || status === "completed" || status === "confirmed" || status === "searching"
        ? "secondary"
        : "outline";

  return <Badge variant={variant}>{status.replace("_", " ")}</Badge>;
}
