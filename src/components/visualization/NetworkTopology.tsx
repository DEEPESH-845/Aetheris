"use client";

import { useMemo, useRef } from "react";
import { HardDrives, Database, Cloud, ShieldCheck, Laptop, type Icon } from "@phosphor-icons/react";
import { useSimulationStore, type NetworkNode, type Threat } from "@/store/useSimulationStore";
import { gsap, useGSAP } from "@/lib/gsap-core";
import { cn } from "@/lib/utils";

const nodeIcons: Record<NetworkNode["type"], Icon> = {
  server: HardDrives,
  database: Database,
  cloud: Cloud,
  firewall: ShieldCheck,
  endpoint: Laptop,
};

// Fixed layout: production on the left, deception twins grouped on the right.
const nodePositions: Record<string, { x: number; y: number }> = {
  "fw-1": { x: 12, y: 50 },
  "web-cluster-1": { x: 31, y: 26 },
  "internal-api": { x: 31, y: 72 },
  "db-main": { x: 50, y: 26 },
  "cloud-storage": { x: 50, y: 72 },
  "honey-api-proxy": { x: 70, y: 50 },
  "honey-db-1": { x: 87, y: 74 },
};

const statusStyles: Record<NetworkNode["status"], { box: string; label: string }> = {
  healthy: { box: "border-border-strong text-ink-muted", label: "Healthy" },
  warning: { box: "border-accent text-accent", label: "Warning" },
  compromised: { box: "border-danger bg-danger-soft text-danger", label: "Compromised" },
  isolated: { box: "border-dashed border-border-strong text-ink-subtle opacity-70", label: "Isolated" },
  redirected: { box: "border-accent bg-accent-soft text-accent", label: "Redirected to twin" },
};

const TWIN_ROUTE = [nodePositions["honey-api-proxy"], nodePositions["honey-db-1"]];

/** The attacker's session: runs from the edge to its target, then into the twin once redirected. Nodes cover it on arrival. */
function SessionMarker({ target, status }: { target: string; status: Threat["status"] }) {
  const dot = useRef<SVGCircleElement>(null);
  const redirected = status === "MITIGATING";

  useGSAP(
    () => {
      const at = nodePositions[target];
      if (!at) return;
      const [from, ...stops] = redirected ? [at, ...TWIN_ROUTE] : [nodePositions["fw-1"], at];
      const attr = (p: { x: number; y: number }) => ({ cx: `${p.x}%`, cy: `${p.y}%` });
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline().set(dot.current, { attr: attr(from), opacity: 1 });
        stops.forEach((p) => tl.to(dot.current, { attr: attr(p), duration: 0.9, ease: "power2.inOut" }));
        tl.set(dot.current, { opacity: 0 });
      });
    },
    { dependencies: [target, redirected], revertOnUpdate: true },
  );

  return <circle ref={dot} cx="0%" cy="0%" r={4} opacity={0} className={redirected ? "fill-accent" : "fill-danger"} />;
}

interface NetworkTopologyProps {
  searchQuery?: string;
  /** Previews pass false: no hover affordance, and the map shrinks to its container instead of scrolling. */
  interactive?: boolean;
}

export function NetworkTopology({ searchQuery = "", interactive = true }: NetworkTopologyProps) {
  const networkNodes = useSimulationStore((s) => s.networkNodes);
  const activeThreats = useSimulationStore((s) => s.activeThreats);
  const nodes = useMemo(() => Object.values(networkNodes), [networkNodes]);
  const q = searchQuery.trim().toLowerCase();

  const edges = useMemo(() => {
    const list: { id: string; from: string; to: string; threat: boolean; deceptive: boolean }[] = [];
    for (const node of nodes) {
      for (const to of node.connections) {
        const target = networkNodes[to];
        list.push({
          id: `${node.id}-${to}`,
          from: node.id,
          to,
          deceptive: Boolean(target?.isHoneyNode || node.isHoneyNode),
          threat: activeThreats.some((t) => t.targetNode === to || t.targetNode === node.id),
        });
      }
    }
    return list;
  }, [nodes, networkNodes, activeThreats]);

  return (
    <div className="@container h-full w-full overflow-x-auto overflow-y-hidden" role="img" aria-label="Network topology map">
      <div className={cn("relative h-full", interactive && "min-w-[520px]")}>
      <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
        {edges.map((edge) => {
          const a = nodePositions[edge.from];
          const b = nodePositions[edge.to];
          if (!a || !b) return null;
          const stroke = edge.threat
            ? "var(--color-danger)"
            : edge.deceptive
              ? "var(--color-accent)"
              : "var(--color-border-strong)";
          return (
            <line
              key={edge.id}
              x1={`${a.x}%`}
              y1={`${a.y}%`}
              x2={`${b.x}%`}
              y2={`${b.y}%`}
              stroke={stroke}
              strokeWidth={edge.threat || edge.deceptive ? 1.5 : 1}
              strokeDasharray={edge.threat || edge.deceptive ? "6 6" : undefined}
              style={edge.threat || edge.deceptive ? { animation: "dash 1.2s linear infinite" } : undefined}
            />
          );
        })}
        {activeThreats.map((t) => (
          <SessionMarker key={t.id} target={t.targetNode} status={t.status} />
        ))}
      </svg>

      {nodes.map((node) => {
        const pos = nodePositions[node.id];
        if (!pos) return null;
        const NodeIcon = nodeIcons[node.type];
        const style = statusStyles[node.status];
        const matched = q.length > 0 && (node.id.toLowerCase().includes(q) || node.label.toLowerCase().includes(q));
        return (
          <div
            key={node.id}
            className="absolute flex w-28 @max-[519px]:w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
          >
            <div
              className={cn(
                "relative flex size-11 items-center justify-center rounded-control border bg-surface-2 transition-[border-color,background-color,color] duration-200",
                style.box,
                node.isHoneyNode && node.status === "healthy" && "border-dashed border-accent/60 text-accent",
                matched && "ring-2 ring-ring",
                interactive && "hover:bg-surface-3",
              )}
              title={`${node.label}: ${style.label}`}
            >
              {node.status !== "healthy" && (
                <span
                  key={node.status}
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-px animate-[state-ring_700ms_ease-out_both] rounded-control border border-current"
                />
              )}
              <NodeIcon size={20} aria-hidden="true" />
            </div>
            <div className="rounded-badge bg-surface px-1 text-center">
              <div className="max-w-[6.5rem] text-xs leading-tight @max-[519px]:text-[10px] text-ink">{node.label}</div>
              <div className="font-mono text-[11px] text-ink-subtle @max-[519px]:text-[10px] @max-[519px]:leading-tight">
                {node.status === "healthy" ? `CPU ${node.cpuUsage}%` : style.label}
              </div>
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}
