# Billin

Excel-style monthly customer billing ledger backed by Neon Postgres, with an insights dashboard and one-click WhatsApp bill drafting (via Chrome extension on desktop or `wa.me` links on mobile).

## Structure

- **`dashboard/`** — Next.js 16 (App Router, React 19, Tailwind CSS 4) ledger, insights dashboard, customer directory, and Neon Postgres APIs
- **`extension/`** — Manifest V3 Chrome extension that drafts bills in an open WhatsApp Web tab and detects when messages are sent

## Features

- **Excel-style monthly ledger (`/`)**: One sheet per month with frozen customer names and 3 columns per day (`Amt`, `Paid`, `Bal`), keyboard navigation (arrow keys, `Tab`, `Enter`, `F` for paid full), rolling balance calculation (`prevBalance + amount - paid`), and quick inline customer edits.
- **Insights dashboard & customer management (`/dashboard`, `/customers`)**: Collection rate, billed vs. collected charts (`14 Days` / `This Month`), top balances, single/bulk customer creation, and initial balance setup.
- **WhatsApp bill sending**: Formats clean bill summaries, logs `drafted` / `sent` dispatches per customer & day, connects to the Chrome extension on desktop, and falls back to `wa.me` on mobile.
- **Backups & audit log**: Append-only `ledger_audit_log` in Postgres, in-app JSON export/restore, and an automated CLI snapshot script (`npm run db:backup`).

## Setup

### 1. Database & Dashboard

```bash
cd dashboard
npm install
```

Create `dashboard/.env.local` (or `dashboard/.env`):

```env
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
AUTH_ID=your-login-id
AUTH_PASSWORD=your-strong-password
# Optional: custom cookie signing secret (derived from AUTH_ID/AUTH_PASSWORD if omitted)
AUTH_SECRET=
# Optional: default Chrome extension ID for desktop WhatsApp drafting
NEXT_PUBLIC_EXTENSION_ID=
# Optional: custom directory for CLI backups (defaults to dashboard/backups)
BACKUP_DIR=
```

Initialize the Neon Postgres schema and start the app:

```bash
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 2. Chrome Extension (Desktop WhatsApp Web)

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Copy the Extension ID into the dashboard's **WhatsApp Settings** modal (or `NEXT_PUBLIC_EXTENSION_ID`).
4. Before deploying to a hosted URL, add your production origin to `externally_connectable.matches` in `extension/manifest.json` and reload the extension.

## Scripts (`dashboard/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (`node --test src/lib/*.test.mjs`) |
| `npm run db:migrate` | Apply idempotent SQL schema (`dashboard/db/schema.sql`) |
| `npm run db:backup` | Save checksummed JSON snapshot (keeps latest 30) |
