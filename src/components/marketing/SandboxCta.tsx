"use client";

import { useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EASE, gsap, useGSAP } from "@/lib/gsap";
import model from "./assets/model.webp";
import modelFrames from "./assets/model-frames.webp";
import { Sequence } from "./Sequence";

export function SandboxCta() {
  const section = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-cta] > *", {
          y: 24,
          autoAlpha: 0,
          duration: 1,
          stagger: 0.08,
          ease: EASE,
          scrollTrigger: { trigger: section.current, start: "top 70%", once: true },
        });
      });
    },
    { scope: section },
  );

  return (
    <section ref={section} className="border-t">
      <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-6 py-[clamp(4rem,8vw,7rem)] lg:grid-cols-[5fr_7fr]">
        <div data-cta className="flex flex-col items-start gap-6">
          <h2 className="text-display max-w-[18ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-ink">
            Try a simulated attack first
          </h2>
          <p className="max-w-[46ch] text-[17px] leading-relaxed text-ink-muted">
            A scale model of a network, with six attack patterns to run on it. You do not need a sensor.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" render={<Link href="/dashboard/sandbox" />}>
              Open the sandbox lab
            </Button>
            <Button size="lg" variant="ghost" render={<Link href="/sandbox" />}>
              See the attack patterns
            </Button>
          </div>
        </div>
        <Sequence image={model} frames={modelFrames} className="order-first lg:order-none" />
      </div>
    </section>
  );
}
