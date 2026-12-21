# Accent Bali — Sistem Informasi Manajemen Portofolio

> Classification: INTERNAL

Final-project (Tugas Akhir, S1 Sistem Informasi, ITB STIKOM Bali) web app: a portfolio site for
Accent Bali Architecture with registered-user reviews and contact messages, and an admin dashboard.
The `.claude/` harness was copied from `sales-ai` on 2026-12-20 and re-scoped to this repo; none of
that project's backlog, sessions or decisions came with it.

## Project context

- **Docs:** `README.md` (stack, folder map, roles, the API endpoint table), `SETUP.md` (install from
  scratch: Homebrew, Node, Docker, `./dev.sh`, first admin), `REVISI.md` (the revision
  list and why each change was made). These are written in Bahasa Indonesia for the student and the
  thesis report; keep them that way.
- **Order of authority:** backlog spec → `docs/adr/` (create on first ADR) → `REVISI.md` (settled
  revision decisions) → `README.md` → `.claude/ARCHITECTURE.md` → this file's general rules.
- **Stack:** Astro 5 (SSR, `@astrojs/node` standalone) · Hono 4 mounted at `/api` through
  `src/pages/api/[...path].ts` · Prisma 6 · PostgreSQL 16 in local Docker (`docker-compose.yml`,
  `./dev.sh`) · in-app auth (scrypt passwords, DB sessions, 6-digit email OTP) · no email service: every email is
  printed to the dev-server terminal · images in MinIO (S3, Docker) · Sharp (WebP) · Zod. TypeScript, npm.
  Everything runs locally; no online service is used.
- **Architecture explainer for the owner:** root `ARCHITECTURE.md` (Bahasa Indonesia). Keep it in step
  with `.claude/ARCHITECTURE.md` when components or the dev setup change.
- **Thesis artefacts depend on the code:** the ERD comes from `prisma/schema.prisma` (eight models),
  the DFD and black-box test cases from the endpoint table in `README.md`. When a route or model
  changes, update that table and say so — the report is built from it.
- **Research policy:** confirm every package on the npm registry before adding it (permissive
  licence, pinned version); never add a dependency without the owner agreeing, since the student
  has to explain every one.

## Layout

```
docker-compose.yml       local PostgreSQL 16 (127.0.0.1:5433) + MinIO (S3 :9000, console :9001)
dev.sh                   ./dev.sh = DB up + schema push + npm run dev; Ctrl+C stops both
.env.example             env names + local-only Postgres defaults (copied to .env by dev.sh)
ARCHITECTURE.md          architecture explainer in Bahasa Indonesia (for the owner and the report)
prisma/schema.prisma     database schema (single source of truth, ERD)
src/api/index.ts         the whole REST API (Hono): auth middleware, requireAuth/requireAdmin, Zod
src/middleware.ts        Astro guard: session → profile → locals, /admin, banned, admin redirects
src/lib/                 auth (password rules, scrypt), session (cookie ↔ sessions table), otp,
                         mailer (prints email to the terminal; MAIL_OUTBOX_DIR in tests), email (contact notification), storage (MinIO client), image (Sharp → MinIO), prisma, utils
src/pages/uploads/       serves images from MinIO (strict uuid.webp path pattern)
src/pages/               public, auth, user (profil, aktivitas) and admin/ pages
src/components/          shared Astro components (PasswordField, OtpBoxes, ResendOtp, Popup, FormGuard…)
src/styles/global.css    the design system
scripts/seed.mjs         seeder: temp/*.json (anonymised) + deterministic synthetic data → DB
scripts/seed-images.json curated Wikimedia Commons photo URLs + creator + license (seed images)
scripts/seed-fixtures.mjs  seeded PRNG + word lists for synthetic users/projects/reviews/messages
temp/                    seed source exports (gitignored)
.claude/                 harness: rules, agents, commands, skills, hooks, backlog, runner
```

Commands (canonical list: `.claude/project-profile.json`): `npm install` · `npm test` (unit + e2e,
needs Docker; own DB `accent_bali_test`, port 4399) · `npm run test:unit` · `npm run build` ·
`npx tsc --noEmit` (`.ts` only) · `./dev.sh db` (start DB + sync schema, detached) · `./dev.sh down`.
Bare `./dev.sh` and `npm run dev` are foreground servers — background only (a hook blocks them in the
foreground). No linter or formatter. New behaviour gets a test in `tests/` (node:test, no new deps).
After a schema change, a dev server that was already running keeps the old Prisma Client — restart it.

## Project rules

- **Everything runs locally; dev data is ephemeral.** `./dev.sh` wipes and recreates
  Postgres + MinIO and seeds on every start, and wipes them on Ctrl+C / `./dev.sh down` (owner
  decision 2026-12-21). Seed volume: 120 projects, ~500 accounts, 12,000 reviews (100 per project),
  300 messages, ~700 project images as Wikimedia Commons URLs (not MinIO), ~1 s. Logins: `admin@example.test` / `Admin12345`; every other account
  `Pengguna123`. Long admin lists must stay paginated (reviews 25/page, users 50/page). Image URLs are either
  `/uploads/...` (MinIO, admin uploads) or external `https://upload.wikimedia.org/...` (seed only);
  code must handle both and only ever delete MinIO objects for `/uploads/` URLs.
  all of it is disposable dev data, so agents may push the schema, write to the DB and use
  `./dev.sh db|admin`. Starting `./dev.sh` wipes the shared stack, so never start it while the owner's
  session is running. If
  `.env`'s `DATABASE_URL` ever points off this machine, a hook blocks DB-writing commands. Never
  point `DATABASE_URL` at a non-local database. Schema edits: a hook validates and regenerates
  the client; name any column or table `db push` would drop.
- **Auth invariants:** never store or log plaintext passwords or session tokens, and never store OTP
  codes in plaintext (hash them). The one sanctioned exception: `src/lib/mailer.ts` prints OTP emails
  to the dev-server terminal (owner decision 2026-12-21, no email service) — no other log, and it
  must be replaced by real delivery before any production use; compare secrets with `timingSafeEqual`; identical failure message for unknown email and
  wrong password; normalise emails to lowercase before every lookup; password reset revokes all
  sessions; failed logins go through `loginThrottle` (lockout) — never bypass it.
- **Security boundaries:** every new API route declares its guard (`requireAuth`, `requireAdmin`, or
  public on purpose) and validates input with Zod. Banned users are refused by both the middleware and
  the API. Server-only env (`DATABASE_URL`, `MINIO_SECRET_KEY`) never reaches client code;
  only `PUBLIC_*` env may.
- **Settled product rules (REVISI.md):** categories come from seed data and have no admin page or
  menu entry (owner decision 2026-12-21); projects are never deleted (draft hides them); one review
  per user per project, moderated before it shows; submit buttons are never disabled; typed values
  survive server errors; password rules live in `src/lib/auth.ts` and are mirrored by
  `PasswordField`; no third-party login.
- **Language:** UI copy, API error messages and code comments are Bahasa Indonesia, matching the
  existing code. Harness files stay English.
- **UI:** reuse `global.css` classes and variables and the shared components; repeated page styles
  move into `global.css`. Review UI changes with the `design-reviewer` agent.

## Data handling (Mekari — UU PDP 27/2022, ISO 27001/27701)

- The app stores personal data (`profiles`: name, email; `contact_messages`: name, email, phone).
  Never copy real rows into fixtures, docs, tests, logs or chat; describe them by shape.
- Fixtures and demo data are obviously fake: names like "Pengguna Contoh", emails on `example.test`,
  phones in an unassigned range. No real names, NIK/KTP, KK, NPWP, phone, email or bank numbers.
- Secrets come from env only. `.env` is gitignored; `.env.example` carries the local-only defaults
  (Docker Postgres, MinIO) — never a real key. Never write an API key into code,
  commands or commits; a key pasted into chat is exposed and must be rotated.
- No email is ever sent (owner decision 2026-12-21): `sendMail` prints to the terminal after
  stripping control characters (contact text is user input — terminal-escape injection). Tests set
  `MAIL_OUTBOX_DIR`, read OTP codes from it, and do not assert on email content.
  A committed secret must be rotated, not just removed.

# Project Harness

This repo runs the universal Claude Code harness (v0.2.1, carried over from sales-ai):
stack-agnostic, scaled to fit by this repo's manifest. Detect, never assume.

## How this repo is configured
- **Detected profile** — `.claude/project-profile.json` (auto; refresh via /profile). Canonical
  build/typecheck/dev commands live there. NEVER hardcode a toolchain command that the profile provides.
- **Manifest** — `.claude/ARCHITECTURE.md`: fullstack-app, prototype, monolith, rigor **`lean`**
  (written 2026-12-20). Rigor scales the testing/style/verification rules.
- **Agent tuning** — `.claude/agents-config.json` (applied via `node .claude/harness/lib/apply-agents-config.js`).
- **Repo hooks** — `.claude/hooks/prisma-schema.sh` (validate + regenerate on schema edits); the
  non-local-database guard and the `./dev.sh` foreground guard live in `.claude/harness/hooks/pre-bash.js`.

## Branching SOP — read before any git operation
**`main` is untouchable** by agents: never commit, push, or merge to it. **`dev` is the integration
branch** (cut it from `main` the first time it is needed); work happens on feature branches cut from
`dev`, which reach `dev` by PR or by the sprint lead's local `--no-ff` merge after gates pass. `dev`
reaches `main` only by a PR the owner merges. Full rules: `.claude/rules/git.md`.

## Autonomous sprints — not yet confirmed for this repo
The harness supports fully autonomous sprints (owner gives scope and parallelism only; the `arbiter`
decides everything else under `.claude/harness/decision-doctrine.md`). That standing instruction came
from sales-ai and has **not** been confirmed for accent-bali. Until the owner confirms it here (record
the date in this section), `/sprint` asks once at start. Hard limits always apply (doctrine §3). Organisation data-handling rules always apply.

## Deployment is not ours — do not build it
This repo ships the app and local-dev tooling only. Never author CI/CD pipelines, deploy manifests,
or cloud resources, and never run a deploy, release or registry push. If a task needs hosting,
document the requirement in `docs/deployment-plan.md` (create it when first needed) — do not build it.

## Rules (always in effect)
@.claude/rules/core.md
@.claude/rules/testing.md
@.claude/rules/style.md
@.claude/rules/git.md
@.claude/rules/orchestration.md
@.claude/rules/context.md

## Workflow quick map
- New feature: /plan → confirm → implement (/tdd once a test runner exists) → /code-review → /verify pre-pr
- UI polish or audit: `ui-ux` skill, then `design-reviewer`
- Broken build: /build-fix · Cleanup: /refactor-clean · Docs drift: /update-docs (README endpoint table!)
- Verification gate (before "done", before PR): /verify [quick|pre-commit|full|pre-pr]
- Session state persists via hooks to `.claude/sessions/`; milestones: /checkpoint; extract patterns: /learn
- Harness code changes: `bash .claude/harness/test.sh`

## SDLC (backlog-driven delivery)
Specs in `.claude/backlog/` (format: backlog-spec skill); the backlog is empty. Define with /feature,
manage with /backlog. Execute: **/sprint** (parallel agent team) or **/run-backlog** (headless
worktree sessions). Review with /sprint-review.

**Deciding is delegated.** Blockers go to a decision authority ruling under
`.claude/harness/decision-doctrine.md` — security first, then long-term architecture. Attended, that
is the `arbiter` agent; unattended, the supervisor's decide pass. Every ruling is written into the
item spec and journalled.

**Status authority** — agents may resolve an open question, clear a stale `blocked`, flip a spec to
`ready` (reset `attempts: 0`), and flip it to `done` once it is merged into `dev` with gates green on
the merged tree; always say why in the commit body, naming the actor.

## Learned skills
`.claude/skills/learned/` accumulates repo-specific patterns via /learn — check it when a problem feels familiar.
