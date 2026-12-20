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
  auth: supabase-auth-cookie
  storage: supabase-storage
  deploy: none-local-docker-compose
integrations: [supabase, resend]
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
All UI copy is Bahasa Indonesia. The database starts empty: no seed data; everything is entered
through the dashboard.

## Components
One Astro 5 app, `output: 'server'`, `@astrojs/node` standalone adapter, port 4321. No monorepo.

- `docker-compose.yml` — one service, `postgres` (`postgres:16-alpine`, container
  `accent-bali-postgres`), bound to `127.0.0.1:${POSTGRES_PORT:-5433}`, volume
  `accent-bali_postgres-data`, `pg_isready` healthcheck. Credentials from `.env` (`POSTGRES_*`).
- `dev.sh` — bare `./dev.sh`: Docker check → `.env` from `.env.example` if missing → `npm install` if
  needed → compose up → wait healthy → `prisma db push` → `npm run dev` in the foreground; Ctrl+C or
  the app exiting runs `docker compose down` (volume kept). Subcommands: `db` (database only,
  detached), `status`, `logs`, `psql`, `down`, `reset` (drops the volume after typed confirmation).

- `src/pages/` — server-rendered Astro pages. Public: `index`, `portfolio/`, `about`, `contact`.
  Auth: `masuk`, `daftar`, `verifikasi`, `lupa-password`, `keluar.ts`, `akun-dibekukan`.
  User: `profil`, `aktivitas`. Admin: `admin/` (dashboard, `proyek/`, `pengguna/`, `ulasan`, `pesan`,
  `profil`, kategori).
- `src/pages/api/[...path].ts` — catch-all that forwards every `/api/*` request to the Hono app.
- `src/api/index.ts` — the whole REST API (Hono, `basePath('/api')`): auth middleware, `requireAuth`,
  `requireAdmin`, Zod validation, Prisma access. The endpoint table in `README.md` is its contract.
- `src/middleware.ts` — Astro middleware: reads the Supabase session, calls `ensureProfile`, fills
  `Astro.locals` (`userId`, `role`, `fullName`, `email`, `isBanned`), guards `/admin`, redirects
  banned accounts to `/akun-dibekukan`, keeps admins off `/profil` and `/aktivitas`. Skips `/api/*`
  (the Hono middleware does its own check).
- `src/lib/` — `prisma.ts` (singleton client, `DATABASE_URL`), `supabase.ts` (cookie-bound SSR client for Astro and
  for Hono, plus the service-role `supabaseAdmin`, bucket `portfolio`), `auth.ts` (password rules
  shared by client and server, `ensureProfile`), `image.ts` (Sharp → WebP, upload/delete in
  Storage), `email.ts` (Resend notifications), `utils.ts` (slug, date format).
- `src/components/` — Astro components: `ProjectCard`, `ProjectForm`, `Stars`, `PasswordField`,
  `OtpBoxes`, `ResendOtp`, `Popup`, `FormGuard` (client-side form checks; submit is never disabled).
- `src/layouts/` — `MainLayout` (public; black admin quick-bar when an admin browses),
  `AdminLayout` (dashboard sidebar).
- `src/styles/global.css` — the design system: shared classes and CSS custom properties. Page-level
  styles that repeat belong here, not copied across pages.
- `prisma/schema.prisma` — single source of truth for the database and the ERD in the thesis report.
  Six models: Profile, Category, Project, ProjectImage, Review, ContactMessage.
- `scripts/dummy-messages.mjs` — writes demo contact messages into the (local) database.

## Data flow
1. Browser → Astro page (SSR). Middleware resolves the Supabase session from cookies, ensures a
   `profiles` row, and applies the role/ban guards before the page renders.
2. Browser `fetch('/api/...')` → `[...path].ts` → Hono. Hono resolves the session from the request
   cookies, ensures the profile, then `requireAuth` (logged in and not banned) / `requireAdmin`
   gate each route. Input is validated with Zod; data goes through Prisma.
3. Auth (sign-up, 6-digit email OTP, password reset) is Supabase Auth. The OTP depends on the
   Supabase email templates using `{{ .Token }}` (SETUP.md 2.1).
4. Image upload: multipart → Sharp → WebP → Supabase Storage bucket `portfolio` (service role) →
   URL stored in `project_images`.
5. Contact form → `contact_messages` row (with `author_id`) → Resend notification to
   `CONTACT_TO_EMAIL`.

## Constraints & conventions
- **Database is local Docker Postgres; Auth and Storage stay on Supabase** (owner decision
  2026-12-21). `DATABASE_URL` points at `localhost:5433`; no `DIRECT_URL`, no pgbouncer. Data in the
  local DB is disposable dev data: agents may run `prisma db push`, `./dev.sh db`, `./dev.sh reset`
  is still the owner's (interactive confirmation). The pre-bash hook blocks DB-writing commands only
  if `.env`'s `DATABASE_URL` host is not local. Nothing was migrated from the old Supabase database.
- **Profiles vs Supabase Auth:** `profiles.id` equals the Supabase `auth.users.id`, but the two now
  live in different databases, so there is no FK and no cascade. `ensureProfile` recreates a missing
  profile on first use (role `USER`); a fresh local DB needs the admin role set again.
- **Schema changes:** edit `prisma/schema.prisma` → (hook validates and regenerates the client) →
  `./dev.sh db` (or `npx prisma db push`) syncs the local DB. `db push` drops columns with their
  data; say so in the change. There are no migration files.
- **Projects are never deleted** (no `DELETE /api/projects/:id`); hiding is `isPublished = false`.
- **Roles:** Guest, Registered User (`USER`), Admin (`ADMIN`), stored in `profiles.role`; banned
  accounts (`is_banned`) are refused by both the middleware and the API. Every new API route
  declares its guard explicitly.
- **Reviews:** one per user per project (`@@unique([projectId, authorId])`); rating 1–5 enforced in
  the app layer; status PENDING → APPROVED/REJECTED by an admin before it is shown.
- **Password rules** live once in `src/lib/auth.ts` and are mirrored by `PasswordField`; change both
  together.
- **Language:** UI copy, error messages and code comments are Bahasa Indonesia, matching the
  existing code. Harness docs stay English.
- **Secrets:** server-only env (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `DATABASE_URL`)
  never reaches client code; only `PUBLIC_*` may. `.env` is never committed; `.env.example` holds
  names, the local-only Postgres defaults, and empty Supabase/Resend values.
- Native packages `sharp` and `@prisma/client` are SSR-external in `astro.config.mjs`; keep them so.
- No CI/CD, deploy manifests or cloud infra in this repo; local Docker Compose only; gates run locally.

## Gates available today
`npm run build` (astro build) is the only real gate. `typecheck` in the profile is `npx tsc --noEmit`,
which checks `.ts` files only, not `.astro`. There is no test runner, linter or formatter.

## Open decisions
- **Type-checking `.astro` files** — `astro check` needs `@astrojs/check` added as a dev dependency
  (version unverified). Owner's call; until then `.astro` type errors surface only through the build.
- **Test runner** — none installed. Black-box testing in the report is manual, driven by the endpoint
  table in `README.md`. Adding one (e.g. Vitest for `src/lib/*` and the Hono app via `app.request()`)
  needs an ADR and a dependency check first.
