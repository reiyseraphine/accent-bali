# Gate policy — full coverage at lower cost

Ported from the sales-ai harness (originally solution-navigator-v2) and re-scoped for accent-bali on
2026-12-20. The goal is to cut gate wall-clock **without removing a gate that can catch something**.
Every rule below states what it would miss, so it can be audited.

## Gates in this repo
One npm package (Astro 5 SSR + Hono + Prisma), no workspaces, local Docker Postgres. Measured
2026-12-21 on the owner's laptop: `astro build` server step ~1 s after warm-up; others unmeasured.
Replace the "Cost" column as numbers come in — numbers from another repo are not evidence here.

| Gate | Command | Cost | Covers |
|---|---|---|---|
| build | `npm run build` | a few seconds | `astro build`: `.astro` templates, imports, SSR bundle |
| typecheck | `npx tsc --noEmit` | unmeasured | `.ts` files only (`src/api`, `src/lib`, `src/middleware.ts`) — not `.astro` |
| prisma schema | `npx prisma validate` | seconds | runs automatically from the PostToolUse hook on `schema.prisma` edits |
| schema sync | `./dev.sh db` | seconds | local Postgres up + `prisma db push`; needs Docker running |
| test | `npm test` | ~7 s run + server start | unit + e2e (78), separate `accent_bali_test` DB, Docker needed; email not tested |
| lint / format | — | — | no command exists; report SKIPPED |

## Rule 1 — run what the change can break
`git diff --name-only <base>...HEAD` decides.
- `.ts` changed ⇒ typecheck **and** build (pages import `src/lib` and `src/api`).
- Only `.astro` / `.css` changed ⇒ build. Typecheck cannot see `.astro`, so it adds nothing.
- `prisma/schema.prisma` changed ⇒ `prisma validate` + `prisma generate`, then typecheck and build
  (the regenerated client changes every query's types).
- `package.json` / `package-lock.json` / `astro.config.mjs` / `tsconfig.json` changed ⇒ `npm ci`,
  then all gates.
- Docs only (`*.md`) ⇒ no gate.

## Rule 2 — do not run gates concurrently with each other
`astro build` and `tsc` both load the whole project; on a laptop they slow each other down. Run them
one at a time.

## Rule 3 — re-verify on the merged tree only when the merge can actually interact
When a branch is ready and `dev` has advanced, compute the interaction first:

```sh
git diff --name-only <branch-base>..dev > /tmp/dev-moved
git diff --name-only dev...<branch> > /tmp/branch-touched
comm -12 <(sort /tmp/dev-moved) <(sort /tmp/branch-touched)
```

- **Empty intersection AND neither side touches a shared artefact** (`prisma/schema.prisma`,
  `src/styles/global.css`, `src/api/index.ts`, `src/lib/*`, `package-lock.json`) ⇒ the branch's own
  green gates stand. Merge without re-running.
- **Otherwise ⇒ merge `dev` into the branch and re-run the affected gates there.** Two branches editing
  the single API file or the shared stylesheet merge cleanly and wrong; this is the defence.

## Rule 4 — never run a green gate twice
Cite the earlier run instead. Re-run only the gates whose inputs changed since.

## Rule 5 — a pre-existing red is confirmed in 3 runs, not 8
To classify a red as pre-existing rather than caused by the change: check the diff touches no file in
its path, then run it in isolation **3 times**. Three clean isolation runs plus a clean diff is
sufficient. **But**: if it passes in isolation, diagnose *why* before filing it as flaky.

## What no gate here can catch
Client-side JavaScript in `.astro` pages (buttons, fetch calls, drag-and-drop) — the e2e suite
drives the server over HTTP, not a browser. Check UI behaviour by reading the script against the
API contract, and say so.

`typecheck` and `astro check` were brought to 0 errors on 2026-12-21; any new error is a regression.
