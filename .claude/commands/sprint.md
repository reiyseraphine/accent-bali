---
description: Autonomous sprint — run backlog items with a fixed number of parallel workers in isolated worktrees; decide, review, merge to dev and push without asking. The owner gives only scope and parallelism.
argument-hint: "<item ids or range, e.g. 001-009> [parallel N]"
---

# /sprint

**Autonomy is carried over from sales-ai and not yet confirmed here.** If CLAUDE.md does not record
the owner's confirmation, ask once before Setup, then never again during the sprint. The owner provides two things — the
**scope** (item ids) and the **parallelism** (N concurrent workers). You are the sprint lead with full
authority: ratify, decide, review, approve, merge to `dev`, push. Never ask the owner mid-sprint
(CLAUDE.md "Autonomous sprints"; `.claude/harness/decision-doctrine.md` §3). Questions go to the
`arbiter`; its ruling is final and recorded.

## Setup
1. Load the scoped items. Any that are `draft` and pass the Definition of Ready → flip to `ready`
   (actor: sprint lead, owner-scoped sprint) in one commit on a short-lived branch merged to `dev`.
   Items failing DoR → fix the spec yourself (the spec is yours to amend) or park with a reason.
2. Build the dependency graph inside the scope (plus `done`/merged items outside it). Where a declared
   dependency is not real, remove it with a one-line reason in the spec's Notes — parallelism is worth
   recovering, false parallelism is not (two workers must never build on code that does not exist yet).
3. Make sure local prerequisites are up (Node 18+, `node_modules`, a `.env` in the main checkout).
   Starting local tooling is fine; never stop processes you did not start.

## Execution — a rolling pool, not batches
4. Keep **N workers running at all times** while unblocked items remain. The moment a slot frees,
   start the next item whose dependencies are merged into `dev`. Never wait for a whole batch.
   If the dependency graph allows fewer than N, run as many as it allows and say so once.
5. Per item: `git worktree add ../.harness-worktrees/<repo>/<id> -b harness/<id> dev` (cut from the
   current `dev`, which already holds merged dependencies). Spawn a `sprint-worker` (model/effort from
   `.claude/agents-config.json`, passed explicitly) in the background with: spec path, worktree, branch,
   manifest pointers, profile gate commands, the runner's working rules and definition of done
   (`.claude/harness/runner/run-backlog.js` buildPrompt), and item-specific facts (ports, services,
   files a sibling worker is editing).
   **Shared database (accent-bali):** one local Docker Postgres (compose project `accent-bali`,
   started by the lead with `./dev.sh db`) is shared by every worktree. Workers never run
   `./dev.sh down`/`reset` or `docker compose down`, and never run bare `./dev.sh` (it ends with a
   compose down). Only one in-flight item may change `prisma/schema.prisma`; it pushes the schema with
   `npx prisma db push` and names anything it drops. Supabase (Auth/Storage) stays off-limits (§3.6).
   Copy the main checkout's gitignored `.env` into the worktree (mode 600); never print it. Run
   `npm ci` in each new worktree before its first gate.
   **Reports carry no personal-data-shaped strings.** Tell workers to describe fixtures by shape
   ("a fake address on example.test", "a fake +62 mobile") and never paste email addresses, phone
   numbers, NIK/NPWP or card-like numbers into their final report — even obviously fake ones. An
   organisation PII filter can block such a report, which loses the worker's final message (work
   stays committed; the lead then verifies from the branch and the spec's evidence notes). Run `git worktree remove` and `git push` as separate commands (the
   pre-bash hook reads `--force` next to a push as a force-push).
6. **Worker returns QUESTION** → spawn the `arbiter` with the question, spec and what was tried. Append
   its spec amendment to the item's Notes, file its follow-ups as backlog items, and resume the worker
   with the ruling. If the ruling is a §3 hard limit, park that piece (follow-up item or `blocked` +
   `runs/<date>-DECISIONS.md`) and let the worker finish the rest.
7. **Worker returns DONE** → integrate immediately:
   - Verify the evidence: read the diff summary, spot-check the riskiest acceptance criteria yourself.
   - Run the matching reviewer(s) when the change warrants it (`security-reviewer` for auth, input,
     money, secrets; `design-reviewer` for UI). Blocking findings → resume the worker to fix them.
   - `git merge --no-ff harness/<id>` into `dev`; run the root gates on the merged tree; if red, fix
     forward on the item branch (resume the worker or `build-fixer`) — never merge a red tree, never
     weaken a gate.
   - Flip the spec to `done` (commit body names the actor), regenerate the index, push `dev` and the
     item branch, remove the worktree (branch stays). Start the next item.
8. Workers write only in their own worktree. Merge conflicts at integration are the lead's to resolve.

## Close
9. When the scope is exhausted: journal `.claude/backlog/runs/<date>-sprint.md` (items, evidence,
   rulings, parked hard limits, follow-ups filed), regenerate the index, push `dev`. Report to the owner
   once: what shipped, what was decided on their behalf, what was parked and why.

## Single-feature team mode (`feature <id>`)
Planner decomposes the item into parallelizable subtasks with mini acceptance criteria; run them as
above, then integrate into `harness/<id>` and run the full completion contract before merging to `dev`.
