"use client";

import { useId, useState } from "react";
import { api } from "@/utils/trpc";
import { SENSOR_IMAGE } from "@/lib/site";
import { type Place, PLACE_KEYS, PLACES } from "@/lib/decoy-state";
import { CopyButton } from "@/components/shared/CopyButton";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface CreatedSensor {
  id: string;
  name: string;
  /** Shown once: the server keeps only its hash. */
  key: string;
}

const deployCommand = (key: string) =>
  `docker run -d --name aetheris-sensor --restart unless-stopped \\
  -p 22:2222 -p 80:8080 \\
  --cap-drop ALL --security-opt no-new-privileges \\
  --memory 512m --pids-limit 200 --log-opt max-size=10m \\
  --tmpfs /cowrie/cowrie-git/var/lib/cowrie/downloads:size=64m,uid=999,gid=999,mode=700 \\
  -e AETHERIS_URL=${window.location.origin} \\
  -e AETHERIS_KEY=${key} \\
  ${SENSOR_IMAGE}`;

interface AddSensorFormProps {
  place: Place;
  onPlace: (place: Place) => void;
  onCreated: (sensor: CreatedSensor) => void;
  /** Given when the user opened the form, which then takes focus. */
  onCancel?: () => void;
}

export function AddSensorForm({ place, onPlace, onCreated, onCancel }: AddSensorFormProps) {
  const id = useId();
  const [name, setName] = useState("");
  const create = api.sensor.create.useMutation({ onSuccess: onCreated });

  return (
    <Panel>
      <PanelHeader title="Where should the decoy go?" />
      <form
        className="flex flex-col gap-4 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ name, place });
        }}
      >
        <fieldset className="grid gap-2 md:grid-cols-3">
          <legend className="sr-only">Place</legend>
          {PLACE_KEYS.map((p) => (
            <label
              key={p}
              className="flex cursor-pointer gap-2.5 rounded-control border p-3 transition-[background-color,border-color] duration-150 hover:bg-surface-2 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input type="radio" name={`${id}-place`} value={p} checked={place === p} autoFocus={onCancel !== undefined && place === p} onChange={() => onPlace(p)} className="mt-0.5 size-4 shrink-0 accent-accent outline-none" />
              <span>
                <span className="block text-sm font-medium text-ink">{PLACES[p].label}</span>
                <span className="mt-0.5 block text-xs text-ink-muted">{PLACES[p].advice}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor={`${id}-name`}>Name</Label>
            <Input id={`${id}-name`} name="sensor-name" required maxLength={60} autoComplete="off" placeholder="edge-eu-1" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={create.isError || undefined} aria-describedby={create.isError ? `${id}-error` : undefined} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create sensor"}
            </Button>
            {onCancel && (
              <Button type="button" variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            )}
          </div>
        </div>
        {create.isError && (
          <p id={`${id}-error`} className="text-xs text-danger" role="alert">
            {create.error.message}
          </p>
        )}
      </form>
    </Panel>
  );
}

// The key is shown once, so the command must not appear off screen.
const focus = (el: HTMLElement | null) => el?.focus();

export function DeploySensor({ sensor, onDone }: { sensor: CreatedSensor; onDone: () => void }) {
  const command = deployCommand(sensor.key);
  return (
    <Panel className="border-accent">
      <PanelHeader title={`Start ${sensor.name}`} actions={<CopyButton text={command} label="Copy command" />} />
      <PanelBody className="flex flex-col gap-3">
        <p className="max-w-[70ch] text-sm text-ink-muted">
          Run this on a spare host with Docker. The key is shown only once, so copy the command before you leave this page.
        </p>
        <pre ref={focus} tabIndex={0} aria-label="Deploy command" className="overflow-x-auto rounded-control border bg-bg p-3 font-mono text-xs leading-relaxed text-ink">
          {command}
        </pre>
        <p className="max-w-[70ch] text-sm text-ink-muted">
          Port 22 must be free: move the host&apos;s own SSH server to another port first, and check you can still log in there. Use a host that holds nothing you care about.
        </p>
        <div>
          <Button variant="ghost" size="sm" onClick={onDone}>
            I have copied it
          </Button>
        </div>
      </PanelBody>
    </Panel>
  );
}
