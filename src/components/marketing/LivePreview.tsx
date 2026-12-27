"use client";

import { useEffect } from "react";
import { useSimulationStore, type AIReasoningPhase, type AIThought } from "@/store/useSimulationStore";
import { Panel, PanelBody, PanelHeader } from "@/components/shared/Panel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { NetworkTopology } from "@/components/visualization/NetworkTopology";
import { ActiveThreatsList } from "@/components/dashboard/ActiveThreatsList";

const DEMO_ID = "DEMO-4417";
const TARGET = "web-cluster-1";

/**
 * The real dashboard components, driven by a short scripted incident:
 * detect, redirect into the twin, resolve, repeat. No mockups.
 */
export function LivePreview() {
  useEffect(() => {
    const before = useSimulationStore.getState();
    const timers: ReturnType<typeof setTimeout>[] = [];
    let interval: ReturnType<typeof setInterval> | undefined;

    const think = (currentPhase: AIReasoningPhase, type: AIThought["type"], text: string) => {
      const s = useSimulationStore.getState();
      s.updateAIReasoningState({ currentPhase, isThinking: currentPhase !== "IDLE", currentThreatId: DEMO_ID });
      s.addAIThought({ threatId: DEMO_ID, type, text });
    };

    const run = () => {
      const s = useSimulationStore.getState();
      s.addThreat({
        id: DEMO_ID,
        type: "Credential attack",
        sourceIp: "203.0.113.72",
        targetNode: TARGET,
        severity: "HIGH",
        confidence: 91,
        timestamp: Date.now(),
        status: "DETECTED",
      });
      s.updateNodeStatus(TARGET, "compromised");
      s.updateAIReasoningState({ confidence: 0, vectorDbHits: 0, modelLatency: 0 });
      think("INGEST", "info", "Failed logins from 203.0.113.72 on web-cluster-1");
      timers.push(
        setTimeout(() => {
          think("ENRICH", "info", "14 similar sessions found in vector memory");
          useSimulationStore.getState().updateAIReasoningState({ vectorDbHits: 14, modelLatency: 212 });
        }, 900),
        setTimeout(() => {
          const n = useSimulationStore.getState();
          n.updateThreatStatus(DEMO_ID, "ANALYZING");
          n.updateAIReasoningState({ confidence: 91 });
          think("CORRELATE", "warning", "Matches T1110 brute force, confidence 91%");
        }, 1800),
        setTimeout(() => think("DECIDE", "action", "Redirect scores above isolate: the session is worth watching"), 2700),
        setTimeout(() => {
          const n = useSimulationStore.getState();
          n.updateThreatStatus(DEMO_ID, "MITIGATING", "Traffic redirected to honey twin");
          n.updateNodeStatus(TARGET, "redirected");
          think("EXECUTE", "action", "Session moved to the twin");
        }, 3600),
        setTimeout(() => {
          const n = useSimulationStore.getState();
          n.updateThreatStatus(DEMO_ID, "RESOLVED", "Session captured, 3 IOCs extracted");
          n.updateNodeStatus(TARGET, "healthy");
          think("IDLE", "success", "Session captured, 3 IOCs extracted");
        }, 9000),
      );
    };

    const start = setTimeout(() => {
      run();
      interval = setInterval(run, 14000);
    }, 1200);
    timers.push(start);

    return () => {
      timers.forEach(clearTimeout);
      if (interval) clearInterval(interval);
      // The store is shared with the dashboard: take every trace of the demo back out.
      useSimulationStore.getState().updateNodeStatus(TARGET, before.networkNodes[TARGET].status);
      useSimulationStore.setState((s) => ({
        activeThreats: s.activeThreats.filter((t) => t.id !== DEMO_ID),
        incidentLog: s.incidentLog.filter((t) => t.id !== DEMO_ID),
        aiThoughts: s.aiThoughts.filter((t) => t.threatId !== DEMO_ID),
        aiReasoningState: before.aiReasoningState,
        globalThreatScore: before.globalThreatScore,
      }));
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <Panel className="h-[320px] sm:h-[380px]">
        <PanelHeader title="Deception map" actions={<StatusBadge label="Simulated" tone="accent" live />} />
        <PanelBody padded={false}>
          <NetworkTopology interactive={false} />
        </PanelBody>
      </Panel>
      <Panel className="h-40">
        <PanelHeader title="Active threats" />
        <PanelBody padded={false} scroll>
          <ActiveThreatsList />
        </PanelBody>
      </Panel>
    </div>
  );
}
