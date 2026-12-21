#!/usr/bin/env bash
# PostToolUse: after an edit to prisma/schema.prisma, validate the schema and regenerate the Prisma
# Client locally. Never touches the database — ./dev.sh db (or npx prisma db push) syncs the local DB.
# Exit 2 surfaces the output to Claude so it can fix the schema.
input=$(cat)
file=$(printf '%s' "$input" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const j=JSON.parse(d);process.stdout.write(j.tool_input?.file_path||"")}catch{}})')
case "$file" in
  */prisma/schema.prisma)
    cd "$CLAUDE_PROJECT_DIR" || exit 0
    if [ ! -x node_modules/.bin/prisma ]; then
      echo "schema.prisma edited; Prisma CLI not installed (run npm install), so it was not validated."
      exit 0
    fi
    # validate needs DATABASE_URL to resolve, not to connect: a placeholder when .env is absent.
    export DATABASE_URL="${DATABASE_URL:-postgresql://placeholder@localhost:5433/placeholder}"
    if out=$(node_modules/.bin/prisma validate 2>&1 && node_modules/.bin/prisma generate 2>&1 | tail -3); then
      echo "schema.prisma valid, Prisma Client regenerated. The local database is NOT updated yet: run ./dev.sh db (or npx prisma db push) and name any dropped column or table — db push deletes its data. A dev server that was already running keeps the old client until restarted."
      exit 0
    else
      echo "Prisma schema check failed after editing prisma/schema.prisma:" >&2
      echo "$out" | tail -30 >&2
      exit 2
    fi
    ;;
esac
exit 0
