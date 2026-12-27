"use client";

import { EASE, gsap, useGSAP } from "./gsap-core";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, ScrollSmoother, SplitText);

// Dev only: lets Playwright drive the smoother and read triggers in E2E checks.
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
  Object.assign(window, { gsap, ScrollTrigger, ScrollSmoother });
}

export { EASE, gsap, ScrollTrigger, ScrollSmoother, SplitText, useGSAP };
