"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { AgentEvent } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function SystemLogPanel({ investigationId, initialEvents }: { investigationId: string; initialEvents: AgentEvent[] }) {
  const [events, setEvents] = useState(initialEvents);
  const [paused, setPaused] = useState(false);
  const [channel, setChannel] = useState("all");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!investigationId) {
      return;
    }

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    const source = new EventSource(`${apiUrl}/api/investigations/${investigationId}/stream`);
    source.onmessage = (message) => {
      if (paused) return;
      const event = JSON.parse(message.data) as AgentEvent;
      setEvents((current) => [...current, event].slice(-120));
    };
    source.onerror = () => source.close();
    return () => source.close();
  }, [investigationId, paused]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [events]);

  const filtered = useMemo(
    () => (channel === "all" ? events : events.filter((event) => event.channel === channel)),
    [channel, events],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>System Log</CardTitle>
        <CardDescription>agent_events stream</CardDescription>
        <CardAction>
          <div className="flex flex-wrap items-center gap-2">
          <Select value={channel} onValueChange={setChannel}>
            <SelectTrigger aria-label="Filter log channel">
              <SelectValue placeholder="Channel" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="search">Search</SelectItem>
                <SelectItem value="browser">Browser</SelectItem>
                <SelectItem value="scrape">Scrape</SelectItem>
                <SelectItem value="extract">Extract</SelectItem>
                <SelectItem value="classify">Classify</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button variant="ghost" onClick={() => setPaused((value) => !value)}>
            {paused ? <Play data-icon="inline-start" /> : <Pause data-icon="inline-start" />}
            {paused ? "Resume" : "Pause"}
          </Button>
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="max-h-[560px] overflow-auto" ref={listRef}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Channel</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length > 0 ? (
                filtered.map((event, index) => (
                  <TableRow key={`${event.id}-${event.createdAt}-${index}`}>
                    <TableCell className="mono text-muted-foreground">{formatTime(event.createdAt)}</TableCell>
                    <TableCell className="whitespace-normal">$ {event.message}</TableCell>
                    <TableCell className="mono text-muted-foreground">
                      {event.agentId.toUpperCase()}:{event.channel.toUpperCase()}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell className="mono text-muted-foreground">--:--:--</TableCell>
                  <TableCell>$ Waiting for live agent events.</TableCell>
                  <TableCell className="mono text-muted-foreground">SYSTEM</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}
