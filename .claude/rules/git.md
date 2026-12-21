# Git Rules

## Branching SOP (non-negotiable)

`main` → `dev` → feature branches. Work flows one way, upward, by PR only.

- **`main` is UNTOUCHABLE.** Never commit to it, never push to it, never merge into it locally. No exceptions, including "solo docs/config tweaks" — that earlier carve-out is withdrawn. `main` changes only when a PR from `dev` is merged, by a human, in the host UI.
- **`dev` is the integration branch.** It does not exist yet: cut it from `main` the first time work needs integrating (`git switch -c dev main`, then `git push -u origin dev` if a remote exists). Feature branches reach `dev` either by PR or — once the owner has confirmed autonomous sprints for this repo (CLAUDE.md) — by the sprint lead merging locally with `git merge --no-ff` once the item's gates pass on the merged tree, then pushing `dev`. Never into `main`.
- **All work happens on a feature branch.** Never commit directly to `dev`; branch from it (`feat/…`, `fix/…`, `harness/<id>` for backlog items), then merge back as above. The only commits on `dev` itself are `--no-ff` merge commits and backlog status/journal commits made by the sprint lead at integration time.
- **Pushing:** agents may push `dev` and feature branches (`git push origin dev`, `git push -u origin <branch>`) without asking. Never push `main`.
- **Release is `dev` → `main`, by PR.** That is the only path into `main`.
- If asked to "merge to main" or "push main", stop and say this rule applies — open the PR instead.

Practical notes:
- Branch feature work **from `dev`**, not from `main`, so you start with what is already integrated.
- `pull.rebase` is `true` in this repo's global config, which will silently rebase a merge-heavy branch onto its own ancestor and re-raise settled conflicts. Use `git pull --ff-only` on shared branches.

## Everything else

- **Conventional commits**: `<type>: <description>` — types: feat, fix, refactor, docs, test, chore, perf, ci. Imperative, specific, body only when the why isn't obvious.
- **Commit only when asked** (interactive sessions) or when the workflow requires it (backlog runs, /sprint, /checkpoint). Sprints commit, merge to `dev` and push autonomously. Never `git add -A` blindly — stage what belongs to the change.
- **No force-push to `main` or `dev`** (hook enforces for the default branch). Feature branches: `--force-with-lease` only.
- **PRs**: summarize from the full branch diff (`git diff dev...HEAD` for a feature branch, `git diff main...dev` for a release), not the last commit. Include test evidence. Reference the backlog item/issue.
- **Pre-commit review**: run `/verify pre-commit` scope; check the diff yourself for secrets and debug artifacts — hooks are the net, not the excuse.
- Never rewrite published history or amend other people's commits.
