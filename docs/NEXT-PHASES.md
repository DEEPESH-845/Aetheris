# Aetheris: Context for the Next Session

Updated 2027-01-02.
Read this file first, then `docs/audit/2026-09-15-phase0-synthesis.md` for the original findings.

## 1. Where things stand

Phases 1, 2 and 3 (the real sensor) are merged to `main`.
Trustworthy alerts are on branch `phase4-trustworthy-alerts`, see section 4.

### What the product is today

A hosted decoy service.
A customer runs the container in `sensor/` (Cowrie for SSH, a small web login page for HTTP), which posts batches to `POST /api/ingest`.
The dashboard shows sensors and sessions, matches ATT&CK techniques with fixed rules, and alerts by email and Slack.
The pages under "Simulation" still run on `src/simulation/engine.ts`, are labelled, and never mix with real data.

### Decisions already made

- Tenancy bootstraps lazily in `src/server/tenant.ts` (`ensureTenant`) on the first authenticated tRPC or Stripe request, under a Postgres advisory lock. No Clerk webhook yet.
- Self-serve checkout is off until `NEXT_PUBLIC_BILLING_ENABLED=true`. Paid plans show "Contact sales". Webhooks still process existing subscriptions.
- Marketing and the README only claim what ships. The eBPF, Proxmox and Kafka design lives in `docs/target-architecture.md`.
- Simulated pages carry a banner and a "Demo data" badge. Keep both.
- Tests use the real local Postgres (`brew services start postgresql@16`); `tests/setup.ts` loads `.env.local` by hand because Next skips it under `NODE_ENV=test`.
- Prisma migrations are baselined at `prisma/migrations/20260915000000_init`. Any schema change needs `npx prisma migrate dev --name <name>`; CI fails on drift.
- Commit messages: no co-author line and no agent session links.

### Key files added or reshaped in Phase 1

| Path | Role |
| --- | --- |
| `src/server/tenant.ts` | User mirror plus one-org bootstrap |
| `src/server/trpc/index.ts` | errorFormatter, `protectedProcedure` now guarantees `orgId` and `role` |
| `src/env.ts` | zod-validated env, imported by `src/lib/db.ts` |
| `src/app/api/stripe/webhooks/route.ts` | idempotent via `StripeEvent` table, customer-scoped writes |
| `src/components/app-shell/ForceDefenseDialog.tsx` | confirm dialog shared by top bar and palette |
| `tests/` | store caps, price map, proxy matcher, tenancy and scoping, webhook ordering |
| `.github/workflows/ci.yml` | lint, typecheck, migrate diff, tests, build, audit, backend smoke |

## 2. The product decision

Decided 2026-12-28: build the real sensor.
The reasoning and competitor table are in synthesis section 5.

## 3. Phase 2: core product excellence (no pivot dependency)

Status 2026-09-15: items 1 to 8 landed on branch `phase2-core-product` (eight commits on top of Phase 1).
Item 9 is a decision, see below.
These need Deepesh's hands:

- Install the Resend marketplace integration (`vercel integration add resend`) so invites are emailed; until then the members page shows a copyable invite link.
- Rename the Clerk application from "My Application" and upload a logo in the Clerk dashboard; the sign-in card reads the name from there.
- Production env is missing `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_APP_URL` and the Stripe keys (checked with `vercel env ls production`). Until they are set, no alert email is sent and neither the retention job nor the sensor check runs.
- Production still uses Clerk development keys (`pk_test_`).

Ordered by value.
Each item is small enough to land in one session.

1. **Settings persistence.** `src/app/dashboard/settings/page.tsx` is local state with a fake "Saved". Add `org.updateSettings` (adminProcedure, zod schema for posture, aggressiveness, autonomous flag, sensors) writing `Organization.settings`, and `org.getSettings`. Then make Defensive Ops honor `autonomous=false` by queueing ops as PENDING with an Approve button. This becomes the human-in-the-loop story.
2. **Incident detail drawer.** Rows in Command Center "Active threats" and Threat Monitor are not clickable. Add a drawer (existing `Sheet`) showing reasoning log, MITRE hits, attacker profile, twin session, and "Copy IOCs" / "Export JSON". This lets AI Core, Topology, and Analytics collapse into it later.
3. **Invitation accept flow.** `org.inviteMember` creates a token nobody can redeem and no email is sent. Add `/invite/[token]` that, when signed in, upserts the User and creates the Membership, sets `acceptedAt`. Send the email through a Vercel Marketplace email integration (load the `vercel:marketplace` skill first; do not hardcode a provider SDK). Until email exists, show the invite link in the members table for manual sharing.
4. **CSP.** Nonce-based via `src/proxy.ts`: `script-src 'self' 'nonce-…' https://*.clerk.accounts.dev; connect-src 'self' wss://<backend> https://*.clerk.accounts.dev; frame-src https://checkout.stripe.com`. Test against the landing 3D scene and Clerk modal. Drop nothing else from `next.config.ts`.
5. **Retention job.** `PLAN_LIMITS.retentionDays` is never enforced. Add a Vercel cron route that deletes `AuditLog`, `Notification`, `Activity` older than the org's retention, keeping billing-relevant audit rows. Change `AuditLog.org` to `onDelete: Restrict` in the same migration.
6. **Engine extraction.** `src/simulation/engine.ts` runs a 300-line orchestrator inside a `setInterval` in a React hook. Extract the tick into a plain module with `start()`/`stop()` so it can be unit tested with fake timers; restart the local generator with backoff when the WebSocket closes (today the UI freezes on the last state).
7. **Bundle trims.** Remove `framer-motion` (real use is one `AnimatePresence` in `ActiveThreatsList`; three files only use `useReducedMotion`, replace with `matchMedia`). Move `threatTone` and `NAV_GROUPS` out of `SidebarNav.tsx` into `src/lib/`. Every dashboard route ships 700 to 1200 KB of client JS.
8. **Clerk branding.** The hosted sign-in says "My Application" and "Development mode". Configure the Clerk instance name and logo, and add `/sign-in` and `/sign-up` routes so the flow stays on the domain.
9. **Backend on Vercel or shelve it.** `NEXT_PUBLIC_BACKEND_WS_URL` is empty locally but set (hidden) in Vercel Preview and Production, so something is pointed at. Confirm the Python service is actually running there; if not, delete `backend/` and the CI job until Phase 3. Do not keep it half-alive. The client now resumes the local generator when the socket drops, so a dead URL degrades instead of freezing.

## 4. Phase 3: real ingest (assumes the pivot)

Built on 2026-12-28: sensor container, per-sensor keys, ingest route with daily limits, sessions, alerts, retention, and the Sensors and Sessions pages.
The keys live on the `Sensor` row, so the unused `ApiKey` model was not needed.

Trustworthy alerts, built on 2027-01-02:

- A login or first command is reported at once, outside the 15 minute quiet window for connections. Limits: one per session, one per address per 15 minutes, ten per sensor per hour.
- A sensor silent for more than 10 minutes, its return, and a reached daily limit are each reported once.
- `GET /api/cron/sensors` finds silent sensors and closes sessions idle for an hour. `.github/workflows/sensor-check.yml` calls it, because Vercel's Hobby plan allows only daily crons. It needs the `APP_URL` repository variable and the `CRON_SECRET` secret.
- GitHub can start scheduled runs late and stops them after 60 days without repository activity.
- `tests/evals/` replays attack scenarios and scores technique rules on labelled commands. Extend it before changing alert or technique rules.
- Known limit: after the daily event limit, new events are still dropped, logins included. The team is told, but the login itself is not recorded.

Goal to measure: sensors with at least one real session, within ten minutes of signup.

Left for later:

1. A live stream instead of polling every 15 seconds.
2. A written summary per session (Phase 4).
3. More decoy protocols, when a customer asks.

## 5. Phase 4: AI that earns its name (assumes Phase 3)

There is no model anywhere today.
The first real LLM call is session summarization.

1. **One structured call per closed session** through the Vercel AI Gateway (`ai` SDK, `generateObject`, a small, low-cost model) with a zod schema: `summary, intent, skill, ttps[{technique, name, evidenceEventIds[], confidence}], iocs[]`.
2. **Guardrails.** The transcript is attacker-controlled: wrap it in delimiters, state in the system prompt that it is data, validate technique ids against a bundled ATT&CK list, drop any `evidenceEventIds` that do not exist in the session. No tools with side effects. Truncate head and tail at 32k tokens.
3. **Cost controls.** Event-driven on session close, cached by session id plus model id, per-org daily cap tied to the plan, tokens and cost logged to `AuditLog.details`.
4. **Evaluation.** 30 to 50 hand-labelled sessions (synthesize from `ATTACKER_COMMANDS` plus public honeypot corpora) with expected technique ids; a Vitest suite scores precision and recall and blocks prompt regressions.
5. **Render** the result where AI Core is today: summary, IOCs with copy, MITRE tags with evidence links, raw transcript. Show "analysis failed" honestly instead of random confidence numbers.

## 6. Phase 5: scale and enterprise (only after paying customers)

- Postgres connection pooler (Neon or Supabase pooler, or Prisma Accelerate) before roughly 100 concurrent users on Vercel.
- Cursor pagination on `audit.list` and the sessions list.
- Per-org pub/sub for the live stream instead of one global broadcast.
- Soft delete on Organization with a 30-day grace and a purge job; Clerk `user.deleted` webhook.
- SSO, SOC 2 evidence collection, SIEM export (syslog or CEF), MSP multi-tenant routing.
- Error tracking (Sentry or the Vercel OTel drain) and the SLOs in synthesis section E of the technical audit: health 99.5 percent over 30 days, tRPC p95 under 500 ms, webhook 2xx above 99.9 percent.

## 7. Known gaps and risks carried forward

- `deepmerge-ts` and `effect` are pinned through `overrides` in `package.json` to clear audit findings under the Prisma CLI. Drop the overrides when Prisma ships fixed versions.
- The Python backend still broadcasts one global stream to every authenticated client. Acceptable while the data is fake; must be per-org before Phase 3 step 6.
- `NetworkTopology` has a fixed 520px minimum width and scrolls horizontally on phones. Acceptable; a scaling SVG is the fix if phone use matters.
- The marketing `LivePreview` mutates the same Zustand store as the dashboard, so hero state leaks into `/dashboard` on client navigation.
- `Team`, `Policy`, `Activity`, and `FeatureFlag` models have no code paths. Delete them in the Phase 3 migration if still unused.
- `.env.local` holds the claimed Clerk dev instance keys; production keys are marked sensitive in Vercel and cannot be pulled. See the memory note `aetheris-local-auth-and-e2e` for the headless sign-in procedure.

## 8. How to start the next session

```bash
brew services start postgresql@16
npm ci
set -a; . ./.env.local; set +a
npx prisma migrate deploy
npm run typecheck && npm run lint && npm test
npm run dev
```
