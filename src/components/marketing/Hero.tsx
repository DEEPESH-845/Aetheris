"use client";

import { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react";
import { useReducedMotion } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EASE, gsap, ScrollTrigger, SplitText, useGSAP } from "@/lib/gsap";
import tall from "./assets/door-tall.webp";
import wide from "./assets/door-wide.webp";
import { doorState } from "./door/door-state";
import { Practice } from "./Practice";
import { Stage } from "./Stage";

const DoorCanvas = dynamic(() => import("./door/DoorCanvas"), { ssr: false });
const redraw = () => doorState.invalidate();
/** Through the door and facing the servers, before the room has gone fully dark. */
const INSIDE = 0.86;

/** One door in a wall of locked ones opens for the intruder. Visitors follow by scrolling, or go in and try it themselves. */
export function Hero() {
  const section = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const showStill = useCallback(() => setFailed(true), []);
  const open = useCallback(() => setReady(true), []);
  const [practising, setPractising] = useState(false);
  const entry = useRef(0);
  const live = reduce === false && !failed;

  const goIn = () => {
    // Removing the pin resets the flight, so remember where the scroll left it.
    entry.current = doorState.scroll;
    setPractising(true);
  };

  // Headline lines rise out of their masks, then body and actions.
  useGSAP(
    () => {
      if (reduce !== false || practising) return;
      SplitText.create("[data-hero-title]", {
        type: "lines",
        mask: "lines",
        linesClass: "hero-line",
        autoSplit: true,
        onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.1, stagger: 0.09, ease: EASE }),
      });
      gsap.from("[data-hero-copy] > *", { y: 18, autoAlpha: 0, duration: 0.9, stagger: 0.08, ease: EASE, delay: 0.35 });
    },
    { scope: section, dependencies: [reduce, practising], revertOnUpdate: true },
  );

  // The scroll flies the camera through the door.
  useGSAP(
    () => {
      if (!live) return;
      if (practising) {
        gsap.fromTo(doorState, { scroll: entry.current }, { scroll: INSIDE, duration: 1.8, ease: "power2.inOut", onUpdate: redraw });
        return;
      }
      gsap
        .timeline({
          scrollTrigger: { trigger: section.current, start: "top top", end: "+=130%", pin: true, scrub: 0.6, anticipatePin: 1 },
        })
        .fromTo(doorState, { scroll: 0 }, { scroll: 1, duration: 1, ease: "none", onUpdate: redraw }, 0)
        .to("[data-hero-layer]", { y: -60, autoAlpha: 0, duration: 0.24, ease: "power1.in" }, 0.02);
      // Without the pin, everything below sits higher.
      return () => ScrollTrigger.refresh();
    },
    { scope: section, dependencies: [live, practising], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (!live || !ready) return;
      gsap.fromTo(doorState, { intro: 0 }, { intro: 1, duration: 4.2, delay: 0.4, ease: "none", onUpdate: redraw });

      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (hover: hover)", () => {
        const x = gsap.quickTo(doorState, "leanX", { duration: 1, ease: "power3", onUpdate: redraw });
        const y = gsap.quickTo(doorState, "leanY", { duration: 1, ease: "power3", onUpdate: redraw });
        const onMove = (e: PointerEvent) => {
          x((e.clientX / window.innerWidth - 0.5) * 0.7);
          y((0.5 - e.clientY / window.innerHeight) * 0.3);
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        return () => window.removeEventListener("pointermove", onMove);
      });
    },
    { dependencies: [live, ready], revertOnUpdate: true },
  );

  return (
    <section ref={section} data-hero className="relative isolate -mt-16 min-h-dvh overflow-hidden bg-bg">
      {/* The practice can be taller than the screen, and the scene must not stretch with it. */}
      <div className={cn("absolute inset-x-0 top-0 -z-10", practising ? "h-dvh" : "h-full")}>
        {live && <Stage scene={DoorCanvas} onError={showStill} onReady={open} />}
        {(reduce || failed) && (
          <picture>
            <source media="(min-width: 1024px), (min-aspect-ratio: 6/5)" srcSet={wide.src} />
            <img src={tall.src} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          </picture>
        )}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-t from-bg to-bg/0" />
        {practising ? (
          <div key="practice" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-bg/75 transition-opacity duration-700 starting:opacity-0 lg:bg-bg/55" />
        ) : (
          <div
            key="look"
            data-hero-layer
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-bg/80 via-bg/50 via-45% to-bg/0 to-60% lg:story-shade landscape:story-shade"
          />
        )}
      </div>

      {practising ? (
        <Practice />
      ) : (
        <div
          data-hero-layer
          className="mx-auto flex min-h-dvh max-w-[1200px] flex-col justify-start px-6 pt-28 pb-20 sm:pt-32 lg:justify-center lg:pt-16"
        >
          <div data-hero-copy className="flex flex-col items-start gap-6 lg:max-w-[44rem]">
            <h1
              data-hero-title
              className="text-display text-[clamp(2.5rem,5.2vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.02em] text-ink"
            >
              Attackers break in.
              <br />
              They land in a decoy.
            </h1>
            <p className="max-w-[46ch] text-[17px] leading-relaxed text-ink-muted">
              Run one container on a spare host. It looks like a server worth breaking into, records everyone who tries, and alerts you.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" render={<Link href="/dashboard/sensors" />}>
                Set up a sensor
                <ArrowRight aria-hidden="true" />
              </Button>
              <Button size="lg" variant="ghost" onClick={goIn}>
                Break in yourself
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
