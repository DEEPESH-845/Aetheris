"use client";

import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

// Core only: the dashboard imports this file so it does not ship the scroll and text plugins.
gsap.registerPlugin(useGSAP);

/** Matches DESIGN.md `--ease-out-expo`. */
export const EASE = "expo.out";

/** For one-off tweens; use `gsap.matchMedia()` for anything longer lived. */
export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export { gsap, useGSAP };
