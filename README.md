# AUGURAI Tier 1

For a clean rehearsal, run `npm run demo` after installation and open
[the isolated demo](http://127.0.0.1:3001). Follow the [five-minute owner
script](DEMO.md). Every launch uses a fresh temporary farm and build; stop
with Ctrl+C. Your development database is not reset.

For a persistent HTTPS demo on a phone, follow the [Render deployment
guide](RENDER.md). The hosted build uses private passwords, not the demo
passwords below.

Demoable layer-farm app: supervisor logs yesterday's shed numbers, owner sees a
morning digest with exceptions first. Built prompt by prompt with Nemotron 3
Ultra; Muse assembles the code Ultra returns into these files and verifies it
runs.

## Status

- Prompt 0 — scope confirmed by Ultra
- Prompt 1a — file tree + Prisma schema (schema fixed to be SQLite-valid)
- Prompt 1b — deterministic seed (Ultra's reply was cut off mid-file; Muse
  completed the sales/payments tail and fixed the IST date helper)
- Verified 2026-12-16: schema validates, seed runs and re-runs cleanly
  (180 daily reports, 9 sales, 1 pending price lock, Shed B spike intact),
  production build passes
- Prompt 2a — auth + roles (login, signed session cookie, middleware guards;
  Muse split session signing into src/lib/session.ts for Edge safety)
- Prompt 2b — owner setup + opening balances (Ultra's page was cut off
  mid-file; Muse completed it and fixed farmId/age-field bugs in its API)
- Verified 2026-12-16: owner/supervisor login, wrong password 401,
  supervisor blocked from /owner/* and from the setup API (403), setup
  validation 400/409, build passes
- Prompt 3 — supervisor daily entry: shed list with done/pending state,
  entry form with fat-finger guards, offline draft saved on phone and synced
  on reconnect, submit locks the day (Ultra's entry page was cut off
  mid-file; Muse completed it)
- Verified 2026-12-16: yesterday shows Submitted for all sheds, re-submit
  409, mortality guard 400, owner blocked from entry API (403), submitting
  today's draft returns production/mortality/feed-per-bird, build passes
- Prompt 4 — owner morning digest (exceptions first, totals, shed cards,
  money row, feed days) + shed detail (SVG trends, bird ledger). Ultra's
  digest API hallucinated schema models and its screens truncated; Muse
  rewrote the APIs and shed page, completed the dashboard.
- Verified 2026-12-16 against seed: Shed B CRITICAL (mortality rising,
  feed/bird -19.5%), Sheds A/C OPTIMAL, maize 6.4 days, 1 price lock
  pending 3 days, outstanding ₹140,166, supervisor blocked (403), build passes
- Prompt 5 — feed stock/receipts/adjust + sales dispatch, price lock by
  rate or lump sum, payments, outstanding per party; Feed/Sales links on
  the digest (also fixed its broken logout link)
- Verified 2026-12-16: maize receipt +10,000 kg moves 6.4d CRITICAL to
  10d WARNING; locking the pending 14,510-egg dispatch at ₹5.50 = ₹79,805,
  re-lock 409, ₹10,000 payment moves outstanding ₹140,166 -> ₹209,971;
  supervisor 403 on feed/sales APIs; build passes; demo data re-seeded
- Prompt 6 — persisted alerts, owner acknowledgement and history, daily/weekly
  reports and two CSV exports.
- Prompt 7 — Tier 1 acceptance checks, mobile offline sync, role-based home
  routing, baseline comparisons, live two-way pricing and a repeatable demo.
- Prompt 8 — branded sign-in, mobile owner navigation, direct actions from the
  digest, interactive shed charts and compact supervisor entries. On a phone,
  use **More** for Reports, Alerts, Setup and sign-out.
- Prompt 9 — installable web app with standalone launch, Android and Apple
  icons, offline supervisor workday and draft recovery.
- Prompt 10 — Render Blueprint, initial migration, hosted first-run setup,
  SQLite backups and a local deployment rehearsal (`npm run test:render`).

Note: on Muse's machine the Prisma engine download host was unreachable, so
install/generate there used
`PRISMA_ENGINES_MIRROR=https://registry.npmmirror.com/-/binary/prisma`.
A normal machine should not need it.

## Run it

```bash
npm install
cp .env.example .env   # Only if .env doesn't already exist; set a random SESSION_SECRET.
npx prisma db push
npx prisma db seed
npm run dev
```

Open http://localhost:3000. Signed-out visitors go to `/login`; signed-in
visitors go to their role dashboard.

## Install AUGURAI

Use a production build (`npm run demo` for a disposable preview). The worker
is disabled in `npm run dev`. On the Mac, open the demo in a regular Chrome
window and select **Install app** at sign-in. The control is also available
in the owner menu and under the supervisor shed list.

The demo's `127.0.0.1` address only works on its own computer. Phone installation
requires a reachable HTTPS deployment (Prompt 10), not a plain HTTP LAN link.

- **Android:** Open the HTTPS site in Chrome. Tap **Install app** or use
  **⋮ → Add to Home screen → Install**.
- **iPhone:** In Safari choose **Share → Add to Home Screen**, enable
  **Open as Web App** if offered, then tap **Add**.

Open the home-screen icon while online and sign in. A supervisor should open
the desired report date first. The last opened day and its sheds can then be
reopened offline. Use **Save draft** before leaving a form. Drafts sync when
the app is open and reconnected, or the next time that supervisor opens it
online. **Submit** always requires a connection and is never automatic.
The service worker caches a public shell and static assets, not authenticated
pages, API responses or financial records. The day snapshot is stored locally,
expires with the supervisor login and is cleared on sign-out. Unsynced drafts
remain on that browser for the original account. Use a trusted device;
clearing site data before syncing can erase pending work. Close all app
windows and reopen online to pick up a waiting update.

## Acceptance tests

`npm test` builds and runs an isolated production app with a temporary SQLite
database. It verifies role restrictions, seeded math, alert deduplication,
both price lock modes and partial payment, stock thresholds and recovery,
entry validation and locking, CSV reconciliation, and an empty farm setup.

`TEST_UI=1 npm test` also exercises Chromium installability, mobile-width login,
offline relaunch, draft recovery, reconnect, submission and read-only
state, sign-out, owner fallback, live pricing and the post-lock balance. It checks
for horizontal overflow on owner and supervisor screens; set `PREVIEW_DIR`
to an existing folder to capture PNGs during this pass. This optional
pass needs Puppeteer with Chrome available (tested with Puppeteer 24.1.1;
install locally with `npm install --no-save --package-lock=false puppeteer@24`).

## Alerts and reports

From the owner digest, choose **Alerts** to review active alerts, acknowledge
with an optional note or see history. Shed alerts remain open until acknowledged.
Low stock and overdue sales clear automatically when resolved. The digest and
alerts page also check current conditions on load, including on pre-Prompt 6
databases. Thresholds live in `src/lib/alert-config.ts`.

Feed usage is charged to the first feed item created (Maize in the demo).
Days of cover for each item use farm-wide consumption as an estimate. Receipts
and adjustments update the same stock and alerts.

Choose **Reports** for an inclusive IST date range. Weeks are Monday–Sunday,
clipped to that range. Daily CSV has one row per submitted/locked shed report;
sales CSV has one row per dispatch with blank prices for pending sales.

`npm test` builds and tests a disposable project and database without touching
the running demo. A fresh seed produces exactly three active alerts: Shed B
early warning, low maize and a three-day pending price lock. Older demo data
can cross additional thresholds. **Seeding clears the configured database**;
only re-seed a disposable demo, then sign in again.

## Demo logins

| Role | Phone | Password |
|------|-------|----------|
| OWNER | 9876543210 | owner123 |
| SUPERVISOR | 9876543211 | super123 |

These are demo accounts only. Do not use them for real farm data.

## Seeded demo story

1 farm (Green Valley Poultry Farm), 3 layer sheds (8,000 / 10,000 / 6,000
birds, 28 / 42 / 55 weeks), 60 days of daily reports, feed stock, parties,
sales and payments. Scripted moments: Shed B mortality climbing with feed and
water falling over the last 3 days; maize at about 6 days of stock; one egg
dispatch from 3 days ago still pending price lock; Sheds A and C healthy.
