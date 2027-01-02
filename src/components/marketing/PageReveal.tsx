"use client";

import { useRef } from "react";
import { EASE, gsap, SplitText, useGSAP } from "@/lib/gsap";

/**
 * Motion for the flat marketing pages. Mark up the children:
 * `data-reveal-title` rises line by line, `data-reveal` follows it,
 * `data-reveal-group` staggers its children on enter, `data-rail` fills downward with the scroll.
 */
export function PageReveal({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        SplitText.create("[data-reveal-title]", {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 0.8, stagger: 0.06, ease: EASE }),
        });
        gsap.from("[data-reveal]", { y: 18, autoAlpha: 0, duration: 0.6, stagger: 0.06, delay: 0.15, ease: EASE });

        gsap.utils.toArray<HTMLElement>("[data-reveal-group]").forEach((group) => {
          const scrollTrigger = { trigger: group, start: "top 88%", once: true };
          gsap.from(group.children, { y: 24, autoAlpha: 0, duration: 0.6, stagger: 0.06, ease: EASE, scrollTrigger });
        });

        gsap.utils.toArray<HTMLElement>("[data-rail]").forEach((rail) => {
          gsap.from(rail, {
            scaleY: 0,
            ease: "none",
            scrollTrigger: { trigger: rail.parentElement, start: "clamp(top 60%)", end: "clamp(bottom 60%)", scrub: 0.4 },
          });
        });
      });
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
