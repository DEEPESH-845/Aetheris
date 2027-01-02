"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react";
import { analyzeSession, type DecoyEventView } from "@/lib/decoy-analysis";
import { ScrollSmoother, ScrollTrigger } from "@/lib/gsap";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { SessionEvents, SessionTechniques } from "@/components/shared/SessionReport";
import { Button } from "@/components/ui/button";
import { PracticeTerminal } from "./PracticeTerminal";

type PracticeEvent = DecoyEventView & { id: string; ts: number };

// An address reserved for documentation, so it can never be a real person's.
const INTRUDER = "203.0.113.7";

const event = (kind: string, data: DecoyEventView["data"] = {}): PracticeEvent => ({ id: crypto.randomUUID(), ts: Date.now(), kind, data });
const login = () => [event("connect"), event("login_success", { username: "root", password: "123456" })];

const ENTER = "transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0";
const TITLE = "text-display text-[clamp(2rem,3.6vw,2.75rem)] leading-[1.02] font-semibold tracking-[-0.02em] text-ink outline-none";
const LEAD = "max-w-[46ch] text-[17px] leading-relaxed text-ink-muted";

/** The visitor is the intruder: a scripted shell, then the report the real rules make of what they typed. */
export function Practice() {
  const [events, setEvents] = useState(login);
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const commands = events.filter((e) => e.kind === "command").length;
  const techniques = useMemo(() => analyzeSession(INTRUDER, events).techniques, [events]);

  const finish = () => {
    setEvents((all) => [...all, event("disconnect")]);
    setDone(true);
  };
  const restart = () => {
    setEvents(login());
    setDone(false);
  };

  // Each step replaces the one before: start it at the top and tell screen readers where they are.
  useEffect(() => {
    const smoother = ScrollSmoother.get();
    if (smoother) smoother.scrollTo(0);
    else window.scrollTo({ top: 0 });
    ScrollTrigger.refresh();
    // With a mouse the terminal has already taken the focus.
    if (!root.current!.contains(document.activeElement)) title.current!.focus({ preventScroll: true });
  }, [done]);

  return (
    <div ref={root} data-practice={done ? "report" : "inside"} className="mx-auto flex min-h-dvh max-w-[1200px] flex-col justify-center px-6 pt-24 pb-16">
      {done ? (
        <div key="report" className={`grid grid-cols-1 items-start gap-6 lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-10 ${ENTER}`}>
          <div className="flex min-w-0 flex-col items-start gap-5">
            <h1 ref={title} tabIndex={-1} className={TITLE}>
              This is what your team sees.
            </h1>
            <p className={LEAD}>The login set off an alert. Every command after it was recorded and matched to known attacker techniques.</p>
            <Panel className="w-full">
              <PanelHeader title="Login on decoy web-01" actions={<span className="text-xs text-ink-muted">Example alert</span>} />
              <PanelBody className="text-sm text-ink">Someone logged in to decoy web-01 from {INTRUDER} over SSH.</PanelBody>
            </Panel>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" render={<Link href="/dashboard" />}>
                Set up a sensor
                <ArrowRight aria-hidden="true" />
              </Button>
              <Button size="lg" variant="ghost" onClick={restart}>
                Break in again
              </Button>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <Panel>
              <PanelHeader title="What you did" />
              <PanelBody padded={false} className="max-h-64 overflow-y-auto" tabIndex={0} role="region" aria-label="Recorded events">
                <SessionEvents events={events} />
              </PanelBody>
            </Panel>
            <Panel>
              <PanelHeader title="MITRE ATT&CK techniques" />
              <PanelBody padded={false} className="max-h-60 overflow-y-auto" tabIndex={0} role="region" aria-label="Techniques in your session">
                <SessionTechniques techniques={techniques} />
              </PanelBody>
            </Panel>
          </div>
        </div>
      ) : (
        <div key="inside" className={`flex flex-col items-start gap-5 lg:max-w-[34rem] ${ENTER}`}>
          <h1 ref={title} tabIndex={-1} className={TITLE}>
            You are the attacker now.
          </h1>
          <p className={LEAD}>You guessed a weak password and you are in as root. Look around. To an attacker, this is an ordinary server.</p>
          <PracticeTerminal onCommand={(input) => setEvents((all) => [...all, event("command", { input })])} onExit={finish} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button size="lg" onClick={finish} disabled={commands === 0}>
              See what your team sees
            </Button>
            <p className="text-sm text-ink-muted">A practice server. What you type stays on this page.</p>
          </div>
        </div>
      )}
    </div>
  );
}
