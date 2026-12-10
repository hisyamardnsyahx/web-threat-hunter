import { HTMLAttributes } from "react";
import clsx from "clsx";

export function Panel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <section className={clsx("panel", className)} {...props} />;
}
