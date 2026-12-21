#!/usr/bin/env bash
# Keepalive wrapper for the unattended supervisor.
#
# supervise.js is written to survive its own cycle errors, but not a process
# death (OOM kill, an unhandled rejection in a dependency, a laptop sleep that
# breaks a child pipe). This restarts it, so the only way the night stops is the
# backlog draining or the restart budget running out.
#
# Exit 0 from supervise.js means "backlog drained" — that is the one exit we do
# NOT restart, otherwise a finished run would respawn forever.
#
# Usage: nohup .claude/harness/runner/supervise.sh > <log> 2>&1 &
set -uo pipefail

cd "$(dirname "$0")/../../.." || exit 1

MAX_RESTARTS=${MAX_RESTARTS:-50}
RESTART_BACKOFF=${RESTART_BACKOFF:-30}
restarts=0

while :; do
  node .claude/harness/runner/supervise.js "$@"
  code=$?

  if [ "$code" -eq 0 ]; then
    echo "[keepalive] supervisor exited cleanly (backlog drained). Stopping."
    exit 0
  fi

  restarts=$((restarts + 1))
  if [ "$restarts" -ge "$MAX_RESTARTS" ]; then
    echo "[keepalive] supervisor died $restarts times (last exit $code) — giving up so a broken loop cannot burn the night."
    exit 1
  fi

  echo "[keepalive] supervisor exited $code — restart $restarts/$MAX_RESTARTS in ${RESTART_BACKOFF}s"
  sleep "$RESTART_BACKOFF"
done
