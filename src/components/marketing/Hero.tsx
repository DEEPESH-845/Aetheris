"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react";
import { analyzeSession, type DecoyEventView } from "@/lib/decoy-analysis";
import { EASE, gsap, ScrollSmoother, ScrollTrigger, SplitText, useGSAP } from "@/lib/gsap";
import { useReducedMotion } from "@/lib/use-media-query";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { SessionEvents, SessionTechniques } from "@/components/shared/SessionReport";
import { Button } from "@/components/ui/button";
import { OfficeStage } from "./office/OfficeStage";
import { PracticeTerminal } from "./PracticeTerminal";

type Phase = "look" | "inside" | "report";
type PracticeEvent = DecoyEventView & { id: string; ts: number };

// An address reserved for documentation, so it can never be a real person's.
const INTRUDER = "203.0.113.7";

const event = (kind: string, data: DecoyEventView["data"] = {}): PracticeEvent => ({ id: crypto.randomUUID(), ts: Date.now(), kind, data });

const ENTER = "transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0";
const TITLE = "text-display leading-[1.02] font-semibold tracking-[-0.02em] text-ink outline-none";
const LEAD = "max-w-[42ch] text-[17px] leading-relaxed text-ink-muted";

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<Phase>("look");
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("look");
  const [events, setEvents] = useState<PracticeEvent[]>([]);
  const commands = events.filter((e) => e.kind === "command").length;
  const techniques = useMemo(() => analyzeSession(INTRUDER, events).techniques, [events]);

  const breakIn = () => {
    setEvents([event("connect"), event("login_success", { username: "root", password: "123456" })]);
    setPhase("inside");
  };
  const report = () => {
    setEvents((all) => [...all, event("disconnect")]);
    setPhase("report");
  };

  // Each step replaces the one before, so start it at the top and tell screen readers where they are.
  useEffect(() => {
    if (shown.current === phase) return;
    shown.current = phase;
    const smoother = ScrollSmoother.get();
    if (smoother) smoother.scrollTo(0, true);
    else window.scrollTo({ top: 0 });
    ScrollTrigger.refresh();
    if (!section.current!.contains(document.activeElement)) heading.current?.focus({ preventScroll: true });
  }, [phase]);

  useGSAP(
    () => {
      if (reduce !== false || phase !== "look") return;
      SplitText.create("[data-hero-title]", {
        type: "lines",
        mask: "lines",
        linesClass: "hero-line",
        autoSplit: true,
        onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.1, stagger: 0.09, ease: EASE }),
      });
      gsap.from("[data-hero-intro] > *", { y: 18, autoAlpha: 0, duration: 0.9, stagger: 0.08, ease: EASE, delay: 0.35 });
    },
    { scope: section, dependencies: [reduce, phase], revertOnUpdate: true },
  );

  // Created once: the copy wrapper stays mounted while the steps inside it change.
  useGSAP(
    () => {
      if (reduce !== false) return;
      gsap.to("[data-hero-copy]", {
        y: -60,
        autoAlpha: 0,
        ease: "none",
        scrollTrigger: { trigger: section.current, start: "bottom 60%", end: "bottom 15%", scrub: true },
      });
    },
    { scope: section, dependencies: [reduce], revertOnUpdate: true },
  );

  return (
    <section ref={section} data-hero data-phase={phase} className="relative mx-auto flex max-w-[1200px] flex-col-reverse px-6 lg:block lg:min-h-[calc(100dvh-4rem)]">
      <OfficeStage
        view={phase === "look" ? "overview" : phase === "inside" ? "decoy" : "report"}
        recorded={commands}
        onDecoyClick={phase === "look" ? breakIn : undefined}
        className="relative -mx-6 mb-8 aspect-[4/3] lg:absolute lg:inset-y-0 lg:my-auto lg:right-[max(-6rem,calc(50%-50vw+10px))] lg:left-[40%] lg:mx-0 lg:mb-0 lg:aspect-auto lg:h-[min(calc(100dvh-4rem),52rem)] lg:[mask-image:linear-gradient(to_right,transparent,black_16%,black_90%,transparent)]"
      />

      <div data-hero-copy className="pointer-events-none relative flex flex-col justify-center lg:min-h-[calc(100dvh-4rem)] [&>*]:pointer-events-auto">
        {phase === "look" && (
          <div key="look" data-hero-intro className="flex flex-col items-start gap-6 pt-12 pb-8 lg:max-w-[23rem] lg:py-10 xl:max-w-[30rem]">
            <h1 ref={heading} data-hero-title className={`${TITLE} text-[clamp(2.4rem,3.8vw,3.4rem)]`}>
              Attackers break in.
              <br />
              They land in a decoy.
            </h1>
            <p className={LEAD}>
              One of these servers is a trap. It looks worth breaking into, records everyone who tries, and alerts you. Try it from the attacker&apos;s side.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={breakIn}>
                Break into the decoy
              </Button>
              <Button size="lg" variant="ghost" className="max-sm:-ml-4" render={<Link href="/dashboard/sensors" />}>
                Set up a sensor
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {phase === "inside" && (
          <div key="inside" className={`flex flex-col items-start gap-5 pt-10 pb-8 lg:max-w-[30rem] lg:py-10 ${ENTER}`}>
            <h1 ref={heading} tabIndex={-1} className={`${TITLE} text-[clamp(2rem,3.6vw,2.75rem)]`}>
              You are the attacker now.
            </h1>
            <p className={LEAD}>You guessed a weak password and you are in as root. Look around. To an attacker, this is an ordinary server.</p>
            <PracticeTerminal onCommand={(input) => setEvents((all) => [...all, event("command", { input })])} onExit={report} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <Button size="lg" onClick={report} disabled={commands === 0}>
                See what your team sees
              </Button>
              <p className="text-sm text-ink-muted">A practice server. What you type stays on this page.</p>
            </div>
          </div>
        )}

        {phase === "report" && (
          <div key="report" className={`grid items-end gap-6 pt-10 pb-10 lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-10 ${ENTER}`}>
            <div className="flex flex-col items-start gap-5">
              <h1 ref={heading} tabIndex={-1} className={`${TITLE} text-[clamp(2rem,3.6vw,2.75rem)]`}>
                This is what your team sees.
              </h1>
              <p className={LEAD}>The login set off an alert. Every command after it was recorded and matched to known attacker techniques.</p>
              <Panel className="w-full">
                <PanelHeader title="Login on decoy web-01" actions={<span className="text-xs text-ink-muted">Example alert</span>} />
                <PanelBody className="text-sm text-ink">Someone logged in to decoy web-01 from {INTRUDER} over SSH.</PanelBody>
              </Panel>
              <Panel className="w-full">
                <PanelHeader title="MITRE ATT&CK techniques" />
                <PanelBody padded={false} className="max-h-60 overflow-y-auto" tabIndex={0} role="region" aria-label="Techniques in your session">
                  <SessionTechniques techniques={techniques} />
                </PanelBody>
              </Panel>
              <div className="flex flex-wrap gap-3">
                <Button size="lg" render={<Link href="/dashboard/sensors" />}>
                  Set up a sensor
                  <ArrowRight aria-hidden="true" />
                </Button>
                <Button size="lg" variant="ghost" onClick={breakIn}>
                  Break in again
                </Button>
              </div>
            </div>
            <Panel className="w-full lg:ml-auto lg:max-w-[34rem]">
              <PanelHeader title="What you did" />
              <PanelBody padded={false} className="max-h-64 overflow-y-auto" tabIndex={0} role="region" aria-label="Recorded events">
                <SessionEvents events={events} />
              </PanelBody>
            </Panel>
          </div>
        )}
      </div>
    </section>
  );
}
