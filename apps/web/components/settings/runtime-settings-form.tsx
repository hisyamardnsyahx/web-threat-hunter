"use client";

import { useMemo, useState } from "react";
import { Save, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RuntimeSettings } from "@/lib/types";

type EditableSettings = Pick<
  RuntimeSettings,
  | "browserUseMode"
  | "llmModel"
  | "crawlTimeoutSeconds"
  | "maxPagesPerDomain"
  | "rateLimitPerMinute"
  | "blocklist"
  | "allowlist"
  | "autonomousModeEnabled"
  | "autonomousIntervalMinutes"
  | "autonomousMaxKeywordsPerRun"
  | "autonomousMaxInvestigationsPerDay"
  | "autonomousSeedKeywords"
> & {
  exaApiKey?: string;
  browserUseApiKey?: string;
  llmApiKey?: string;
};

type Props = {
  initialSettings: RuntimeSettings;
};

function linesToList(value: string) {
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function listToLines(value: string[]) {
  return value.join("\n");
}

function clampNumber(value: FormDataEntryValue | null, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

export function RuntimeSettingsForm({ initialSettings }: Props) {
  const [settings, setSettings] = useState(initialSettings);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const payloadPreview = useMemo(
    () => [
      ["Browser", settings.browserUseMode],
      ["Model", settings.llmModel],
      ["Crawler", `${settings.maxPagesPerDomain} pages/domain, ${settings.crawlTimeoutSeconds}s timeout`],
      ["Discovery run", "manual only"],
    ],
    [settings],
  );

  async function save(formData: FormData) {
    setBusy(true);
    setMessage("");

    const payload: EditableSettings = {
      browserUseMode: String(formData.get("browserUseMode")) === "cloud" ? "cloud" : "local",
      llmModel: String(formData.get("llmModel") || settings.llmModel).trim(),
      crawlTimeoutSeconds: clampNumber(formData.get("crawlTimeoutSeconds"), settings.crawlTimeoutSeconds, 5, 300),
      maxPagesPerDomain: clampNumber(formData.get("maxPagesPerDomain"), settings.maxPagesPerDomain, 1, 50),
      rateLimitPerMinute: clampNumber(formData.get("rateLimitPerMinute"), settings.rateLimitPerMinute, 1, 1000),
      blocklist: linesToList(String(formData.get("blocklist") || "")),
      allowlist: linesToList(String(formData.get("allowlist") || "")),
      autonomousModeEnabled: false,
      autonomousIntervalMinutes: clampNumber(
        formData.get("autonomousIntervalMinutes"),
        settings.autonomousIntervalMinutes,
        1,
        1440,
      ),
      autonomousMaxKeywordsPerRun: clampNumber(
        formData.get("autonomousMaxKeywordsPerRun"),
        settings.autonomousMaxKeywordsPerRun,
        1,
        25,
      ),
      autonomousMaxInvestigationsPerDay: clampNumber(
        formData.get("autonomousMaxInvestigationsPerDay"),
        settings.autonomousMaxInvestigationsPerDay,
        1,
        200,
      ),
      autonomousSeedKeywords: linesToList(String(formData.get("autonomousSeedKeywords") || "")),
    };
    const exaApiKey = String(formData.get("exaApiKey") || "").trim();
    const browserUseApiKey = String(formData.get("browserUseApiKey") || "").trim();
    const llmApiKey = String(formData.get("llmApiKey") || "").trim();

    if (exaApiKey) {
      payload.exaApiKey = exaApiKey;
    }
    if (browserUseApiKey) {
      payload.browserUseApiKey = browserUseApiKey;
    }
    if (llmApiKey) {
      payload.llmApiKey = llmApiKey;
    }

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Settings update failed with status ${response.status}`);
      }

      const updated = (await response.json()) as RuntimeSettings;
      setSettings(updated);
      setMessage("Settings tersimpan. Autonomous scheduler akan memakai nilai baru pada siklus berikutnya.");
    } catch {
      setMessage("Settings API tidak tersedia. Perubahan belum tersimpan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={save} className="flex flex-col gap-6">
      <Tabs defaultValue="engine" className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-4">
          <TabsTrigger value="engine">Engine & API</TabsTrigger>
          <TabsTrigger value="guardrails">Guardrails</TabsTrigger>
          <TabsTrigger value="autonomous">Autonomous Limits</TabsTrigger>
        </TabsList>
        
        <TabsContent value="engine">
          <Card className="border-foreground/10">
            <CardHeader>
              <CardTitle>Engine & API Keys</CardTitle>
              <CardDescription>
                Konfigurasi model, mode eksekusi, dan autentikasi ke berbagai layanan.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="browserUseMode">Browser Use mode</Label>
                  <Select
                    name="browserUseMode"
                    value={settings.browserUseMode}
                    onValueChange={(value) =>
                      setSettings((current) => ({ ...current, browserUseMode: value === "cloud" ? "cloud" : "local" }))
                    }
                  >
                    <SelectTrigger id="browserUseMode" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="local">Local browser worker</SelectItem>
                      <SelectItem value="cloud">Browser Use cloud</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="llmModel">LLM model</Label>
                  <Input
                    id="llmModel"
                    name="llmModel"
                    value={settings.llmModel}
                    onChange={(event) => setSettings((current) => ({ ...current, llmModel: event.target.value }))}
                    placeholder="ChatBrowserUse"
                  />
                </div>
              </div>

              <div className="grid gap-4 rounded-xl border bg-muted/20 p-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="exaApiKey">EXA_API_KEY</Label>
                  <Input
                    id="exaApiKey"
                    name="exaApiKey"
                    type="password"
                    autoComplete="off"
                    placeholder={settings.exaConfigured ? "Configured, isi untuk ganti" : "Paste Exa API key"}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="browserUseApiKey">BROWSER_USE_API_KEY</Label>
                  <Input
                    id="browserUseApiKey"
                    name="browserUseApiKey"
                    type="password"
                    autoComplete="off"
                    placeholder={settings.browserUseApiKeyConfigured ? "Configured, isi untuk ganti" : "Opsional untuk cloud mode"}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="llmApiKey">LLM / Google / OpenAI key</Label>
                  <Input
                    id="llmApiKey"
                    name="llmApiKey"
                    type="password"
                    autoComplete="off"
                    placeholder={settings.llmApiKeyConfigured ? "Configured, isi untuk ganti" : "Worker perlu restart"}
                  />
                </div>
                <p className="text-xs text-muted-foreground md:col-span-3">
                  Secret tidak ditampilkan ulang setelah tersimpan. EXA langsung dipakai API service; key worker membutuhkan restart atau mekanisme reload worker.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="guardrails">
          <Card className="border-foreground/10">
            <CardHeader>
              <CardTitle>Crawl Guardrails</CardTitle>
              <CardDescription>
                Batas kecepatan dan timeout untuk agen crawler web per URL/domain.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="crawlTimeoutSeconds">Crawl timeout (seconds)</Label>
                  <Input
                    id="crawlTimeoutSeconds"
                    name="crawlTimeoutSeconds"
                    type="number"
                    min={5}
                    max={300}
                    value={settings.crawlTimeoutSeconds}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, crawlTimeoutSeconds: Number(event.target.value) }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="maxPagesPerDomain">Max Pages / Domain</Label>
                  <Input
                    id="maxPagesPerDomain"
                    name="maxPagesPerDomain"
                    type="number"
                    min={1}
                    max={50}
                    value={settings.maxPagesPerDomain}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, maxPagesPerDomain: Number(event.target.value) }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="rateLimitPerMinute">Rate Limit / Min</Label>
                  <Input
                    id="rateLimitPerMinute"
                    name="rateLimitPerMinute"
                    type="number"
                    min={1}
                    max={1000}
                    value={settings.rateLimitPerMinute}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, rateLimitPerMinute: Number(event.target.value) }))
                    }
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="blocklist">Blocklist Domains/IPs</Label>
                  <Textarea
                    id="blocklist"
                    name="blocklist"
                    className="min-h-30"
                    value={listToLines(settings.blocklist)}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, blocklist: linesToList(event.target.value) }))
                    }
                    placeholder="localhost&#10;127.0.0.1"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="allowlist">Allowlist (Optional)</Label>
                  <Textarea
                    id="allowlist"
                    name="allowlist"
                    className="min-h-30"
                    value={listToLines(settings.allowlist)}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, allowlist: linesToList(event.target.value) }))
                    }
                    placeholder="Kosongkan untuk mengizinkan semua domain non-blocklist"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="autonomous">
          <Card className="border-foreground/10">
            <CardHeader>
              <CardTitle>Manual Discovery</CardTitle>
              <CardDescription>
                Atur batas dan keyword seed untuk discovery yang hanya berjalan saat tombol Run ditekan.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="autonomousIntervalMinutes">Disabled Schedule (Minutes)</Label>
                  <Input
                    id="autonomousIntervalMinutes"
                    name="autonomousIntervalMinutes"
                    type="number"
                    min={1}
                    max={1440}
                    value={settings.autonomousIntervalMinutes}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, autonomousIntervalMinutes: Number(event.target.value) }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="autonomousMaxKeywordsPerRun">Keywords / Run</Label>
                  <Input
                    id="autonomousMaxKeywordsPerRun"
                    name="autonomousMaxKeywordsPerRun"
                    type="number"
                    min={1}
                    max={25}
                    value={settings.autonomousMaxKeywordsPerRun}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, autonomousMaxKeywordsPerRun: Number(event.target.value) }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="autonomousMaxInvestigationsPerDay">Daily Cap (Runs)</Label>
                  <Input
                    id="autonomousMaxInvestigationsPerDay"
                    name="autonomousMaxInvestigationsPerDay"
                    type="number"
                    min={1}
                    max={200}
                    value={settings.autonomousMaxInvestigationsPerDay}
                    onChange={(event) =>
                      setSettings((current) => ({
                        ...current,
                        autonomousMaxInvestigationsPerDay: Number(event.target.value),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="autonomousSeedKeywords">Seed Keywords</Label>
                <Textarea
                  id="autonomousSeedKeywords"
                  name="autonomousSeedKeywords"
                  className="min-h-30"
                  value={listToLines(settings.autonomousSeedKeywords)}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, autonomousSeedKeywords: linesToList(event.target.value) }))
                  }
                  placeholder="qris slot&#10;deposit dana&#10;bonus new member"
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card className="border-foreground/10 bg-muted/20">
        <CardContent className="p-4 grid gap-2">
          {payloadPreview.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 text-sm rounded-lg bg-background/50 px-3 py-1.5">
              <span className="text-muted-foreground">{label}</span>
              <span className="text-right font-medium">{value}</span>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-2">
            <Badge variant={settings.exaConfigured ? "secondary" : "outline"} className="text-xs">
              Exa {settings.exaConfigured ? "✅" : "❌"}
            </Badge>
            <Badge variant={settings.browserUseApiKeyConfigured ? "secondary" : "outline"} className="text-xs">
              Browser Use {settings.browserUseApiKeyConfigured ? "✅" : "❌"}
            </Badge>
            <Badge variant={settings.llmApiKeyConfigured ? "secondary" : "outline"} className="text-xs">
              LLM {settings.llmApiKeyConfigured ? "✅" : "❌"}
            </Badge>
            <Badge variant="outline" className="text-xs">Bucket: {settings.storageBucket}</Badge>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col items-start gap-4 p-4 pt-0 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm font-medium text-muted-foreground">
            {message || "Pastikan menekan Save setelah mengubah konfigurasi."}
          </span>
          <Button type="submit" disabled={busy} size="lg" className="w-full sm:w-auto font-semibold">
            <Save className="mr-2 size-4" />
            {busy ? "Menyimpan..." : "Save Settings"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
