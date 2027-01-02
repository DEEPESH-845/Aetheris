"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import { KeepFallback, useWebGL } from "@/components/shared/WebGL";
import { cn } from "@/lib/utils";
import type { OfficeView } from "./OfficeCanvas";
import still from "./office-still.webp";

const OfficeCanvas = dynamic(() => import("./OfficeCanvas"), { ssr: false });

interface OfficeStageProps {
  view: OfficeView;
  recorded: number;
  onDecoyClick?: () => void;
  className?: string;
}

/** The office behind the hero. Decorative for assistive tech: every action in it also has a button. */
export function OfficeStage({ view, recorded, onDecoyClick, className }: OfficeStageProps) {
  const label = useRef<HTMLDivElement>(null);
  const supported = useWebGL();
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onLost = useCallback(() => {
    setReady(false);
    setLost(true);
  }, []);

  return (
    <div aria-hidden="true" data-office={ready ? "ready" : "still"} className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the optimizer is off and this is the canvas placeholder */}
      <img
        src={still.src}
        width={still.width}
        height={still.height}
        alt=""
        className={cn("absolute inset-0 size-full object-contain transition-opacity duration-300", ready && "opacity-0")}
      />
      {supported && !lost && (
        <KeepFallback>
          <div className={cn("absolute inset-0 transition-opacity duration-300", !ready && "opacity-0")}>
            <OfficeCanvas view={view} recorded={recorded} label={label} onDecoyClick={onDecoyClick} onReady={onReady} onLost={onLost} />
            <div ref={label} className="pointer-events-none absolute top-0 left-0">
              <div className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center font-mono text-xs whitespace-nowrap text-ink">
                <span className="rounded-badge border border-border-strong bg-surface px-2 py-1">web-01, the decoy</span>
                <span className="h-5 w-px bg-border-strong" />
              </div>
            </div>
          </div>
        </KeepFallback>
      )}
    </div>
  );
}
