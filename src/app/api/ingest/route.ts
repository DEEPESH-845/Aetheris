import { NextResponse } from "next/server";
import { alertNewSession } from "@/server/alerts";
import { ingest, ingestSchema } from "@/server/ingest";

const MAX_BYTES = 2_000_000;

/** Sensors post batches here with their own key. An empty batch is a heartbeat. */
export async function POST(req: Request) {
  const key = req.headers.get("authorization")?.match(/^Bearer (aes_[\w-]{43})$/)?.[1];
  if (!key) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? Infinity) > MAX_BYTES) {
    return NextResponse.json({ error: "batch too large" }, { status: 413 });
  }

  const parsed = ingestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid batch" }, { status: 400 });

  const result = await ingest(key, parsed.data.events);
  if (!result) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (result.opened[0]) {
    // The events are stored; an alert failure must not make the sensor resend them.
    await alertNewSession(result, result.opened[0]).catch((err) => console.error("alert failed", err));
  }
  return NextResponse.json({ stored: result.stored, dropped: result.dropped });
}
