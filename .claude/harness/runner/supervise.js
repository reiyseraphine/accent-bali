#!/usr/bin/env node
/**
 * The unattended SUPERVISOR — the loop that makes an overnight run finish
 * without a human in it.
 *
 * run-backlog.js builds items. It does not integrate them, it cannot answer a
 * blocker, and it exits when its selected batch is done. Left alone it produces
 * a pile of unmerged `harness/<id>` branches and a journal of open questions —
 * which is precisely what a human then spends a morning on.
 *
 * This process closes those three loops, forever, until the backlog is empty:
 *
 *   1. INTEGRATE — every item at `needs-review` is merged into the base branch,
 *      dependencies installed, gates run on the MERGED tree, and only then
 *      marked `done` and pushed. Red gates or an unresolvable conflict roll the
 *      base back and block the item instead of publishing damage.
 *   2. DECIDE — every `blocked` item gets an autonomous decision (recorded to
 *      the spec and the journal) and returns to `ready`, unless it falls in a
 *      reserved category, in which case it is escalated once and left alone.
 *   3. KEEP BUILDING — whenever ready work exists and no runner is alive, a new
 *      run-backlog.js is spawned. That is what maintains parallelism across
 *      batches: the builder exits at max_items, the supervisor starts the next.
 *
 * Self-healing properties, and their failure modes:
 *   - Survives its own crash: run under `supervise.sh`, which restarts it.
 *   - Survives the builder's death: respawns run-backlog.js next cycle.
 *   - Survives usage/rate limits: the builder already backs off without
 *     consuming attempts; the supervisor's own sessions fail closed (the item
 *     stays blocked/needs-review and is retried next cycle, never lost).
 *   - Survives the operator's session ending: nothing here talks to a terminal.
 *   - Does NOT retry an escalated decision or a poisoned item forever — both are
 *     recorded in the state file and skipped, so a permanent failure degrades to
 *     "left for the human" rather than an infinite token burn.
 *
 * Hard rules inherited from the harness: never touches the default branch,
 * never lowers a gate, never throws work away.
 *
 * Usage: node supervise.js [--poll SECONDS] [--once] [--quiet]
 */
'use strict';

const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');

const u = require('../lib/utils');
const backlog = require('./lib/backlog');
const worktree = require('./lib/worktree');
const headless = require('./lib/headless');
const integrate = require('./lib/integrate');
const decide = require('./lib/decide');
const gates = require('./lib/gates');

const REPO = path.resolve(__dirname, '../../..');
const STATE_FILE = path.join(u.runsDir(REPO), '.supervisor-state.json');
const PID_FILE = path.join(u.runsDir(REPO), '.supervisor.pid');

const args = process.argv.slice(2);
const POLL_SECONDS = Number(argValue('--poll') || 60);
const ONCE = args.includes('--once');
const QUIET = args.includes('--quiet');

/** A supervisor session (decide/resolve/repair) is bounded far tighter than a build session. */
const SESSION_TURNS = 60;
const SESSION_TIMEOUT_MIN = 30;

/** Give up on an item after this many failed integration attempts — poison-pill guard. */
const MAX_INTEGRATION_FAILURES = 2;

/** Autonomous decisions allowed per item before the owner has to look at it. */
const MAX_DECISIONS = 2;

function argValue(flag) {
  const i = args.indexOf(flag);
  return i === -1 ? null : args[i + 1];
}

function log(msg) {
  if (QUIET) return;
  process.stdout.write(`${u.dateTimeString()} ${msg}\n`);
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ---------- persistent state (survives a supervisor restart) ----------

function loadState() {
  const state = u.readJson(STATE_FILE) || {};
  // Defaulted field-by-field so a state file written by an older supervisor
  // (missing a newer counter) resumes instead of crashing the cycle on undefined.
  return {
    escalated: state.escalated || [],
    integrationFailures: state.integrationFailures || {},
    decisions: state.decisions || {},
    // Preserved explicitly: this is the crash-recovery record, and dropping it
    // here would silently disable recoverInFlight on the restart that needs it.
    inFlight: state.inFlight || null,
    cycles: state.cycles || 0,
    startedAt: state.startedAt || u.dateTimeString(),
  };
}
function saveState(state) { u.writeJson(STATE_FILE, state); }

function baseSha(repoDir = REPO) {
  const r = u.run('git rev-parse HEAD', { cwd: repoDir });
  return r.ok ? r.output.trim() : null;
}

/**
 * Undo a merge that landed but never finished being verified.
 *
 * integrateItem is transactional against its own failures, but not against the
 * process dying between `git merge` and the gates going green. That leaves an
 * UNGATED merge on the base branch, which the next cycle would mistake for an
 * already-integrated item and mark done without ever running a gate on it.
 *
 * Rolling back is only safe while the merge is unpublished — push is the last
 * step of a successful integration, so anything already on origin was gated and
 * must be left alone.
 */
function recoverInFlight(state, cfg, repoDir = REPO) {
  const inFlight = state.inFlight;
  if (!inFlight) return;
  delete state.inFlight;

  const head = baseSha(repoDir);
  if (!head || head === inFlight.baseHead) { saveState(state); return; }

  const onRemote = u.run(`git branch -r --contains ${head} --list origin/${cfg.base_branch}`, { cwd: repoDir });
  if (onRemote.ok && onRemote.output.trim()) {
    log(`[recover] item ${inFlight.id}: merge is already on origin/${cfg.base_branch} — gated before push, leaving it.`);
    saveState(state);
    return;
  }

  log(`[recover] item ${inFlight.id}: an ungated merge was interrupted — resetting ${cfg.base_branch} to ${inFlight.baseHead.slice(0, 8)}`);
  u.run('git merge --abort', { cwd: repoDir });
  u.run(`git reset --hard ${inFlight.baseHead}`, { cwd: repoDir });
  saveState(state);
}

// ---------- the session adapter ----------

/**
 * Run one bounded headless session and return its parsed result file.
 * Fails CLOSED: any failure returns null, and every caller treats null as
 * "leave the item where it is and try again next cycle" — never as success.
 */
function makeSessionRunner(cfg) {
  return async function runSession({ prompt, cwd, label }) {
    // A stale result file from an earlier session would be read as this one's answer.
    try { fs.unlinkSync(path.join(cwd, headless.RESULT_FILE)); } catch { /* none */ }
    const session = await headless.runSession({
      claudeBin: cfg.claude_bin || 'claude',
      prompt,
      cwd,
      timeoutMs: SESSION_TIMEOUT_MIN * 60000,
      maxTurns: SESSION_TURNS,
      allowedTools: cfg.allowed_tools,
      model: cfg.model,
      effort: cfg.effort,
      narrate: !QUIET,
      label,
      watchdogGraceMs: (cfg.watchdog_grace_seconds || 90) * 1000,
    });
    const result = headless.readResultFile(cwd);
    try { fs.unlinkSync(path.join(cwd, headless.RESULT_FILE)); } catch { /* none */ }
    if (session.rateLimited) {
      log(`[session] ${label}: rate limited — backing off ${cfg.rate_limit_sleep_minutes || 60}min`);
      await sleep((cfg.rate_limit_sleep_minutes || 60) * 60000);
    }
    return result;
  };
}

// ---------- the builder process ----------

function builderAlive() {
  try {
    const out = execSync('pgrep -f "run-backlog.js" || true', { encoding: 'utf8' });
    return out.split('\n').filter((l) => l.trim()).length > 0;
  } catch { return false; }
}

/**
 * Spawn a detached builder. Detached on purpose: if the supervisor is restarted
 * by its keepalive, an in-flight batch must not die with it.
 */
function spawnBuilder() {
  const logFile = path.join(u.runsDir(REPO), `${u.dateString()}-builder.log`);
  u.ensureDir(path.dirname(logFile));
  const fd = fs.openSync(logFile, 'a');
  const child = spawn(process.execPath, [path.join(__dirname, 'run-backlog.js')], {
    cwd: REPO,
    detached: true,
    stdio: ['ignore', fd, fd],
  });
  child.unref();
  log(`[builder] spawned pid ${child.pid} -> ${logFile}`);
}

// ---------- one supervision cycle ----------

async function cycle(cfg, state, runSession) {
  const specs = backlog.loadAll(REPO);
  const byStatus = (s) => specs.filter((x) => x.status === s);

  // --- 1. integrate everything finished ------------------------------
  // Serially and in dependency order: each merge changes the base the next one
  // is tested against, so a parallel integration would gate against a tree that
  // no longer exists.
  const finished = backlog.topoSort(byStatus('needs-review'));
  for (const spec of finished) {
    const failures = state.integrationFailures[spec.id] || 0;
    if (failures >= MAX_INTEGRATION_FAILURES) continue;

    // Crash-safety: record where base stood BEFORE the merge. integrateItem
    // rolls back its own failures, but it cannot roll back the process being
    // killed mid-gate — and a merge that landed without its gates would be
    // read as "already contained in base" next cycle and marked done unchecked.
    state.inFlight = { id: spec.id, baseHead: baseSha() };
    saveState(state);

    const result = await integrate.integrateItem(REPO, spec, cfg, { runSession, log });

    delete state.inFlight;

    if (result.status === 'integrated') {
      // Audit-trail guard: never credit `done` to code that is not on the
      // integration branch. Normally trivial (we just merged result.mergedAt),
      // but the "already contained in base" recovery path carries no mergedAt,
      // so this falls back to the spec's declared commit/pr_url and blocks a
      // close whose code the tree does not actually contain.
      const guard = backlog.closeGuard(spec, {
        repoDir: REPO, baseBranch: cfg.base_branch, sha: result.mergedAt,
      });
      if (!guard.ok) {
        state.integrationFailures[spec.id] = failures + 1;
        backlog.updateSpec(spec.file, { status: 'blocked' });
        decide.journalDecision(REPO, {
          id: spec.id, title: spec.title, status: 'escalated',
          escalationReason: `close guard: ${guard.message}`,
          blocker: { decision_needed: guard.message },
        });
        log(`[integrate] ${spec.id}: BLOCKED by close guard — ${guard.message}`);
        saveState(state);
        continue;
      }
      backlog.updateSpec(spec.file, { status: 'done' });
      backlog.regenIndex(REPO);
      await integrate.commitBookkeeping(REPO, `chore(backlog): close item ${spec.id} — ${spec.title}`);
      const push = await integrate.pushBase(REPO, cfg);
      log(`[integrate] ${spec.id}: DONE${push.ok ? ' and pushed' : ' (push failed — will retry next cycle)'}`);
      delete state.integrationFailures[spec.id];
    } else if (result.status === 'blocked') {
      state.integrationFailures[spec.id] = failures + 1;
      backlog.updateSpec(spec.file, { status: 'blocked' });
      decide.journalDecision(REPO, {
        id: spec.id, title: spec.title, status: 'escalated',
        escalationReason: `integration failed: ${result.reason}`,
        blocker: result.blocker || { decision_needed: result.reason },
      });
      log(`[integrate] ${spec.id}: BLOCKED — ${result.reason}`);
    } else {
      log(`[integrate] ${spec.id}: skipped — ${result.reason}`);
    }
    saveState(state);
  }

  // --- 2. unblock what can be unblocked ------------------------------
  for (const spec of byStatus('blocked')) {
    if (state.escalated.includes(String(spec.id))) continue;

    // Runaway guard: a decided item goes back to `ready`, so an item that keeps
    // failing could cycle build -> blocked -> decide -> build forever, spending
    // real money on the same wrong answer. After MAX_DECISIONS the supervisor
    // stops arguing with it and leaves it for the owner.
    const decisions = state.decisions[spec.id] || 0;
    if (decisions >= MAX_DECISIONS) {
      log(`[decide] ${spec.id}: ESCALATED — already decided ${decisions}x and still blocked`);
      decide.journalDecision(REPO, {
        id: spec.id, title: spec.title, status: 'escalated',
        escalationReason: `autonomously decided ${decisions} times and it came back blocked each time — the decision is not the problem`,
        blocker: { decision_needed: `Item ${spec.id} keeps failing after autonomous decisions. Read its spec's Decision sections and the builder log.` },
      });
      state.escalated.push(String(spec.id));
      saveState(state);
      continue;
    }

    const result = await decide.decideBlocked(REPO, spec, cfg, { runSession, log });
    if (result.status === 'decided') {
      state.decisions[spec.id] = decisions + 1;
      backlog.updateSpec(spec.file, { status: 'ready', attempts: 0 });
    } else {
      // Escalated once, recorded, never retried — otherwise the supervisor
      // spends the night re-asking a question only the owner can answer.
      state.escalated.push(String(spec.id));
    }
    saveState(state);
  }

  // --- 3. keep building ----------------------------------------------
  const ready = byStatus('ready').filter((s) => backlog.dorCheck(s).ok);
  const inProgress = byStatus('in-progress');
  if (ready.length && !builderAlive()) spawnBuilder();

  // --- 4. done? -------------------------------------------------------
  const openWork = ready.length + inProgress.length + byStatus('needs-review').length;
  const stuck = byStatus('blocked').length;
  log(`[cycle ${state.cycles}] ready=${ready.length} in-progress=${inProgress.length} needs-review=${byStatus('needs-review').length} blocked=${stuck} done=${byStatus('done').length}`);
  return { finished: openWork === 0, stuck };
}

// ---------- main ----------

async function main() {
  const cfg = u.readJson(path.join(u.claudeDir(REPO), 'runner.json'));
  if (!cfg) { console.error('no .claude/runner.json'); process.exit(1); }

  // Refuse to supervise a base branch that is the release branch.
  const defaultBranch = u.defaultBranch(REPO);
  if (!cfg.base_branch || cfg.base_branch === 'auto' || cfg.base_branch === defaultBranch) {
    console.error(`base_branch must be an integration branch, not ${defaultBranch}`);
    process.exit(1);
  }

  u.ensureDir(u.runsDir(REPO));
  fs.writeFileSync(PID_FILE, String(process.pid));

  const state = loadState();
  recoverInFlight(state, cfg);
  const runSession = makeSessionRunner(cfg);
  log(`[supervisor] pid ${process.pid} | base ${cfg.base_branch} | poll ${POLL_SECONDS}s | model ${cfg.model}/${cfg.effort}`);

  for (;;) {
    state.cycles += 1;
    try {
      const { finished } = await cycle(cfg, state, runSession);
      saveState(state);
      if (finished) {
        log('[supervisor] backlog drained — nothing ready, in progress or awaiting integration.');
        break;
      }
    } catch (err) {
      // A cycle must never take the supervisor down: the next one re-reads all
      // state from disk, so a transient git/fs/session error costs one poll.
      log(`[supervisor] cycle error (continuing): ${err && err.message}`);
    }
    if (ONCE) break;
    await sleep(POLL_SECONDS * 1000);
  }

  try { fs.unlinkSync(PID_FILE); } catch { /* gone */ }
}

if (require.main === module) {
  // SIGTERM means RELOAD, not stop. Exit 0 is reserved for "backlog drained",
  // which tells supervise.sh to stop for good — so a signalled exit must be
  // non-zero or killing the supervisor to pick up new code would silently end
  // the night. To stop for real: kill supervise.sh first, then this process.
  process.on('SIGTERM', () => {
    try { fs.unlinkSync(PID_FILE); } catch { /* gone */ }
    process.exit(75);
  });
  main().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { cycle, makeSessionRunner, builderAlive, recoverInFlight, baseSha };
