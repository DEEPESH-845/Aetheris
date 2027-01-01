<div align="center">
  <img src="assets/logo.svg" alt="Aetheris" width="120" height="120">
  <h1 align="center">Aetheris</h1>
  <p align="center"><strong>Decoy servers that tell you when someone is inside your network.</strong></p>
</div>

Run one container on a spare host.
It looks like a server with SSH and a web login, so anyone who connects to it is worth a look.
Aetheris records what they do and alerts you.

## What it does

- **Captures sessions.** Source address, passwords tried, commands typed, files downloaded and web requests.
- **Explains them.** Fixed rules match each session to MITRE ATT&CK techniques and list the indicators to copy.
- **Alerts.** Email to owners and admins, plus an optional Slack webhook.
- **Works for teams.** Organizations with roles, invitations, an audit log and retention per plan.
- **Includes a simulator.** The pages under "Simulation" in the dashboard show invented activity, are labelled as such, and need no sensor.

It does not block attacks or watch your real servers.
The longer-term idea, moving a live attacker into a decoy, is described in [docs/target-architecture.md](docs/target-architecture.md) and is not built.

## Run a sensor

Sign in, open **Sensors**, add one and run the command it shows.
Read [sensor/README.md](sensor/README.md) first: the decoy takes port 22, so the host's own SSH server has to move.

## Develop

You need Node.js 22 and PostgreSQL 16.

```bash
git clone https://github.com/DEEPESH-845/Aetheris.git
cd Aetheris
npm install
```

Create `.env.local`:

```bash
DATABASE_URL=postgresql://localhost:5432/aetheris_dev
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Then create the tables and start the app:

```bash
set -a; . ./.env.local; set +a
npm run db:migrate
npm run dev
```

`npm run lint`, `npm run typecheck` and `npm test` must pass before a pull request.
The tests use the database in `DATABASE_URL`.
Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

## Deploy

The app runs on Vercel, and production builds apply pending database migrations first.

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | The app, and migrations over a direct connection |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Sign-in |
| `NEXT_PUBLIC_APP_URL` | Links in emails and the sitemap |
| `CRON_SECRET` | The daily job that deletes old data, and the sensor check below |
| `RESEND_API_KEY`, `EMAIL_FROM` | Invitations and alerts by email |
| `NEXT_PUBLIC_BILLING_ENABLED` and the Stripe keys | Online payment, see [STRIPE_SETUP.md](STRIPE_SETUP.md) |

Offline alerts need `/api/cron/sensors` to be called every few minutes.
`.github/workflows/sensor-check.yml` does that once the repository has an `APP_URL` variable and a `CRON_SECRET` secret equal to the one on Vercel.

## License

[MIT](LICENSE).
Only run sensors on hosts and networks you own or have written permission to use.

---

<div align="center">
  <p align="center">
    <a href="https://x.com/Deepesh_tsx">
      <img src="https://img.shields.io/badge/X-%23000000.svg?style=for-the-badge&logo=X&logoColor=white" alt="X">
    </a>
    <a href="https://www.linkedin.com/in/deepesh-kakkar/">
      <img src="https://img.shields.io/badge/LinkedIn-%230077B5.svg?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn">
    </a>
    <a href="https://discord.com/users/1165716680610152488">
      <img src="https://img.shields.io/badge/Discord-%235865F2.svg?style=for-the-badge&logo=discord&logoColor=white" alt="Discord">
    </a>
  </p>

  <p><sub>Built by <b>Deepesh Kakkar</b></sub></p>
</div>
