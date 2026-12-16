# Deploy the protected AUGURAI demo

This is a hosted **demo**, not an import of `prisma/dev.db`. It creates a
separate sample farm once. Never use the disposable `npm run demo` server,
`prisma db push`, or `prisma db seed` as a Render start command.

## First deploy

1. Publish the reviewed app changes to the GitHub branch you want to deploy.
   Confirm GitHub shows `render.yaml`, `prisma/migrations/`, `public/sw.js` and
   the app icons. Keep `.env`, SQLite files and backups out of Git.
2. In the [Render dashboard](https://dashboard.render.com/), choose **New →
   Blueprint**. Connect `sadla001/augurai-tier1`, select that branch and use
   `render.yaml` at the repository root.
3. Review the recurring cost before confirming: the Blueprint requests one
   **paid Starter** Node web service in Singapore and a **1 GB persistent disk**
   at `/var/data`. Free web services can't attach this disk. Don't remove it.
4. Set two **different** random passwords in Render (16+ characters, up to
   72 bytes). Save them in a password manager; don't put them in Git or chat.
   - `AUGURAI_INITIAL_OWNER_PASSWORD` — phone `9876543210`
   - `AUGURAI_INITIAL_SUPERVISOR_PASSWORD` — phone `9876543211`
5. Apply the Blueprint. Render generates `SESSION_SECRET`. Keep that value
   stable. Leave `NEXT_PUBLIC_LOCAL_DEMO` unset. When the service is **Live**,
   open its assigned `https://…onrender.com` URL. `/api/health` should return
   `{"ok":true}`; `/` should show sign-in without any demo autofill buttons.
6. Verify both accounts, then remove the two `AUGURAI_INITIAL_*` variables
   from Render and redeploy. They are only used on a blank database; later
   changes to these variables **do not reset passwords**. Use owner Setup for
   password changes. Keep the database URL and session secret in place.

## Phone and persistence check

- On Android use Chrome → **Install app**. On iPhone use Safari → **Share →
  Add to Home Screen**. Open the new icon while connected and sign in.
- As supervisor open **Today**, choose an unsubmitted shed, switch to airplane
  mode, save a draft with a distinctive note, then close and reopen the app.
  Confirm the note is still there. Reconnect with AUGURAI open and wait for
  sync. Only **Submit** should lock the report.
- Sign out, then sign in as owner. Check the digest and verify the selected
  report date. The scripted anomalies are relative to the **first** deploy;
  they don't reset each morning.
- Restart the service from Render. Verify the note is still present for the
  same date and the original hosted passwords still work.

## Updates and recovery

Automatic code deploys are off. After testing a change, use **Manual Deploy →
Deploy latest commit**. A disk-backed instance has brief downtime during
deploys. Keep one instance, and commit migration SQL with schema changes.
The disk is not mounted at build or pre-deploy time, so `npm run render:start`
backs up an existing database, runs `prisma migrate deploy`, checks the owner
and then starts Next on Render's `PORT`. If startup fails, inspect logs; don't
reset the database or point it at a temporary location.

SQLite backups use `VACUUM INTO`. `/var/data/backups/` keeps seven daily
copies (UTC), the most recent `before-deploy.db` and, if requested, `manual.db`.
Run `npm run db:backup` in the **running service's Shell** to replace the
manual copy. Monitor free disk space and backup logs. These copies share the
same disk. Export a consistent copy to separate, access-controlled storage
before relying on the service for real data. See [Render disk transfer and
snapshot limitations](https://render.com/docs/disks).

For recovery, keep the original and verify a separate copy with SQLite
`PRAGMA integrity_check` and expected farm records. Restore only with writes
stopped, using the verified copy on a separate disk/service; never overwrite
a running database. Do not rely on restoring a raw disk snapshot for SQLite.

## Local verification

`npm run test:render` uses a temporary directory and a production build to
test missing passwords, first initialization, role restrictions, the health
check, a farm edit, restart without initial passwords, and backup integrity.
`TEST_UI=1 npm test` exercises the mobile demo in Chromium. Neither command
provisions a Render service or modifies your local farm.
