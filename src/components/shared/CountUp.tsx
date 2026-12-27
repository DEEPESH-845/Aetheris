"use client";

import { useRef, useState } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap-core";

/** Integer that rolls to its new value. GSAP owns the text after mount, so React always renders the first value. */
export function CountUp({ value }: { value: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const [first] = useState(value);
  const shown = useRef({ n: value });

  useGSAP(
    () => {
      const write = () => {
        el.current!.textContent = String(Math.round(shown.current.n));
      };
      if (prefersReducedMotion()) {
        shown.current.n = value;
        write();
        return;
      }
      gsap.to(shown.current, { n: value, duration: 0.4, ease: "power2.out", overwrite: true, onUpdate: write });
    },
    { dependencies: [value] },
  );

  return <span ref={el}>{first}</span>;
}
