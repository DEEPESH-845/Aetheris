"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CaretRight, SidebarSimple } from "@phosphor-icons/react";
import { useSimulationStore } from "@/store/useSimulationStore";
import { BrandMark } from "@/components/shared/BrandMark";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EASE, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap-core";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, SIMULATION, isActiveRoute, isSimulatedRoute, threatTone } from "@/lib/nav";

interface SidebarNavProps {
  collapsed?: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  className?: string;
}

export function SidebarNav({ collapsed = false, onToggle, onNavigate, className }: SidebarNavProps) {
  const pathname = usePathname();
  const globalThreatScore = useSimulationStore((s) => s.globalThreatScore);
  const tone = threatTone(globalThreatScore);

  // Folded unless the user is on one of its pages or opened it, so real pages come first.
  const [unfolded, setUnfolded] = useState<boolean | null>(null);
  const showSimulation = collapsed || (unfolded ?? isSimulatedRoute(pathname));

  const nav = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);

  // One selection marker that slides between items instead of blinking from row to row.
  useGSAP(
    () => {
      const link = nav.current!.querySelector<HTMLElement>('ul:not([hidden]) [aria-current="page"]');
      if (!link) {
        gsap.set(indicator.current, { autoAlpha: 0 });
        return;
      }
      const placed = Number(gsap.getProperty(indicator.current, "opacity")) > 0;
      gsap.to(indicator.current, {
        y: link.offsetTop,
        autoAlpha: 1,
        duration: placed && !prefersReducedMotion() ? 0.25 : 0,
        ease: EASE,
        overwrite: true,
      });
    },
    { dependencies: [pathname, collapsed, showSimulation] },
  );

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-r bg-surface transition-[width] duration-250 ease-out-expo",
        collapsed ? "w-14" : "w-60",
        className,
      )}
    >
      <div className={cn("flex h-[52px] shrink-0 items-center border-b", collapsed ? "justify-center" : "justify-between pr-2 pl-4")}>
        {!collapsed && (
          <Link href="/dashboard" className="flex rounded-control focus-visible:outline-2" aria-label="Aetheris home">
            <BrandMark />
          </Link>
        )}
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-8 items-center justify-center rounded-control text-ink-subtle transition-[background-color,color] hover:bg-surface-2 hover:text-ink"
          >
            <SidebarSimple size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      <nav ref={nav} aria-label="Primary" className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2 py-3">
        <span
          ref={indicator}
          aria-hidden="true"
          className="absolute inset-x-2 top-0 h-8 rounded-control bg-surface-2 opacity-0 before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent"
        />
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed &&
              (group.label === SIMULATION ? (
                <button
                  type="button"
                  aria-expanded={showSimulation}
                  onClick={() => setUnfolded(!showSimulation)}
                  className="mb-1 flex h-7 w-full items-center justify-between rounded-control px-2 text-xs font-medium text-ink-subtle transition-[background-color,color] duration-150 hover:bg-surface-2/60 hover:text-ink"
                >
                  {group.label}
                  <CaretRight size={12} aria-hidden="true" className={cn("transition-transform duration-150", showSimulation && "rotate-90")} />
                </button>
              ) : (
                <p className="mb-1 px-2 text-xs font-medium text-ink-subtle">{group.label}</p>
              ))}
            <ul className="flex flex-col gap-0.5" hidden={group.label === SIMULATION && !showSimulation}>
              {group.items.map((item) => {
                const active = isActiveRoute(pathname, item.href);
                const link = (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-8 items-center gap-2.5 rounded-control px-2 text-sm transition-[background-color,color] duration-150",
                      active
                        ? "text-ink"
                        : "text-ink-muted hover:bg-surface-2/60 hover:text-ink",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    <item.icon size={16} aria-hidden="true" className="shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
                return (
                  <li key={item.href}>
                    {collapsed ? (
                      <Tooltip>
                        <TooltipTrigger render={link} />
                        <TooltipContent side="right">{item.label}</TooltipContent>
                      </Tooltip>
                    ) : (
                      link
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && isSimulatedRoute(pathname) && (
        <div className="shrink-0 border-t p-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">Simulated threat score</span>
              <span
                className={cn(
                  "font-mono tabular-nums",
                  tone === "danger" ? "text-danger" : tone === "accent" ? "text-accent" : "text-success",
                )}
              >
                {globalThreatScore}
                <span className="text-ink-subtle">/100</span>
              </span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
              <div
                className={cn(
                  "h-full transition-[width] duration-500",
                  tone === "danger" ? "bg-danger" : tone === "accent" ? "bg-accent" : "bg-success",
                )}
                style={{ width: `${globalThreatScore}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
