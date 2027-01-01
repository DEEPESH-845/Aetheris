import { NextResponse } from "next/server";
import { env } from "@/env";
import { checkSensors } from "@/server/alerts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called by .github/workflows/sensor-check.yml: Vercel's Hobby plan runs cron jobs only once a day.
export async function GET(req: Request) {
  if (!env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await checkSensors()) });
}
