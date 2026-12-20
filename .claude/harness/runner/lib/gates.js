#!/usr/bin/env node
/**
 * Verification gates for the unattended supervisor.
 *
 * The gate COMMANDS always come from the detected profile
 * (.claude/project-profile.json) — never hardcoded here, so a toolchain change
 * is picked up by /profile rather than by editing the harness.
 *
 * Ordering is deliberate and cheapest-signal-first: typecheck fails in seconds
 * and explains itself, lint next, the suite last. A red typecheck makes the
 * suite's output noise, so we stop at the first failure by default.
 *
 * Zero-dep. Never throws — a gate that cannot run is reported as a failure with
 * its reason, because "the gate did not run" must never read as "the gate passed".
 */
'use strict';

const path = require('path');
const u = require('../../lib/utils');

/** Cheapest signal first; a failure here makes every later gate's output noise. */
const GATE_ORDER = ['typecheck', 'lint', 'test'];

/** Gates take far longer than utils' 60s default — a full suite is minutes. */
const DEFAULT_GATE_TIMEOUT_MS = 30 * 60 * 1000;

/** How much of a failing gate's output to keep. Enough to diagnose, not a transcript. */
const TAIL_LINES = 60;

function profileCommands(repoDir) {
  const profile = u.readJson(path.join(u.claudeDir(repoDir), 'project-profile.json'));
  return (profile && profile.profile && profile.profile.commands) || {};
}

function tail(text, lines = TAIL_LINES) {
  return String(text || '').split('\n').slice(-lines).join('\n');
}

/**
 * Run the profile's gates in order.
 *
 * opts: { only?: string[], stopOnFirstFailure?: boolean, timeoutMs?: number }
 * @returns {{ok: boolean, results: Array<{name, cmd, ok, skipped, tail}>, failed: string[]}}
 */
function runGates(repoDir, opts = {}) {
  const {
    only = GATE_ORDER,
    stopOnFirstFailure = true,
    timeoutMs = DEFAULT_GATE_TIMEOUT_MS,
  } = opts;

  const commands = profileCommands(repoDir);
  const results = [];
  let ok = true;

  for (const name of GATE_ORDER) {
    if (!only.includes(name)) continue;
    const cmd = commands[name];
    if (!cmd) {
      // A gate the profile does not define is genuinely absent (this repo has no
      // backend lint script, for instance) — not a silent pass, but not a failure.
      results.push({ name, cmd: null, ok: true, skipped: true, tail: 'not defined by the profile' });
      continue;
    }
    // CI=true keeps watch-mode runners from hanging the supervisor forever.
    const res = u.run(cmd, { cwd: repoDir, timeout: timeoutMs, env: { ...process.env, CI: 'true' } });
    results.push({ name, cmd, ok: res.ok, skipped: false, tail: res.ok ? '' : tail(res.output) });
    if (!res.ok) {
      ok = false;
      if (stopOnFirstFailure) break;
    }
  }

  return { ok, results, failed: results.filter((r) => !r.ok).map((r) => r.name) };
}

/**
 * Install dependencies for every package whose manifest or lockfile the merge
 * changed.
 *
 * Learned the hard way integrating item 077: it added @tanstack/react-virtual,
 * and the base worktree's node_modules predated the merge — so typecheck failed
 * with "cannot find module" and 78 test files went red. That reads exactly like
 * a catastrophic regression and is really a missing `install`. Gates run on the
 * merged tree, so the merged tree's dependencies must be on disk first.
 *
 * @param changedFiles paths the merge touched, repo-relative
 * @returns {Array<{dir, cmd, ok, tail}>} one entry per install actually run
 */
function syncDependencies(repoDir, changedFiles, opts = {}) {
  const profile = u.readJson(path.join(u.claudeDir(repoDir), 'project-profile.json'));
  const managers = (profile && profile.profile && profile.profile.packageManagers) || {};
  const js = managers.js;
  if (!js) return [];

  // A lockfile or manifest identifies the package root that needs installing.
  const MANIFESTS = /(^|\/)(package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb)$/;
  const dirs = new Set();
  for (const f of changedFiles || []) {
    if (MANIFESTS.test(f)) dirs.add(path.dirname(f));
  }
  if (!dirs.size) return [];

  // pnpm workspaces install from the root; a per-package install is still safe
  // and is what a non-workspace monorepo needs, so install each changed dir.
  const installFlag = js === 'pnpm' || js === 'npm' || js === 'yarn' ? '--frozen-lockfile' : '';
  const results = [];
  for (const dir of dirs) {
    const cwd = path.join(repoDir, dir);
    if (!u.exists(path.join(cwd, 'package.json'))) continue;
    // Fall back to a non-frozen install: a lockfile the merge itself rewrote can
    // legitimately disagree with the manifest until it is regenerated.
    let res = u.run(`${js} install ${installFlag}`.trim(), { cwd, timeout: opts.timeoutMs || 10 * 60 * 1000 });
    if (!res.ok) res = u.run(`${js} install`, { cwd, timeout: opts.timeoutMs || 10 * 60 * 1000 });
    results.push({ dir, cmd: `${js} install`, ok: res.ok, tail: res.ok ? '' : tail(res.output) });
  }
  return results;
}

/** One-line-per-gate summary for a journal entry. */
function summarize(gateResult) {
  return gateResult.results
    .map((r) => `${r.name}: ${r.skipped ? 'n/a' : r.ok ? 'pass' : 'FAIL'}`)
    .join(', ');
}

module.exports = { runGates, syncDependencies, summarize, profileCommands, GATE_ORDER };
