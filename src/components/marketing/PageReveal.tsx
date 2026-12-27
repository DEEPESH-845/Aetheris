"use client";

import { useRef } from "react";
import { EASE, gsap, SplitText, useGSAP } from "@/lib/gsap";

/**
 * Motion for the flat marketing pages. Mark up the children:
 * `data-reveal-title` rises line by line, `data-reveal` follows it,
 * `data-reveal-group` staggers its children on enter, `data-draw` hairlines fill in sequence.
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
          const lines = group.querySelectorAll("[data-draw]");
          if (lines.length) {
            gsap.from(lines, { scaleX: 0, duration: 0.45, stagger: 0.45, delay: 0.3, ease: "power1.inOut", scrollTrigger });
          }
        });
      });
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
