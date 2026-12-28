import type { Metadata } from "next";
import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { PageReveal } from "@/components/marketing/PageReveal";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "How it works",
  description: "What an Aetheris sensor runs, what it sends, and how the data is stored.",
};

const PLANES = [
  { name: "Your host", parts: ["One container", "SSH decoy (Cowrie)", "Web login decoy"] },
  { name: "Ingest", parts: ["Outbound HTTPS", "One key per sensor", "Batches, with retry"] },
  { name: "Storage", parts: ["PostgreSQL", "Scoped to your team", "Deleted on schedule"] },
  { name: "Dashboard", parts: ["Session timeline", "ATT&CK techniques", "Email and Slack alerts"] },
];

const CAPABILITIES = [
  { term: "The sensor calls us", detail: "It sends events out over HTTPS. Aetheris never connects to your host and has no way to run commands on it." },
  { term: "Keys you can revoke", detail: "A key only allows one sensor to send events. We store its hash, show it once, and it stops working when you remove the sensor." },
  { term: "Short outages are covered", detail: "If Aetheris is unreachable, the sensor keeps up to 20,000 events in memory and resends them. Restarting the container loses that queue." },
  { term: "No tunnel into your network", detail: "SSH port forwarding is off. The container runs without root, without Linux capabilities, and with memory and process limits." },
  { term: "The same input gives the same answer", detail: "Techniques are matched by fixed rules, and each one shows the command that triggered it." },
  { term: "Planned, not available yet", detail: "Moving a live attacker from a production host into a decoy, and written summaries of each session." },
];

export default function ArchitecturePage() {
  return (
    <PageReveal>
      <section className="mx-auto max-w-[1200px] px-6 pt-20 pb-16">
        <div className="max-w-[60ch]">
          <h1 data-reveal-title className="text-display text-[clamp(2.25rem,4.4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-ink">
            How Aetheris works
          </h1>
          <p data-reveal className="mt-6 text-[17px] leading-relaxed text-ink-muted">
            You run a decoy on a host you control. It records what visitors do and sends it to your dashboard. The dashboard also has a simulator, which is always labelled and never mixed with your data.
          </p>
          <div data-reveal className="mt-8">
            <Button size="lg" render={<Link href="/dashboard/sensors" />}>
              Set up a sensor
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 pb-[clamp(4rem,8vw,7rem)]" aria-labelledby="planes">
        <h2 id="planes" className="sr-only">Platform planes</h2>
        <ol data-reveal-group className="grid gap-px overflow-hidden rounded-panel border bg-border md:grid-cols-4">
          {PLANES.map((plane, i) => (
            <li key={plane.name} className="relative flex flex-col gap-4 bg-surface p-6 transition-[background-color] duration-150 hover:bg-surface-2">
              <span data-draw aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 origin-left bg-accent" />
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">{plane.name}</span>
                {i < PLANES.length - 1 && (
                  <CaretRight size={14} className="hidden text-ink-subtle md:block" aria-hidden="true" />
                )}
              </div>
              <ul className="flex flex-col gap-1.5 font-mono text-sm text-ink-muted">
                {plane.parts.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t bg-surface/40">
        <div className="mx-auto max-w-[1200px] px-6 py-[clamp(4rem,8vw,7rem)]">
          <h2 className="text-display text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.015em] text-ink">
            Design choices
          </h2>
          <dl data-reveal-group className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {CAPABILITIES.map((c) => (
              <div key={c.term} className="border-t pt-5">
                <dt className="text-base font-medium text-ink">{c.term}</dt>
                <dd className="mt-2 max-w-[55ch] text-base text-ink-muted">{c.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </PageReveal>
  );
}
