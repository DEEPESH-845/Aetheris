"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";
import { api } from "@/utils/trpc";
import { analyzeSession, type DecoyData } from "@/lib/decoy-analysis";
import { formatTime } from "@/lib/format";
import { CopyButton } from "@/components/shared/CopyButton";
import { PageHeader } from "@/components/shared/PageHeader";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const MAX_EVENTS = 1000;
const startedFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });

const KIND: Record<string, { label: string; text: (d: DecoyData) => string }> = {
  connect: { label: "Connected", text: () => "" },
  login_success: { label: "Logged in", text: (d) => `${d.username ?? ""} / ${d.password ?? ""}` },
  login_failed: { label: "Login failed", text: (d) => `${d.username ?? ""} / ${d.password ?? ""}` },
  command: { label: "Command", text: (d) => d.input ?? "" },
  file: { label: "File", text: (d) => [d.url, d.sha256 && `sha256 ${d.sha256}`].filter(Boolean).join("\n") },
  http: { label: "Request", text: (d) => [`${d.method ?? ""} ${d.path ?? ""}`, d.userAgent].filter(Boolean).join("\n") },
  disconnect: { label: "Disconnected", text: () => "" },
};

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session, isLoading, error } = api.session.get.useQuery(
    { id },
    { refetchInterval: (q) => (q.state.data && !q.state.data.endedAt ? 5_000 : false) },
  );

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

  const { techniques, iocs } = analyzeSession(session.sourceIp, session.events);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={session.sourceIp}
        description={`${session.protocol.toUpperCase()} on ${session.sensor.name}, started ${startedFmt.format(new Date(session.startedAt))}${session.endedAt ? "" : ", still open"}`}
        actions={back}
      />
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        <Panel>
          <PanelHeader title="What happened" />
          <PanelBody padded={false}>
            <ol className="divide-y">
              {session.events.map((e) => {
                const kind = KIND[e.kind];
                const text = kind?.text(e.data);
                return (
                  <li key={e.id} className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-[4.5rem_7rem_1fr]">
                    <time dateTime={new Date(e.ts).toISOString()} className="font-mono text-xs leading-5 text-ink-subtle tabular-nums">
                      {formatTime(new Date(e.ts).getTime())}
                    </time>
                    <span className="text-xs leading-5 text-ink-muted">{kind?.label ?? e.kind}</span>
                    {text && <span className="col-span-2 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-ink sm:col-span-1">{text}</span>}
                  </li>
                );
              })}
            </ol>
            {session.events.length === MAX_EVENTS && <p className="border-t px-4 py-3 text-xs text-ink-muted">Showing the first {MAX_EVENTS} events.</p>}
          </PanelBody>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel>
            <PanelHeader title="MITRE ATT&CK techniques" />
            <PanelBody padded={false}>
              {techniques.length === 0 ? (
                <p className="p-4 text-sm text-ink-muted">Nothing in this session matches a known technique.</p>
              ) : (
                <ul className="divide-y">
                  {techniques.map((t) => (
                    <li key={t.id} className="flex flex-col gap-1.5 px-4 py-3">
                      <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                        <Badge variant="accent" className="font-mono">{t.id}</Badge>
                        {t.name}
                      </span>
                      <span className="line-clamp-2 font-mono text-xs break-all text-ink-muted">{t.evidence}</span>
                    </li>
                  ))}
                </ul>
              )}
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
