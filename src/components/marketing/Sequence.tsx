"use client";

import { useRef } from "react";
import type { StaticImageData } from "next/image";
import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { useReducedMotion } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { Illustration } from "./Illustration";
import { frameRect, LAST_FRAME } from "./sequence-frames";

/** Past this wait a visitor has already seen the finished still, so replaying it would look like a glitch. */
const LATE_MS = 1500;

/**
 * A Blender animation. `scrub` ties it to the scroll; `play` runs it once on enter, for
 * illustrations that are on screen before any scrolling. The still shows the finished state,
 * and stays for reduced motion, before the frames arrive, and if they never do.
 */
export function Sequence({
  image,
  frames,
  mode = "scrub",
  className,
}: {
  image: StaticImageData;
  frames: StaticImageData;
  mode?: "scrub" | "play";
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Known only after hydration, which also puts these triggers after the smoother: see SmoothScroll.
  const reduce = useReducedMotion();

  useGSAP(
    () => {
      if (reduce !== false) return;
      const trigger = root.current!;
      const surface = canvas.current!;
      const ctx = surface.getContext("2d");
      if (!ctx) return;

      const state = { frame: 0 };
      let sheet: HTMLImageElement | null = null;
      let wanted = false;
      let entered = 0;
      let drawn = -1;

      const draw = () => {
        const frame = Math.round(state.frame);
        if (!sheet || frame === drawn) return;
        const { x, y, w, h } = frameRect(frame, sheet.naturalWidth, sheet.naturalHeight);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(sheet, x, y, w, h, 0, 0, w, h);
        drawn = frame;
      };

      const tween = gsap.to(state, {
        frame: LAST_FRAME,
        onUpdate: draw,
        ...(mode === "scrub"
          ? { ease: "none", scrollTrigger: { trigger, start: "clamp(top 85%)", end: "clamp(center 42%)", scrub: 0.4 } }
          : { ease: "power1.inOut", duration: 1.8, paused: true }),
      });
      const play = () => {
        if (mode === "play" && sheet && entered) tween.play();
      };

      const show = (live: boolean) => trigger.toggleAttribute("data-live", live);
      const load = () => {
        wanted = true;
        const img = new Image();
        img.src = frames.src;
        img.decode().then(
          () => {
            if (!wanted || sheet) return;
            if (mode === "play" && entered && performance.now() - entered > LATE_MS) return;
            sheet = img;
            const { w, h } = frameRect(0, img.naturalWidth, img.naturalHeight);
            surface.width = w;
            surface.height = h;
            drawn = -1;
            draw();
            show(true);
            play();
          },
          () => {
            // The finished still is already on screen, which is the fallback.
          },
        );
      };
      // A decoded sheet takes tens of megabytes, so only those near the viewport are kept.
      const release = () => {
        wanted = false;
        sheet = null;
        show(false);
      };

      ScrollTrigger.create({
        trigger,
        start: "top bottom+=100%",
        end: "bottom top-=100%",
        onToggle: (self) => (self.isActive ? load() : release()),
      });
      if (mode === "play") {
        ScrollTrigger.create({
          trigger,
          start: "top 90%", // not clamped: a start of exactly 0 would not count as entered until the first scroll
          once: true,
          onEnter: () => {
            entered = performance.now();
            play();
          },
        });
      }
      return release;
    },
    { scope: root, dependencies: [reduce, frames.src, mode], revertOnUpdate: true },
  );

  return (
    <div ref={root} className={cn("group/seq relative", className)}>
      <Illustration image={image} className="h-auto w-full group-data-live/seq:invisible" />
      <canvas ref={canvas} aria-hidden="true" className="invisible absolute inset-0 size-full group-data-live/seq:visible" />
    </div>
  );
}
