"use client";

import { useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";
import { api } from "@/utils/trpc";
import { analyzeSession } from "@/lib/decoy-analysis";
import { CopyButton } from "@/components/shared/CopyButton";
import { PageHeader } from "@/components/shared/PageHeader";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { ReplayControls, useReplay } from "@/components/shared/SessionReplay";
import { SessionEvents, SessionTechniques } from "@/components/shared/SessionReport";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const MAX_EVENTS = 1000;
const NO_EVENTS: [] = [];
const startedFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session, isLoading, error } = api.session.get.useQuery(
    { id },
    { refetchInterval: (q) => (q.state.data && !q.state.data.endedAt ? 5_000 : false) },
  );

  const eventList = useRef<HTMLDivElement>(null);
  const replay = useReplay(session?.events ?? NO_EVENTS, eventList);

  const back = (
    <Button variant="ghost" size="sm" render={<Link href="/dashboard/sessions" />}>
      <ArrowLeft aria-hidden="true" />
      All sessions
    </Button>
  );

  if (!session) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Session" actions={back} />
        {isLoading ? <Skeleton className="h-64" /> : <p className="text-sm text-danger" role="alert">{error?.message}</p>}
      </div>
    );
  }

  const shown = replay.at === null ? session.events : session.events.slice(0, replay.at);
  const { techniques, iocs } = analyzeSession(session.sourceIp, shown);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={session.sourceIp}
        description={`${session.protocol.toUpperCase()} on ${session.sensor.name}, started ${startedFmt.format(new Date(session.startedAt))}${session.endedAt ? "" : ", still open"}`}
        actions={back}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        <Panel>
          <PanelHeader title="What happened" />
          <ReplayControls replay={replay} events={session.events} />
          <PanelBody padded={false}>
            <div
              ref={eventList}
              {...(replay.at !== null && { role: "region", "aria-label": "Replayed events", tabIndex: 0, className: "h-[min(50dvh,28rem)] overflow-y-auto focus-visible:-outline-offset-2" })}
            >
              <SessionEvents events={shown} />
            </div>
            {session.events.length === MAX_EVENTS && <p className="border-t px-4 py-3 text-xs text-ink-muted">Showing the first {MAX_EVENTS} events.</p>}
          </PanelBody>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel>
            <PanelHeader title="MITRE ATT&CK techniques" />
            <PanelBody padded={false}>
              <SessionTechniques techniques={techniques} />
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Indicators" actions={<CopyButton text={iocs.join("\n")} label="Copy all" />} />
            <PanelBody>
              {/* Plain text on purpose: these addresses belong to attackers and must not be one click away. */}
              <ul className="flex flex-col gap-2 font-mono text-xs break-all text-ink">
                {iocs.map((ioc) => (
                  <li key={ioc}>{ioc}</li>
                ))}
              </ul>
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  );
}
