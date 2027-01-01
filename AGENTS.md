# Aetheris

Decoy servers that tell a team when someone is inside its network.
The product records and alerts. It does not block attacks, so never claim that in code or copy.
Pages under "Simulation" show invented activity and must stay labelled as such.

Product and design context: `PRODUCT.md`, `DESIGN.md`. Sensor: `sensor/README.md`. Billing: `STRIPE_SETUP.md`.

## Commands

Use npm. You need Node 22 and PostgreSQL 16, with `.env.local` set up as in `README.md`.

```bash
npm run dev
npm run lint
npm run typecheck
npm test             # vitest; needs a migrated database at DATABASE_URL
npm run build
npm run db:migrate   # prisma migrate deploy
```

Lint, typecheck and tests must pass before a pull request.
Commits follow Conventional Commits.

## Architecture

- `src/server/routers/`: tRPC routers. `src/server/trpc/`: context and procedures.
- `src/server/tenant.ts`: maps a Clerk user to an organisation. Every query on customer data must be scoped to that organisation; `tests/tenancy.test.ts` covers this.
- `src/server/ingest.ts` and `src/app/api/ingest`: where sensor data enters. Treat it as attacker-controlled.
- `src/proxy.ts`: protected routes and the strict CSP. A new external origin has to be added there.
- `sensor/`: the decoy container. `backend/`: a separate FastAPI service.

## Pitfalls

- Tests write to the database in `DATABASE_URL`, which falls back to `.env.local`. Never point it at production.
- Production builds on Vercel apply pending migrations first, so each one must be safe for the version still running.
- CI fails when `prisma/schema.prisma` changes without a migration.
- Stripe webhooks and the health probe have no Clerk session. Routes under `/api/stripe` verify the session themselves.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
