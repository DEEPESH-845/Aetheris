"use client";

import { useState } from "react";
import type { StaticImageData } from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "@phosphor-icons/react";
import { SignInButton, useAuth } from "@clerk/nextjs";
import free from "@/components/marketing/assets/plan-free.webp";
import freeFrames from "@/components/marketing/assets/plan-free-frames.webp";
import starter from "@/components/marketing/assets/plan-starter.webp";
import starterFrames from "@/components/marketing/assets/plan-starter-frames.webp";
import pro from "@/components/marketing/assets/plan-pro.webp";
import proFrames from "@/components/marketing/assets/plan-pro-frames.webp";
import business from "@/components/marketing/assets/plan-business.webp";
import businessFrames from "@/components/marketing/assets/plan-business-frames.webp";
import { PageReveal } from "@/components/marketing/PageReveal";
import { Sequence } from "@/components/marketing/Sequence";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { PLAN_LIMITS } from "@/lib/plan-limits";
import { CONTACT_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

type PlanId = "FREE" | "STARTER" | "PRO" | "BUSINESS";

const features = (id: PlanId) => {
  const { sensors, eventsPerSensorPerDay, members, retentionDays } = PLAN_LIMITS[id];
  return [
    sensors === 1 ? "1 sensor" : `${sensors} sensors`,
    `${formatNumber(eventsPerSensorPerDay)} events per sensor per day`,
    `${retentionDays} days of session history`,
    `${members} team members`,
    "Email and Slack alerts",
  ];
};

const plans: { id: PlanId; image: StaticImageData; frames: StaticImageData; name: string; price: string; period: string; description: string; cta: string; recommended?: boolean }[] = [
  { id: "FREE", image: free, frames: freeFrames, name: "Free", price: "$0", period: "forever", description: "One decoy, to see who comes knocking.", cta: "Get started" },
  { id: "STARTER", image: starter, frames: starterFrames, name: "Starter", price: "$29", period: "per month", description: "A decoy on each of a few networks.", cta: "Start free trial" },
  { id: "PRO", image: pro, frames: proFrames, name: "Pro", price: "$99", period: "per month", description: "For teams that review sessions together.", cta: "Start free trial", recommended: true },
  { id: "BUSINESS", image: business, frames: businessFrames, name: "Business", price: "$299", period: "per month", description: "Many sites, with a year of history.", cta: "Start free trial" },
];

export default function PricingPage() {
  const { isSignedIn } = useAuth();
  const billingEnabled = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout(planId: PlanId) {
    if (planId === "FREE") {
      router.push("/dashboard");
      return;
    }
    if (!isSignedIn) return;
    setLoadingPlan(planId);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planId, interval: "monthly" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start checkout. Try again.");
      if (data.url) window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout. Try again.");
      setLoadingPlan(null);
    }
  }

  function PlanButton({ plan }: { plan: (typeof plans)[number] }) {
    const variant = plan.recommended ? "primary" : "secondary";
    if (plan.id === "FREE") {
      return (
        <Button variant={variant} className="w-full" render={<Link href="/dashboard" />}>
          {plan.cta}
        </Button>
      );
    }
    if (!billingEnabled) {
      return (
        <Button variant={variant} className="w-full" render={<a href={CONTACT_URL} rel="noreferrer" target="_blank" />}>
          Contact us
        </Button>
      );
    }
    if (!isSignedIn) {
      return (
        <SignInButton mode="modal" forceRedirectUrl="/pricing">
          <Button variant={variant} className="w-full">
            {plan.cta}
          </Button>
        </SignInButton>
      );
    }
    const loading = loadingPlan === plan.id;
    return (
      <Button variant={variant} className="w-full" onClick={() => handleCheckout(plan.id)} disabled={loadingPlan !== null}>
        {loading ? "Redirecting…" : plan.cta}
      </Button>
    );
  }

  return (
    <PageReveal>
    <section className="mx-auto max-w-[1200px] px-6 pt-20 pb-[clamp(4rem,8vw,7rem)]">
      <div className="max-w-[60ch]">
        <h1 data-reveal-title className="text-display text-[clamp(2.25rem,4.4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-ink">
          Pricing
        </h1>
        <p data-reveal className="mt-6 text-[17px] leading-relaxed text-ink-muted">
          {billingEnabled ? "Start free. Every paid plan includes a 14-day trial." : "Start free. Online payment is not open yet, so contact us for a paid plan."}
        </p>
      </div>

      {error && (
        <div role="alert" className="mt-8 rounded-panel border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
          <Button variant="ghost" size="sm" className="ml-3" onClick={() => setError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      <ul data-reveal-group className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className={cn("flex flex-col rounded-panel border bg-surface p-6 transition-[background-color,border-color] duration-150 hover:bg-surface-2", plan.recommended ? "border-accent" : "hover:border-border-strong")}
          >
            {/* One lit decoy for each sensor in the plan, on a floor with room for fifty. */}
            <Sequence image={plan.image} frames={plan.frames} mode="play" className="-mx-2 -mt-5 mb-1" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-medium text-ink">{plan.name}</h2>
              {plan.recommended && <Badge variant="accent">Recommended</Badge>}
            </div>
            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl text-ink">{plan.price}</span>
              <span className="text-sm text-ink-subtle">{plan.period}</span>
            </div>
            <p className="mt-3 min-h-10 text-sm text-ink-muted">{plan.description}</p>
            <ul className="mt-6 flex flex-col gap-2 border-t pt-6">
              {features(plan.id).map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-ink-muted">
                  <Check size={16} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              <PlanButton plan={plan} />
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-12 flex flex-col gap-4 border-t pt-8 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-medium text-ink">Enterprise</h2>
          <p className="mt-1 max-w-[55ch] text-sm text-ink-muted">
            More sensors, events or history than Business includes. Tell us what you need.
          </p>
        </div>
        <Button variant="secondary" render={<a href={CONTACT_URL} rel="noreferrer" target="_blank" />}>
          Contact us
        </Button>
      </div>
    </section>
    </PageReveal>
  );
}
