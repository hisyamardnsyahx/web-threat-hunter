import clsx from "clsx";

export function ConfidenceBadge({ level }: { level: string }) {
  return <span className={clsx("confidence-badge", level.toLowerCase())}>{level.toUpperCase()}</span>;
}
