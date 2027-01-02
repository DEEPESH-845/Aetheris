"use client";

import { useState } from "react";
import Link from "next/link";
import { Broadcast, Plus, Trash } from "@phosphor-icons/react";
import { api } from "@/utils/trpc";
import { SENSOR_IMAGE } from "@/lib/site";
import { formatNumber, formatRelative } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { CopyButton } from "@/components/shared/CopyButton";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// Sensors report at least once a minute.
const OFFLINE_AFTER_MS = 3 * 60_000;

const deployCommand = (key: string) =>
  `docker run -d --name aetheris-sensor --restart unless-stopped \\
  -p 22:2222 -p 80:8080 \\
  --cap-drop ALL --security-opt no-new-privileges \\
  --memory 512m --pids-limit 200 --log-opt max-size=10m \\
  --tmpfs /cowrie/cowrie-git/var/lib/cowrie/downloads:size=64m,uid=999,gid=999,mode=700 \\
  -e AETHERIS_URL=${window.location.origin} \\
  -e AETHERIS_KEY=${key} \\
  ${SENSOR_IMAGE}`;

function SensorStatus({ lastSeenAt, now }: { lastSeenAt: Date | string | null; now: number }) {
  if (!lastSeenAt) return <StatusBadge label="Waiting for first report" />;
  const seen = new Date(lastSeenAt).getTime();
  if (!now) return null;
  return (
    <span className="flex flex-col items-start gap-1 md:flex-row md:items-center md:gap-2">
      {now - seen < OFFLINE_AFTER_MS ? <StatusBadge label="Online" tone="success" /> : <StatusBadge label="Offline" tone="danger" />}
      <span className="text-xs text-ink-muted">{formatRelative(Math.min(seen, now), now)}</span>
    </span>
  );
}

const DELIVERY = { sent: "sent", failed: "could not be delivered", off: "not set up" };

function AlertsPanel() {
  const alerts = api.sensor.getAlerts.useQuery();
  const [draft, setDraft] = useState<string | null>(null);
  const save = api.sensor.setAlerts.useMutation({
    onSuccess: async () => {
      await alerts.refetch();
      setDraft(null);
    },
  });
  const value = draft ?? alerts.data?.slackUrl ?? "";
  const test = api.sensor.testAlerts.useMutation();
  const error = save.error ?? alerts.error ?? test.error;

  return (
    <Panel>
      <PanelHeader title="Alerts" />
      <form
        className="flex flex-col gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ slackUrl: value.trim() });
        }}
      >
        <p className="max-w-[70ch] text-sm text-ink-muted">
          Owners and admins get an email when someone logs in to a decoy, when a sensor goes offline or reaches its daily limit, and when someone connects. Connections are grouped for 15 minutes per sensor. Add a Slack incoming webhook to post there too.
        </p>
        <Label htmlFor="slack-url">Slack webhook URL</Label>
        <div className="flex flex-col gap-2 md:flex-row">
          <Input
            id="slack-url"
            type="url"
            autoComplete="off"
            spellCheck={false}
            className="md:max-w-lg"
            placeholder="https://hooks.slack.com/services/..."
            value={value}
            disabled={!alerts.data}
            onChange={(e) => setDraft(e.target.value)}
            aria-invalid={save.isError || undefined}
          />
          <Button type="submit" variant="secondary" disabled={draft === null || save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="ghost" disabled={!alerts.data || draft !== null || test.isPending} onClick={() => test.mutate()}>
            {test.isPending ? "Sending…" : "Send test alert"}
          </Button>
        </div>
        {error && (
          <p className="text-xs text-danger" role="alert">
            {error.message}
          </p>
        )}
        {test.data && (
          <p className="text-xs text-ink-muted" role="status">
            Email: {DELIVERY[test.data.email]}. Slack: {DELIVERY[test.data.slack]}.
          </p>
        )}
        {save.isSuccess && draft === null && (
          <p className="text-xs text-success" role="status">
            Saved.
          </p>
        )}
      </form>
    </Panel>
  );
}

export default function SensorsPage() {
  const now = useNow(10_000);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [pendingRemoval, setPendingRemoval] = useState<{ id: string; name: string } | null>(null);

  const list = api.sensor.list.useQuery(undefined, { refetchInterval: 15_000 });
  const create = api.sensor.create.useMutation({
    onSuccess: () => {
      list.refetch();
      setShowCreate(false);
      setName("");
    },
  });
  const remove = api.sensor.remove.useMutation({
    onSuccess: (_, { id }) => {
      list.refetch();
      setPendingRemoval(null);
      if (create.data?.id === id) create.reset();
    },
  });
  const sensors = list.data?.sensors ?? [];
  const canManage = list.data?.canManage ?? false;
  const perDay = list.data?.eventsPerDay ?? -1;

  const addButton = (
    <Button onClick={() => setShowCreate(true)} aria-expanded={showCreate}>
      <Plus aria-hidden="true" />
      Add sensor
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Sensors" description="Decoy servers you run. Anyone who connects to one is worth a look." actions={canManage && sensors.length > 0 && addButton} />

      {showCreate && (
        <Panel>
          <PanelHeader title="Add a sensor" />
          <form
            className="flex flex-col gap-4 p-4 md:flex-row md:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate({ name });
            }}
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="sensor-name">Name</Label>
              <Input id="sensor-name" required maxLength={60} autoFocus autoComplete="off" placeholder="edge-eu-1" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={create.isError || undefined} />
              {create.isError && (
                <p className="text-xs text-danger" role="alert">
                  {create.error.message}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Creating…" : "Create sensor"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Panel>
      )}

      {create.data && (
        <Panel className="border-accent">
          <PanelHeader title={`Start ${create.data.name}`} actions={<CopyButton text={deployCommand(create.data.key)} label="Copy command" />} />
          <PanelBody className="flex flex-col gap-3">
            <p className="max-w-[70ch] text-sm text-ink-muted">
              Run this on a spare host with Docker. The key is shown only once, so copy the command before you leave this page.
            </p>
            <pre tabIndex={0} aria-label="Deploy command" className="overflow-x-auto rounded-control border bg-bg p-3 font-mono text-xs leading-relaxed text-ink">
              {deployCommand(create.data.key)}
            </pre>
            <p className="max-w-[70ch] text-sm text-ink-muted">
              Port 22 must be free: move the host&apos;s own SSH server to another port first, and check you can still log in there. Use a host that holds nothing you care about.
            </p>
            <div>
              <Button variant="ghost" size="sm" onClick={() => create.reset()}>
                I have copied it
              </Button>
            </div>
          </PanelBody>
        </Panel>
      )}

      <Panel>
        <PanelBody padded={false}>
          {list.isLoading ? (
            <div className="flex flex-col gap-3 p-4">
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
            </div>
          ) : list.isError ? (
            <p className="p-4 text-sm text-danger" role="alert">
              Could not load sensors: {list.error.message}
            </p>
          ) : sensors.length === 0 ? (
            <EmptyState
              icon={Broadcast}
              title="No sensors yet"
              hint={canManage ? "Run one container on a spare host. Sessions show up here as soon as someone connects." : "Ask an owner or admin to add one."}
              action={canManage && !showCreate && addButton}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sensor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="max-md:hidden">Sessions</TableHead>
                  <TableHead className="max-md:whitespace-normal">Events today</TableHead>
                  {canManage && <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sensors.map((s) => {
                  const full = perDay !== -1 && s.usedToday >= perDay;
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div className="text-sm break-words whitespace-normal text-ink">{s.name}</div>
                        <div className="font-mono text-xs text-ink-muted">{s.keyPrefix}…</div>
                      </TableCell>
                      <TableCell><SensorStatus lastSeenAt={s.lastSeenAt} now={now} /></TableCell>
                      <TableCell className="font-mono tabular-nums max-md:hidden">{formatNumber(s.sessionCount)}</TableCell>
                      <TableCell>
                        <span className="font-mono tabular-nums">
                          {formatNumber(s.usedToday)}
                          {perDay !== -1 && <span className="text-ink-subtle"> / {formatNumber(perDay)}</span>}
                        </span>
                        {full && <div className="text-xs whitespace-normal text-danger">Limit reached. New events are dropped until 00:00 UTC.</div>}
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${s.name}`} onClick={() => setPendingRemoval({ id: s.id, name: s.name })}>
                            <Trash />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </PanelBody>
      </Panel>

      {sensors.length > 0 && (
        <p className="text-sm text-ink-muted">
          Want to check that it works? Connect to the sensor yourself, then open{" "}
          <Link href="/dashboard/sessions" className="text-ink underline underline-offset-4 hover:text-accent">
            Sessions
          </Link>
          .
        </p>
      )}

      {canManage && <AlertsPanel />}

      <Dialog open={pendingRemoval !== null} onOpenChange={(open) => !open && setPendingRemoval(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove sensor</DialogTitle>
            <DialogDescription>
              {pendingRemoval?.name} stops reporting and every session it recorded is deleted. This cannot be undone. Stop the container on your host separately.
            </DialogDescription>
          </DialogHeader>
          {remove.isError && (
            <p className="text-sm text-danger" role="alert">
              {remove.error.message}
            </p>
          )}
          <DialogFooter showCloseButton={false}>
            <Button variant="ghost" onClick={() => setPendingRemoval(null)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => pendingRemoval && remove.mutate({ id: pendingRemoval.id })}>
              {remove.isPending ? "Removing…" : "Remove sensor and sessions"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
