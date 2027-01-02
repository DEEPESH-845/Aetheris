"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus } from "@phosphor-icons/react";
import { api } from "@/utils/trpc";
import { decoyState, networkSummary, type Place, PLACE_KEYS, PLACES } from "@/lib/decoy-state";
import { formatRelative } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { NetworkStage } from "@/components/network/NetworkStage";
import { AddSensorForm, type CreatedSensor, DeploySensor } from "@/components/sensors/AddSensor";
import { DecoyStateBadge } from "@/components/sensors/DecoyStateBadge";
import { PageHeader } from "@/components/shared/PageHeader";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** The three things between signing up and trusting an alert. Each is read from real data, never ticked by hand. */
function SetupSteps({ done }: { done: [boolean, boolean, boolean] }) {
  const steps = [
    { title: "Place a decoy", hint: "Pick a spot and give it a name." },
    { title: "Start it", hint: "Run one command on a spare host. The outline turns solid at its first report." },
    { title: "Break in", hint: "From another computer, connect with ssh root@ and the host's address. You get the alert an intruder would cause." },
  ];
  const current = done.indexOf(false);
  return (
    <ol className="grid gap-px overflow-hidden rounded-panel border bg-border md:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.title} aria-current={i === current ? "step" : undefined} className="flex gap-3 bg-surface p-4">
          <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-control font-mono text-xs", done[i] ? "bg-success-soft text-success" : i === current ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-muted")}>
            {done[i] ? <Check size={14} aria-label="Done" /> : i + 1}
          </span>
          <div>
            <p className={cn("text-sm font-medium", i === current ? "text-ink" : "text-ink-muted")}>{s.title}</p>
            <p className="mt-0.5 text-xs text-ink-muted">{s.hint}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function NetworkPage() {
  const now = useNow(10_000);
  const list = api.sensor.list.useQuery(undefined, { refetchInterval: 10_000 });
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState<Place>("office");
  const [created, setCreated] = useState<CreatedSensor | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const sensors = list.data?.sensors;
  const decoys = useMemo(() => (sensors ?? []).map((s) => ({ ...s, state: decoyState(s, now) })), [sensors, now]);

  if (!sensors || !now) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Your network" />
        {list.isError ? (
          <p className="text-sm text-danger" role="alert">
            Could not load your decoys: {list.error.message}
          </p>
        ) : (
          <Skeleton className="h-[500px]" />
        )}
      </div>
    );
  }

  const pick = (id: string | null) => setPicked(id === picked ? null : id);
  const canManage = list.data!.canManage;
  const showForm = canManage && !created && (adding || decoys.length === 0);
  // Until the user picks one, point at whoever is being visited.
  const selected = decoys.find((d) => d.id === picked) ?? decoys.find((d) => d.state === "inside") ?? decoys.find((d) => d.state === "touched");
  const setup: [boolean, boolean, boolean] = [decoys.length > 0, decoys.some((d) => d.lastSeenAt), decoys.some((d) => d.sessionCount > 0)];
  const summary = networkSummary(decoys, now);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={summary}
        description={decoys.length > 0 ? "Nobody has a reason to touch a decoy, so every visit is worth a look." : canManage ? "Place one where an intruder would look around." : "Ask an owner or admin to add one."}
        actions={
          canManage &&
          !showForm &&
          !created && (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              Add a decoy
            </Button>
          )
        }
      />
      <p className="sr-only" role="status">{summary}</p>

      {canManage && setup.includes(false) && <SetupSteps done={setup} />}

      {created && <DeploySensor sensor={created} onDone={() => setCreated(null)} />}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <NetworkStage
          decoys={decoys}
          selected={selected?.id ?? null}
          selectedName={selected?.name}
          focused={picked !== null && selected?.id === picked}
          onSelect={pick}
          placing={showForm ? place : null}
          onPlace={setPlace}
        />

        {decoys.length > 0 && (
          <Panel className="xl:w-80 xl:shrink-0 xl:only:w-full">
            <PanelHeader title="Your decoys" actions={<Link href="/dashboard/sensors" className="text-xs text-ink-muted underline underline-offset-4 hover:text-ink">Manage</Link>} />
            <PanelBody padded={false}>
              {PLACE_KEYS.filter((p) => decoys.some((d) => d.place === p)).map((p) => (
                <section key={p} aria-label={PLACES[p].label} className="border-b last:border-b-0">
                  <h3 className="px-4 pt-3 pb-1 text-xs text-ink-subtle">{PLACES[p].label}</h3>
                  <ul className="pb-2">
                    {decoys.filter((d) => d.place === p).map((d) => (
                      <li key={d.id} className={cn("transition-[background-color] duration-150", d.id === selected?.id && "bg-surface-2/50")}>
                        <button
                          type="button"
                          aria-pressed={d.id === picked}
                          onClick={() => pick(d.id)}
                          className="flex w-full flex-col items-start gap-1.5 px-4 py-2 text-left transition-[background-color] duration-150 hover:bg-surface-2 focus-visible:-outline-offset-2"
                        >
                          <span className="text-sm break-all text-ink">{d.name}</span>
                          <DecoyStateBadge state={d.state} />
                        </button>
                        {d.openSession && (
                          <p className="flex flex-wrap items-center gap-x-2 px-4 pb-2 text-xs text-ink-muted">
                            <span className="font-mono">{d.openSession.sourceIp}</span>
                            active {formatRelative(Math.min(new Date(d.openSession.lastEventAt).getTime(), now), now)}
                            <Link href={`/dashboard/sessions/${d.openSession.id}`} className="inline-flex items-center gap-1 text-ink underline underline-offset-4 hover:text-accent">
                              Watch the session
                              <ArrowRight size={12} aria-hidden="true" />
                            </Link>
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </PanelBody>
          </Panel>
        )}
      </div>

      {showForm && (
        <AddSensorForm
          place={place}
          onPlace={setPlace}
          onCancel={decoys.length > 0 ? () => setAdding(false) : undefined}
          onCreated={(sensor) => {
            setCreated(sensor);
            setPicked(sensor.id);
            setAdding(false);
            list.refetch();
          }}
        />
      )}
    </div>
  );
}
