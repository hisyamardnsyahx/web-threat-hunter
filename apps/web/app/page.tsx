import Link from "next/link";
import { ArrowRight, BadgeCheck, Building2, FileSearch, ShieldCheck } from "lucide-react";
import { PublicReportForm } from "@/components/public-report-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModeToggle } from "@/components/mode-toggle";

const pipelineSteps = [
  {
    title: "Kirim URL",
    description: "Satu tautan jadi awal investigasi.",
    icon: FileSearch,
  },
  {
    title: "Pemeriksaan akses",
    description: "Sistem cek akses dan indikator.",
    icon: ShieldCheck,
  },
  {
    title: "Ekstraksi bukti",
    description: "Rekening, QRIS, dan kontak admin dirangkum.",
    icon: Building2,
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex min-h-14 w-full max-w-7xl items-center gap-3 px-4 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ShieldCheck />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">GamblingSweep</p>
              <p className="truncate text-xs text-muted-foreground">Portal laporan judi online</p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">
              Dashboard
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
          <ModeToggle />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl justify-center px-4 py-4 lg:px-6 lg:py-6">
        <section className="flex w-full max-w-5xl flex-col gap-4">
          <Card>
            <CardHeader className="gap-3">
              <Badge variant="outline" className="w-fit">
                <BadgeCheck data-icon="inline-start" />
                Pelaporan publik
              </Badge>
              <div className="flex max-w-3xl flex-col gap-3">
                <h1 className="text-3xl font-semibold tracking-normal text-balance md:text-5xl">
                  Laporkan URL judi online.
                </h1>
                <CardDescription className="max-w-2xl text-base">
                  Masukkan satu URL. Sistem akan cek akses, klasifikasi, lalu cari bukti rekening.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <PublicReportForm />
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            {pipelineSteps.map((step) => {
              const Icon = step.icon;

              return (
                <Card key={step.title} size="sm">
                  <CardHeader>
                    <div className="flex size-8 items-center justify-center rounded-lg border bg-muted">
                      <Icon />
                    </div>
                    <CardTitle>{step.title}</CardTitle>
                    <CardDescription>{step.description}</CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
