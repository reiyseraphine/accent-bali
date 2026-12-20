#!/usr/bin/env node
/**
 * PreToolUse(Bash) hook — guardrails on shell commands:
 *  1. Block foreground dev servers (they hang the session; logs unreadable).
 *  2. Block force-push to the default branch.
 *  3. Block database-writing commands when .env's DATABASE_URL is not the local Docker Postgres.
 * Exit 2 blocks the call and shows stderr to Claude.
 */
'use strict';

const u = require('../lib/utils');
const { loadProfile } = require('../lib/detect');

const DEV_SERVER_PATTERNS = [
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(dev|start)\b/,
  /\bnext\s+dev\b/, /\bnuxt\s+dev\b/, /\bastro\s+(dev|preview)\b/, /\bprisma\s+studio\b/,
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(preview|db:studio)\b/,
  // accent-bali: bare ./dev.sh starts Postgres AND the Astro dev server in the foreground.
  /(^|[;&|]\s*)(bash\s+)?\.?\/?dev\.sh\s*($|[;&|])/,
  // vite/vitest only in command position, so `cat vite.config.ts` or a commit message naming
  // vite still pass (ported from the mirage-design-system copy of this hook). Bare `vitest` is
  // watch mode; `vitest run` exits.
  /(^|[;&|]\s*|\b(exec|npx|dlx|pnpm)\s+)vite(?![\w.-])(?!\s+build)/,
  /(^|[;&|]\s*|\b(exec|npx|dlx|pnpm)\s+)vitest(?![\w.-])(?!\s+run)/,
  /\brails\s+s(erver)?\b/, /\bphp\s+artisan\s+serve\b/,
  /manage\.py\s+runserver/, /\buvicorn\b.*--reload/, /\bflask\s+run\b/,
  /\bgo\s+run\b.*\bmain\.go/,
];

// accent-bali: the database is a local Docker Postgres (./dev.sh), disposable dev data, so schema
// pushes, migrations, SQL and the dummy-data script are fine against it. If DATABASE_URL in .env
// ever points off this machine again (e.g. back at Supabase), the same commands write to real data
// and `db push` can drop columns — then they are owner-run only.
const DB_WRITE_PATTERNS = [
  /\bprisma\s+(db\s+(push|execute|seed|pull)|migrate\b)/,
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?db:push\b/,
  /scripts\/dummy-messages\.mjs/,
  /(^|[;&|]\s*)\.?\/?dev\.sh\b/,
];
const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres']);

/** Host of DATABASE_URL in the project's .env; null when unset/unreadable (prisma then fails anyway). */
function databaseHost() {
  const env = u.readFile(require('path').join(process.env.CLAUDE_PROJECT_DIR || process.cwd(), '.env'));
  if (!env) return null;
  const line = env.split('\n').reverse().find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  if (!line) return null;
  const raw = line.replace(/^\s*DATABASE_URL\s*=\s*/, '').trim().replace(/^["']|["']$/g, '');
  try { return new URL(raw).hostname; } catch { return 'unparseable'; }
}

function isBackgrounded(input, cmd) {
  if (input.run_in_background === true) return true;
  return /\b(tmux|nohup|screen)\b/.test(cmd) || /&\s*$/.test(cmd);
}

function main() {
  const payload = u.readStdinJson();
  const input = payload.tool_input || {};
  const cmd = input.command || '';
  if (!cmd) process.exit(0);

  // 3. remote database guard (checked first: backgrounding does not make it safe)
  if (DB_WRITE_PATTERNS.some((re) => re.test(cmd))) {
    const host = databaseHost();
    if (host && !LOCAL_DB_HOSTS.has(host)) {
      u.log(`[harness] BLOCKED: DATABASE_URL in .env points at a non-local database (${host}); this command would write to it.`);
      u.log('[harness] Point DATABASE_URL back at the local Docker Postgres (.env.example), or ask the owner to run it themselves.');
      process.exit(2);
    }
  }

  // 1. dev server guard
  let devCmd = null;
  try { devCmd = loadProfile({}).commands.dev; } catch { /* ignore */ }
  const isDevServer = DEV_SERVER_PATTERNS.some((re) => re.test(cmd)) ||
    (devCmd && cmd.trim().startsWith(devCmd));
  if (isDevServer && !isBackgrounded(input, cmd)) {
    u.log('[harness] BLOCKED: dev server must not run in the foreground — it hangs the session.');
    u.log('[harness] Re-run with run_in_background: true (preferred), or in tmux, so logs stay accessible.');
    process.exit(2);
  }

  // 2. force-push guard
  if (/git\s+push\b.*(--force\b|-f\b)/.test(cmd) && !/--force-with-lease/.test(cmd)) {
    const branch = u.defaultBranch();
    const target = new RegExp(`\\b(origin\\s+)?(${branch}|master|main)\\b`);
    const onDefault = target.test(cmd) ||
      (u.run('git branch --show-current').output === branch && !/\s(origin\s+)?\S+:\S+/.test(cmd));
    if (onDefault) {
      u.log(`[harness] BLOCKED: force-push to the default branch (${branch}). Use --force-with-lease on a feature branch, or ask the user.`);
      process.exit(2);
    }
  }

  process.exit(0);
}

try { main(); } catch (e) { u.log('[harness/pre-bash] ' + e.message); process.exit(0); }
