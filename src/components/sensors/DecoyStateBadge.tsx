import type { DecoyState } from "@/lib/decoy-state";
import { StatusBadge, type StateTone } from "@/components/shared/StatusBadge";

const BADGE: Record<DecoyState, { label: string; tone: StateTone }> = {
  inside: { label: "Someone is inside", tone: "danger" },
  touched: { label: "Someone connected", tone: "accent" },
  quiet: { label: "Online, quiet", tone: "success" },
  offline: { label: "Offline", tone: "danger" },
  waiting: { label: "Waiting for first report", tone: "neutral" },
};

export const DecoyStateBadge = ({ state }: { state: DecoyState }) => <StatusBadge {...BADGE[state]} />;
