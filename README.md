# Les vœux de Nova — 2027 (Nova's Personal New Year Wishes)

A personal New Year letter from **Nova** to each visitor (not a multi-user wish platform): mobile-first, bilingual (FR/EN), sealed until midnight in Africa/Douala (WAT, UTC+1), with private replies back to Nova, Supabase-backed submissions/replies, Realtime private analytics on `/admin`, and Supabase Auth protection.

## Stack
- React 19 + Vite 6 + Tailwind CSS 4
- Supabase (PostgreSQL, Auth, RLS, RPC, Realtime)
- Vercel (static Vite frontend + serverless functions in `api/`)

## Local development
```bash
npm install
cp .env.example .env   # then fill in real values
npm run dev
```
`vite.config.js` mounts the same server handlers at `/api/wishes` and `/api/verify-pin` for both `npm run dev` and `npm run preview` (reading `CREATOR_PIN` from `.env` via `loadEnv`).

## Environment variables
Public frontend (safe to expose in Vite build):
- `VITE_SUPABASE_URL` — e.g. `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY` — Supabase anon / publishable key

Server-only secret (**never** prefix with `VITE_`, never put in client code):
- `CREATOR_PIN` — secret Creator Preview PIN, checked server-side with timing-safe comparison by `POST /api/verify-pin` and `GET /api/wishes`. If unset, PIN verification fails closed.

Optional:
- `VITE_WHATSAPP_NUMBER` — international digits only (e.g. `2376XXXXXXXX`). Leave empty to use WhatsApp share-sheet link (`https://wa.me/?text=...`).

## Supabase setup
1. Run `supabase/schema.sql` in the Supabase SQL Editor (or via `psql`). It is idempotent.
   - `anon` receives **INSERT-only** table privileges on `submissions` and `replies` (no `SELECT`, `UPDATE`, `DELETE`, `TRUNCATE`).
   - Strict `WITH CHECK` policies enforce name/message lengths, allowed languages/tiers, `is_read = false` and `revealed_at IS NULL` on direct inserts.
   - Narrow `SECURITY DEFINER` RPCs (`mark_submission_reminder`, `mark_submission_revealed`, `submit_visitor_reply`) handle safe state transitions without exposing data.
   - Realtime is enabled for both tables.
2. Create the single admin user in **Authentication → Users** (email/password, email confirmed).
   - Update the two `admin_all_*` policies in `supabase/schema.sql` (or via SQL `ALTER POLICY`) to use that user's UUID in `auth.uid() = '<ADMIN_UUID>'::uuid`. This guarantees that even if public signups are left enabled, other authenticated users cannot read or modify any rows.
3. Recommended: in **Supabase Dashboard → Authentication → Providers / Sign In / Providers → Email (or Auth → Settings)**, turn **off** "Allow new users to sign up" for defense in depth.
4. Ensure the two tables are enabled under **Database → Publications → `supabase_realtime`** (handled automatically by `schema.sql`).

## API routes
- `GET /api/wishes?name=&lang=fr|en&tier=&pin=`
  - Always returns `{ ok, unlocked, tier, normalized, serverNow, midnightMs }` (tier metadata only, never message text when locked).
  - Returns `wish: { tier, badge, subtitle, paragraphs }` **only** after `2027-01-01T00:00:00+01:00` or with a valid `pin`.
  - `tier` override is ignored unless a valid `pin` is provided.
- `POST /api/verify-pin` with JSON `{ "pin": "..." }` → `{ "ok": boolean }`.

## Visitor letter & midnight behavior
- **Personal links & persistence:** `/?name=Gloria` pre-fills and restores Gloria's letter from the URL; otherwise the last name is remembered in `localStorage` (`nova_wish_name`) and language in `nova_wish_lang` (all storage wrapped in `try/catch` for WhatsApp in-app browsers / private mode). Keep the envelope's one-tap open so `mark_submission_revealed` fires accurately.
- **No duplicate rows:** repeat submissions for the same normalized name within 10 minutes are deduplicated (`localStorage` `nova_last_submission` + in-memory stamp); reminder state still updates via `mark_submission_reminder`.
- **Instant FR/EN translation:** toggling FR/EN after opening the letter refetches the letter for everyone (race-guarded so stale responses never overwrite a newer language; background failures keep the current letter visible).
- **Server-synced clock:** `src/lib/api.js` maintains a `clockOffsetMs` from `serverNow` (round-trip midpoint, `cache: 'no-store'`) used by the countdown, midnight flip, and notification timers; `visibilitychange`/`focus`/`pageshow` refresh `nowMs` immediately and re-sync (30s throttle, 5 min periodic sync). If the server reports `unlocked: false`, the client re-syncs and re-seals automatically.
- **Reminders:** `.ics` (`lettre-de-nova-2027.ics`) includes both a **23:55** (`TRIGGER:-PT5M`) and a **00:00 sharp** (`TRIGGER:PT0S`) `VALARM`, plus a tappable `URL` (with `?name=`) to the site. Browser notifications re-arm on load/wake without re-prompting when permission is already granted, use `tag: 'nova-midnight-2027'`, and fire a deduplicated catch-up if the tab wakes within 2h after midnight. (Browser notifications still require the browser/tab process to run; `.ics` calendar alarms work with browser closed and screen off.)

## Admin dashboard (`/admin`)
- Protected by **Supabase Auth** email/password login (separate from the Creator Preview PIN).
- **Messages pour toi** inbox shows every private reply (not just the latest per person) with per-message and per-person read/unread toggles and CSV export of all messages.
- Displays real unique visitors, reminders, reveals, replies, segment breakdown, live activity feed, and searchable/filterable tracker.
- Realtime `postgres_changes` subscriptions update metrics automatically; **Refresh** button re-fetches manually.
- CSV export includes UTF-8 BOM, proper quote escaping and spreadsheet-formula injection protection.

## Deploy to Vercel
1. Push this repository to GitHub.
2. In Vercel: **Add New → Project** → import the GitHub repo.
3. Framework preset **Vite** is auto-detected (`vercel.json` sets `npm run build`, output `dist`, and SPA rewrite to `/index.html` while preserving `/api/*` functions).
4. In **Project Settings → Environment Variables**, add for Production/Preview/Development:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `CREATOR_PIN` (secret, **not** `VITE_`-prefixed)
   - `VITE_WHATSAPP_NUMBER` (optional)
5. Click **Deploy**.

## Security notes
- `server/wishes-data.js` holds wish messages and alias mapping server-side only; they are never bundled into client JS. Note: if the GitHub repository is public, committed source files are readable on GitHub itself — make the repository **Private** if you want the messages hidden before midnight there too.
- The creator PIN is never stored in `localStorage` or bundled in client code.
