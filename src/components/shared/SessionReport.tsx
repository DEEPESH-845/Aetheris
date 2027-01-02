import { Badge } from "@/components/ui/badge";
import type { analyzeSession, DecoyData, DecoyEventView } from "@/lib/decoy-analysis";
import { formatTime } from "@/lib/format";

const KIND: Record<string, { label: string; text: (d: DecoyData) => string }> = {
  connect: { label: "Connected", text: () => "" },
  login_success: { label: "Logged in", text: (d) => `${d.username ?? ""} / ${d.password ?? ""}` },
  login_failed: { label: "Login failed", text: (d) => `${d.username ?? ""} / ${d.password ?? ""}` },
  command: { label: "Command", text: (d) => d.input ?? "" },
  file: { label: "File", text: (d) => [d.url, d.sha256 && `sha256 ${d.sha256}`].filter(Boolean).join("\n") },
  http: { label: "Request", text: (d) => [`${d.method ?? ""} ${d.path ?? ""}`, d.userAgent].filter(Boolean).join("\n") },
  disconnect: { label: "Disconnected", text: () => "" },
};

export function SessionEvents({ events }: { events: (DecoyEventView & { id: string; ts: Date | string | number })[] }) {
  return (
    <ol className="divide-y">
      {events.map((e) => {
        const kind = KIND[e.kind];
        const text = kind?.text(e.data as DecoyData);
        return (
          <li key={e.id} className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-[4.5rem_7rem_1fr]">
            <time dateTime={new Date(e.ts).toISOString()} className="font-mono text-xs leading-5 text-ink-subtle tabular-nums">
              {formatTime(new Date(e.ts).getTime())}
            </time>
            <span className="text-xs leading-5 text-ink-muted">{kind?.label ?? e.kind}</span>
            {text && <span className="col-span-2 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-ink sm:col-span-1">{text}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function SessionTechniques({ techniques }: Pick<ReturnType<typeof analyzeSession>, "techniques">) {
  if (techniques.length === 0) {
    return <p className="p-4 text-sm text-ink-muted">Nothing in this session matches a known technique.</p>;
  }
  return (
    <ul className="divide-y">
      {techniques.map((t) => (
        <li key={t.id} className="flex flex-col gap-1.5 px-4 py-3">
          <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
            <Badge variant="accent" className="font-mono">{t.id}</Badge>
            {t.name}
          </span>
          <span className="line-clamp-2 font-mono text-xs break-all text-ink-muted">{t.evidence}</span>
        </li>
      ))}
    </ul>
  );
}
