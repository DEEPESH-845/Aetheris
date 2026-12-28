"use client";

import Link from "next/link";
import { Terminal } from "@phosphor-icons/react";
import { api } from "@/utils/trpc";
import { formatDuration, formatNumber } from "@/lib/format";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Panel, PanelBody } from "@/components/shared/Panel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const startedFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });

export default function SessionsPage() {
  const list = api.session.list.useInfiniteQuery({}, { getNextPageParam: (page) => page.nextCursor, refetchInterval: 15_000 });
  const sessions = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Sessions" description="Everyone who connected to your decoys, newest first." />
      <Panel>
        <PanelBody padded={false}>
          {list.isLoading ? (
            <div className="flex flex-col gap-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : list.isError && sessions.length === 0 ? (
            <p className="p-4 text-sm text-danger" role="alert">
              Could not load sessions: {list.error.message}
            </p>
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={Terminal}
              title="No sessions yet"
              hint="Sessions appear here when someone connects to one of your sensors."
              action={<Button render={<Link href="/dashboard/sensors" />}>Go to sensors</Button>}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead className="max-md:hidden">Protocol</TableHead>
                  <TableHead className="max-md:hidden">Sensor</TableHead>
                  <TableHead className="max-md:hidden">Started</TableHead>
                  <TableHead className="max-md:hidden">Duration</TableHead>
                  <TableHead>Commands</TableHead>
                  <TableHead>Login</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <Link href={`/dashboard/sessions/${s.id}`} className="font-mono text-sm text-ink underline underline-offset-4 hover:text-accent">
                        {s.sourceIp}
                      </Link>
                      <div className="mt-1 text-xs text-ink-muted tabular-nums md:hidden">{startedFmt.format(new Date(s.startedAt))}</div>
                    </TableCell>
                    <TableCell className="max-md:hidden"><Badge className="uppercase">{s.protocol}</Badge></TableCell>
                    <TableCell className="text-ink-muted max-md:hidden">{s.sensor.name}</TableCell>
                    <TableCell className="text-ink-muted tabular-nums max-md:hidden">{startedFmt.format(new Date(s.startedAt))}</TableCell>
                    <TableCell className="tabular-nums max-md:hidden">
                      {s.endedAt ? formatDuration(new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) : <StatusBadge label="Open" tone="accent" />}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{formatNumber(s._count.events)}</TableCell>
                    <TableCell>{s.loggedIn ? <StatusBadge label="Got in" tone="danger" /> : <span className="text-ink-subtle">No</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </PanelBody>
      </Panel>
      {list.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
            {list.isFetchingNextPage ? "Loading…" : "Load older sessions"}
          </Button>
        </div>
      )}
    </div>
  );
}
