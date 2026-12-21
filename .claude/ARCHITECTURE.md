---
schema_version: 1
project_type: fullstack-app
criticality: prototype
rigor: lean
architecture_style: monolith
stack:
  language: typescript
  frontend: astro-5-ssr
  backend: hono-4-in-astro
  orm: prisma-6
  database: postgresql-16-local-docker
  auth: in-app-scrypt-db-sessions-email-otp
  storage: minio-s3-docker
  mail: terminal-log
  deploy: none-local-docker-compose
integrations: []
---

# Architecture

> Classification: INTERNAL. Product and setup docs: `README.md` (stack, roles, endpoint list),
> `SETUP.md` (installation from scratch), `REVISI.md` (revision log and its rationale).
> Owner-facing architecture explainer (Bahasa Indonesia): root `ARCHITECTURE.md`.

## Overview
Sistem Informasi Manajemen Portofolio for Accent Bali Architecture — the S1 Sistem Informasi final
project (Tugas Akhir) of ITB STIKOM Bali. A public portfolio site of architecture projects with a
registered-user layer (star ratings, reviews, contact messages, own-activity page) and an admin
dashboard (projects, image galleries, categories, review moderation, messages, user ban/unban).
All UI copy is Bahasa Indonesia. Dev data is ephemeral: `./dev.sh` recreates Postgres + MinIO and
seeds them from `temp/` on every start, and deletes both volumes on shutdown.

**Fully local, no online service (owner decisions 2026-12-21).** Postgres and MinIO run in Docker,
auth is in-app, and no email is sent: `src/lib/mailer.ts` prints every email (OTP codes, contact
notifications) to the dev-server terminal.

## Components
One Astro 5 app, `output: 'server'`, `@astrojs/node` standalone adapter, port 4321. No monorepo.

- `docker-compose.yml` — `postgres` (`postgres:16-alpine`, `127.0.0.1:${POSTGRES_PORT:-5433}`, volume
  `accent-bali_postgres-data`, `pg_isready` healthcheck) and `minio`
  (`bitnamilegacy/minio:2025.7.23-debian-12-r5` — official MinIO images were withdrawn from Docker
  Hub/Quay; this frozen Bitnami copy gets no security updates, local dev only; S3 `127.0.0.1:9000`,
  console `:9001`, volume `accent-bali_minio-data`, curl healthcheck). The Bitnami image starts MinIO
  twice on first boot (setup pass, then real); the healthcheck passes during the first, so callers
  wait for the log line `** Starting MinIO **` plus `/minio/health/live`. Do not set
  `MINIO_DEFAULT_BUCKETS`; the app creates buckets itself.
- `dev.sh` — bare `./dev.sh`: Docker check → `.env` from `.env.example` if missing → warn if
  `npm install` if needed → `compose down -v` (wipe leftovers) → up postgres +
  minio → wait ready → `prisma db push` → `node --env-file=.env scripts/seed.mjs` → `npm run dev` in
  the foreground; Ctrl+C or the app exiting runs `compose down -v --remove-orphans` (both volumes
  deleted). Subcommands: `db` (same minus the app, detached), `admin EMAIL` (psql variable,
  injection-safe), `status`, `logs [postgres|minio]`, `psql`, `down` (wipes).
- `scripts/seed.mjs` — reads `temp/{categories,projects,profiles,reviews,contact_messages}_rows.json`
  (old-database exports, gitignored). Emails → `@example.test`; non-dummy contact senders replaced
  by fictional ones, phone dropped; skips reviews/messages whose account or project is missing.
  Then tops up with deterministic synthetic data from `scripts/seed-fixtures.mjs` (mulberry32,
  fixed seed): +400 accounts (~2% banned), projects up to 120 (~10% drafts), exactly 100 reviews
  per project from distinct authors (~80/12/8% approved/pending/rejected), +200 messages. All
  accounts verified with `Pengguna123`; adds `admin@example.test` / `Admin12345`. Images: 4–8 per
  project picked (no repeats within a project) from `scripts/seed-images.json` — 107 curated
  Wikimedia Commons photos (CC BY/BY-SA/CC0/PD; standard 1280px thumbnail URLs, hotlinked, not copied
  to MinIO), by category (houses/villas also get interiors); caption = creator · license. Categories
  without photos fall back to Sharp-rendered placeholders in MinIO. ~1 s total. Imports `src/lib/auth.ts` and `src/lib/storage.ts`
  via Node type stripping. Skips if data already exists.
- `src/pages/` — server-rendered Astro pages. Public: `index`, `portfolio/`, `about`, `contact`.
  Auth: `masuk`, `daftar`, `verifikasi`, `lupa-password`, `keluar.ts`, `akun-dibekukan`.
  User: `profil`, `aktivitas`. Admin: `admin/` (dashboard, `proyek/`, `pengguna/`, `ulasan`, `pesan`,
  `profil`, kategori).
- `src/pages/api/[...path].ts` — forwards every `/api/*` request to the Hono app.
- `src/pages/uploads/[...path].ts` — serves stored images; only `^[a-z0-9-]+/<uuid>.webp$` paths.
- Categories are seed data, not user-managed (owner decision 2026-12-21): there is no admin category
  page or menu entry.
- `src/api/index.ts` — the whole REST API (Hono, `basePath('/api')`): session lookup middleware,
  `requireAuth`, `requireAdmin`, Zod validation, Prisma access. The endpoint table in `README.md` is
  its contract.
- `src/middleware.ts` — reads the `ab_session` cookie → profile → `Astro.locals` (`userId`, `role`,
  `fullName`, `email`, `isBanned`); guards `/admin`, redirects banned accounts to `/akun-dibekukan`,
  keeps admins off `/profil` and `/aktivitas`. Skips `/api/*`, `/_*` and `/uploads/*`.
- `src/lib/`
  - `auth.ts` — password rules (shared with `PasswordField`), `normalizeEmail`, scrypt
    `hashPassword`/`verifyPassword` (format `scrypt$N$r$p$salt$hash`), `dummyPasswordHash` for
    equal-time failures.
  - `session.ts` — `createSession`, `profileForToken` (expiry + sliding renewal), `tokenFromRequest`
    (Hono), `destroySession`, `revokeSessions(profileId, keepCookies?)`. Cookie `ab_session`:
    random 32 bytes, HttpOnly, SameSite=Lax, Secure in production, 7 days; DB stores SHA-256 only.
  - `login-throttle.ts` — per-email login lockout: 5 failures in 15 min → locked 15 min (correct
    password refused too); unknown emails counted the same (no enumeration); success and a
    completed password reset clear it. In-process memory with pruning: resets on restart, single
    server only — move to a DB table if the app ever runs more than one process.
  - `otp.ts` — `issueOtp` (6 digits, SHA-256 of `email:code`, 1 h TTL, 60 s resend cooldown,
    invalidates older codes, sends mail), `consumeOtp` (5 attempts, single use, race-safe),
    `issueErrorMessage`.
  - `mailer.ts` — `sendMail({ to, subject, text, replyTo })` prints a framed block to stdout after
    stripping C0/C1 control characters (terminal-escape injection from contact text). If
    `MAIL_OUTBOX_DIR` is set (tests), writes each email as JSON there instead. `email.ts` — one
    contact notification addressed to every active, verified ADMIN's email (or a placeholder when
    there is none), reply-to the sender. OTP text carries `KODE: <6 digits>` (tests match it).
  - `storage.ts` — MinIO client from an env object (`MINIO_*`, defaults match compose): `put`, `get`
    (null when missing), `remove`; creates the bucket lazily. Shared by the app and the seeder.
  - `image.ts` — Sharp → WebP → MinIO key `projects/<uuid>.webp`, `deleteImage`, `readStoredImage`.
  - `prisma.ts` (singleton client), `utils.ts` (slug, date format).
- `src/components/` — `ProjectCard`, `ProjectForm`, `Stars`, `PasswordField`, `OtpBoxes`,
  `ResendOtp`, `Popup`, `FormGuard` (client-side checks; submit is never disabled).
- `src/layouts/` — `MainLayout` (public; admin quick-bar), `AdminLayout` (dashboard sidebar).
- `src/styles/global.css` — the design system.
- `prisma/schema.prisma` — single source of truth for the DB and the thesis ERD. Eight models:
  Profile, Session, OtpCode, Category, Project, ProjectImage, Review, ContactMessage.

## Data flow
1. Browser → Astro page (SSR). Middleware resolves the session cookie to a profile (role re-read
   every request) and applies the role/ban guards before the page renders.
2. Browser `fetch('/api/...')` → `[...path].ts` → Hono. Hono resolves the same cookie, then
   `requireAuth` (logged in and not banned) / `requireAdmin` gate each route; Zod validates; Prisma.
3. Sign-up creates an unverified profile and a `VERIFY_EMAIL` OTP; `/verifikasi` consumes it, sets
   `emailVerifiedAt`, creates a session. Login refuses unverified accounts (redirect to
   `/verifikasi?belum=1`). Forgot/change password use `RESET_PASSWORD` OTPs; reset revokes all
   sessions, change revokes all but the current one.
4. Image upload: multipart → Sharp → WebP → MinIO key `projects/<uuid>.webp` → URL
   `/uploads/projects/<uuid>.webp` in `project_images`; the `/uploads` route proxies from MinIO.
5. Contact form → `contact_messages` row → notification printed to the terminal (failure logged, message kept).

## Constraints & conventions
- **Everything is local and ephemeral.** Docker Postgres + MinIO are recreated and seeded on every
  `./dev.sh` start and wiped on shutdown. Agents may run `prisma db push`, `./dev.sh admin`; starting
  `./dev.sh`/`./dev.sh db` or running `./dev.sh down` wipes the shared stack, so not while the owner's
  session is up (typed
  confirmation). The pre-bash hook blocks DB-writing commands only if `.env`'s `DATABASE_URL` host is
  not local. Agents never point `DATABASE_URL` at a non-local database and never send real email
  outside an owner-requested check (tests use the outbox).
- **Auth invariants:** never store or log a plaintext password, session token or OTP; compare with
  `timingSafeEqual`; keep login failure messages identical for unknown email and wrong password;
  emails are stored lowercase (`normalizeEmail`) — every lookup normalises first.
- **Schema changes:** edit `prisma/schema.prisma` → (hook validates and regenerates the client) →
  `./dev.sh db` (or `npx prisma db push`). `db push` drops columns with their data; say so. There are
  no migration files. Every start is a fresh database, so schema changes never meet old data.
- **API error contract:** every `:id` route runs `validId` (non-UUID → 404) after the auth guards;
  `onError` maps malformed JSON → 400, Prisma P2025/P2023 → 404, P2002 → 409, P2003 → 400. A 500
  means a real bug. Redirect targets (`?next=`, `?dari=`) go through `safeRedirectPath`.
- **Image URLs:** `project_images.url` / `projects.cover_url` are `/uploads/...` (MinIO, admin uploads)
  or external `https://upload.wikimedia.org/...` (seed only). `deleteImage` touches MinIO only for
  `/uploads/` keys. Wikimedia throttles unidentified scripts hard — never bulk-fetch those URLs from
  this machine (it got 10-minute IP blocks while curating); the browser loads them normally.
- **Volume:** the seed is sized like a long-running site (12,000 reviews). Any admin list that can
  grow (reviews, users) is paginated; measured against the seed before the change, the approved
  reviews tab was 38 MB / ~0.95 s, now ~160 KB / ~17 ms. Keep new list pages paginated.
- **Projects are never deleted** (no `DELETE /api/projects/:id`); hiding is `isPublished = false`.
- **Roles:** Guest, Registered User (`USER`), Admin (`ADMIN`) in `profiles.role`; banned accounts are
  refused by both the middleware and the API. Every new API route declares its guard explicitly.
- **Reviews:** one per user per project; rating 1–5 enforced in the app layer; moderated.
- **Password rules** live once in `src/lib/auth.ts` and are mirrored by `PasswordField`.
- **Language:** UI copy, error messages and code comments are Bahasa Indonesia. Harness docs English.
- **Secrets:** server-only env (`DATABASE_URL`, `MINIO_SECRET_KEY`) never reaches client code; only
  `PUBLIC_*` may (none exist today). `.env` is never committed; `.env.example` holds local-only
  defaults and fake `example.test` addresses.
- Native packages `sharp` and `@prisma/client` are SSR-external in `astro.config.mjs`; keep them so.
- No CI/CD, deploy manifests or cloud infra in this repo; local Docker Compose only.

## Gates available today
- `npm test` — `tests/run.sh`: Docker Postgres + MinIO up, separate DB `accent_bali_test` (schema
  synced, never reset — Prisma refuses `--force-reset` from AI agents; data is RUN_ID-tagged
  instead), dev server on :4399 with MinIO bucket `accent-bali-test`, then `node --test` over
  `tests/unit/*.test.mjs` (pure functions, imports `.ts` via Node type stripping) and
  `tests/e2e/*.test.mjs` (HTTP with cookie jar; OTP codes from `MAIL_OUTBOX_DIR`, email itself
  not tested — owner decision; fake
  `example.test` data). 93 tests, ~8 s. Helpers refuse to run unless `DATABASE_URL` is `*_test`.
  `npm run test:unit` needs no Docker.
- `npm run build`, `npx tsc --noEmit` (`.ts` only) — 0 errors.
- `astro check` — 0 errors; needs `@astrojs/check@0.9.4` + `@astrojs/language-server@2.16.16`
  installed `--no-save` (newer language-server versions crash on this Astro compiler). The 3
  remaining hints are false positives (variables used only inside a frontmatter `return`).
- No linter or formatter.

## Open decisions
- **`@astrojs/check` as a dev dependency** — would make `.astro` type-checking a standing gate.
  Owner's call (pin the versions above).
