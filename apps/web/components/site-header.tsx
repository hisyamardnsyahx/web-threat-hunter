"use client"

import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { ModeToggle } from "@/components/mode-toggle"
import { usePathname } from "next/navigation"

const titles: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/explore": "Explore",
  "/dashboard/scrape": "Scrape",
  "/dashboard/investigations": "Investigations",
  "/dashboard/evidence": "Evidence",
  "/dashboard/targets": "Targets",
  "/dashboard/intel-report": "Intel Report",
  "/dashboard/system-log": "System Log",
  "/dashboard/agents": "Active Agents",
  "/dashboard/operations": "Operations",
  "/dashboard/settings": "Settings",
}

export function SiteHeader() {
  const pathname = usePathname()
  const title = titles[pathname] || (pathname.includes("/targets/") ? "Target Detail" : pathname.includes("/investigations/") ? "Investigation Detail" : "GamblingSweep")

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 data-[orientation=vertical]:h-4"
        />
        <h1 className="text-base font-medium">{title}</h1>
        <div className="ml-auto"><ModeToggle /></div>
      </div>
    </header>
  )
}
