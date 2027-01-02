"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import { KeepFallback, useWebGL } from "@/components/shared/WebGL";
import { PLACE_KEYS, PLACES } from "@/lib/decoy-state";
import { cn } from "@/lib/utils";
import type { NetworkCanvasProps } from "./NetworkCanvas";

const NetworkCanvas = dynamic(() => import("./NetworkCanvas"), { ssr: false });

interface NetworkStageProps extends Omit<NetworkCanvasProps, "labelsRef" | "onReady" | "onLost"> {
  selectedName?: string;
}

/** The model of the network. Hidden from assistive tech and absent without WebGL: the decoy list beside it says and does the same. */
export function NetworkStage({ selectedName, ...props }: NetworkStageProps) {
  const labels = useRef<NetworkCanvasProps["labelsRef"]["current"]>({});
  const supported = useWebGL();
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onLost = useCallback(() => setLost(true), []);

  if (!supported || lost) return null;
  return (
    <KeepFallback>
      <div
        aria-hidden="true"
        data-network={ready ? "ready" : "loading"}
        className={cn("relative h-[500px] w-full min-w-0 overflow-hidden rounded-panel border bg-bg transition-opacity duration-200 sm:aspect-[12/5] sm:h-auto", !ready && "opacity-0")}
      >
        <NetworkCanvas {...props} labelsRef={labels} onReady={onReady} onLost={onLost} />
        {PLACE_KEYS.map((p) => (
          <div key={p} ref={(el) => void (labels.current[p] = el)} className="pointer-events-none absolute top-0 left-0">
            <span className={cn("absolute top-1 -translate-x-1/2 text-xs whitespace-nowrap", props.placing === p ? "text-accent" : "text-ink-muted")}>{PLACES[p].label}</span>
          </div>
        ))}
        {selectedName && (
          <div ref={(el) => void (labels.current.decoy = el)} className="pointer-events-none absolute top-0 left-0">
            <div className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center font-mono text-xs whitespace-nowrap text-ink">
              <span className="max-w-48 truncate rounded-badge border border-border-strong bg-surface px-2 py-1">{selectedName}</span>
              <span className="h-4 w-px bg-border-strong" />
            </div>
          </div>
        )}
      </div>
    </KeepFallback>
  );
}
