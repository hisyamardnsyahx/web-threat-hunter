"use client";

import { FormEvent, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function NewInvestigationForm() {
  const [status, setStatus] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [queuedInvestigationId, setQueuedInvestigationId] = useState<string>("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || queuedInvestigationId) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const payload = {
      title: String(form.get("title") || ""),
      description: String(form.get("description") || ""),
      keywords: String(form.get("keywords") || "")
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean),
      seedUrls: String(form.get("seedUrls") || "")
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean),
      searchMode: String(form.get("searchMode") || "auto"),
      maxResults: Number(form.get("maxResults") || 20),
      crawlDepth: Number(form.get("crawlDepth") || 1),
      maxPagesPerDomain: Number(form.get("maxPagesPerDomain") || 5),
    };

    if (payload.keywords.length === 0 && payload.seedUrls.length === 0) {
      setStatus("Isi minimal satu keyword atau satu seed URL.");
      return;
    }

    setIsSubmitting(true);
    try {
      const createdResponse = await fetch("/api/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!createdResponse.ok) {
        throw new Error(`Create failed with status ${createdResponse.status}`);
      }
      const created = await createdResponse.json();
      const runResponse = await fetch(`/api/investigations/${created.id}/run`, { method: "POST" });
      if (!runResponse.ok) {
        throw new Error(`Run failed with status ${runResponse.status}`);
      }
      setQueuedInvestigationId(created.id);
      setStatus(`Investigation queued: ${created.id}`);
    } catch {
      setStatus("API unavailable. The form is ready and will work once the backend is running.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="border-foreground/10 bg-muted/10">
      <form onSubmit={onSubmit}>
        <CardContent className="grid gap-6 pt-6">
          <div className="grid gap-2">
            <Label htmlFor="title" className="font-semibold">Title</Label>
            <Input id="title" name="title" required minLength={3} placeholder="Operasi pemetaan qris slot" className="max-w-2xl bg-background" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="description" className="font-semibold">Description</Label>
            <Textarea id="description" name="description" rows={3} placeholder="Scope, notes, or target context" className="max-w-2xl bg-background" />
          </div>
          
          <div className="grid gap-6 md:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="keywords" className="font-semibold">Keywords</Label>
              <Textarea id="keywords" name="keywords" rows={7} placeholder={"qris slot\ndeposit dana\nbonus new member"} className="bg-background" />
              <p className="text-xs text-muted-foreground">Opsional jika seed URL diisi. Satu keyword per baris untuk Exa Search.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="seedUrls" className="font-semibold">Seed URLs</Label>
              <Textarea id="seedUrls" name="seedUrls" rows={7} placeholder={"https://example.com\nhttps://target.example"} className="bg-background" />
              <p className="text-xs text-muted-foreground">Opsional. Target awal langsung dilempar ke crawler.</p>
            </div>
          </div>

          <div className="rounded-xl border bg-background/50 p-4">
            <h4 className="mb-4 text-sm font-semibold">Engine Configuration</h4>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="grid gap-2">
                <Label htmlFor="searchMode" className="text-muted-foreground">Search mode</Label>
                <Select name="searchMode" defaultValue="auto">
                  <SelectTrigger id="searchMode" className="w-full bg-background">
                    <SelectValue placeholder="Search mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="fast">fast</SelectItem>
                      <SelectItem value="auto">auto</SelectItem>
                      <SelectItem value="deep">deep</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="maxResults" className="text-muted-foreground">Max Exa results</Label>
                <Input id="maxResults" name="maxResults" type="number" min={1} max={100} defaultValue={20} className="bg-background" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="crawlDepth" className="text-muted-foreground">Crawl depth</Label>
                <Input id="crawlDepth" name="crawlDepth" type="number" min={1} max={5} defaultValue={1} className="bg-background" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="maxPagesPerDomain" className="text-muted-foreground">Max pages/domain</Label>
                <Input id="maxPagesPerDomain" name="maxPagesPerDomain" type="number" min={1} max={20} defaultValue={5} className="bg-background" />
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex-col sm:flex-row items-start sm:items-center gap-4 bg-muted/20 py-4 px-6 border-t border-border/50 rounded-b-xl">
          <Button disabled={isSubmitting || Boolean(queuedInvestigationId)} variant="default" size="lg" type="submit" className="w-full sm:w-auto font-semibold shadow-sm">
            <Play className="mr-2 h-4 w-4" />
            {isSubmitting ? "Starting..." : queuedInvestigationId ? "Investigation Queued" : "Start Investigation"}
          </Button>
          {status && (
            <span className="mono text-xs text-muted-foreground rounded-md bg-muted/60 p-2 px-3">
              {status}
            </span>
          )}
        </CardFooter>
      </form>
    </Card>
  );
}
