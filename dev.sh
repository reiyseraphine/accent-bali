#!/usr/bin/env bash
# Pembantu pengembangan lokal: PostgreSQL di Docker + website Astro.
#
#   ./dev.sh            nyalakan semuanya: container Postgres → tunggu siap → samakan tabel dengan
#                       prisma/schema.prisma → jalankan website (npm run dev, localhost:4321).
#                       Tekan Ctrl+C untuk mematikan website DAN container sekaligus.
#                       Data database tetap tersimpan untuk dinyalakan berikutnya.
#   ./dev.sh db         hanya nyalakan database (tetap berjalan di latar belakang) + samakan tabel
#   ./dev.sh status     lihat apakah container berjalan
#   ./dev.sh logs       100 baris log terakhir container
#   ./dev.sh psql       buka konsol SQL ke database lokal
#   ./dev.sh down       matikan container (data tetap tersimpan)
#   ./dev.sh reset      HAPUS seluruh isi database lokal lalu nyalakan ulang dalam keadaan kosong
set -euo pipefail

cd "$(dirname "$0")"

readonly SERVICE="postgres"
readonly WAIT_TIMEOUT_SECONDS=60
readonly APP_URL="http://localhost:4321"

usage() {
  echo "pemakaian: $0 [db|status|logs|psql|down|reset]" >&2
  exit 2
}

require_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "Docker belum terpasang. Pasang Docker Desktop (lihat SETUP.md Langkah 1.4)." >&2
    exit 1
  fi
  if ! docker info >/dev/null 2>&1; then
    echo "Docker belum berjalan. Buka aplikasi Docker Desktop, tunggu sampai siap, lalu ulangi." >&2
    exit 1
  fi
}

# .env dibuat dari templat bila belum ada; nilai Supabase dan Resend tetap harus diisi sendiri.
ensure_env() {
  if [[ ! -f .env ]]; then
    cp .env.example .env
    chmod 600 .env
    echo "dev.sh: .env dibuat dari .env.example — isi kunci Supabase dan Resend agar login dan email berfungsi."
  fi
}

ensure_dependencies() {
  if [[ ! -x node_modules/.bin/prisma ]]; then
    echo "dev.sh: memasang dependencies (npm install)…"
    npm install
  fi
}

# Docker Compose membaca .env sendiri untuk POSTGRES_*; nilai bawaan ada di docker-compose.yml.
compose() {
  docker compose "$@"
}

wait_until_healthy() {
  local container status waited=0
  container=$(compose ps -q "$SERVICE")
  while (( waited < WAIT_TIMEOUT_SECONDS )); do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null || echo "starting")
    if [[ "$status" == "healthy" ]]; then
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done
  echo "Postgres belum siap setelah ${WAIT_TIMEOUT_SECONDS} detik. Lihat ./dev.sh logs." >&2
  exit 1
}

# Nyalakan Postgres dan samakan tabel. Dipakai oleh ./dev.sh, ./dev.sh db dan ./dev.sh reset.
start_database() {
  require_docker
  ensure_env
  ensure_dependencies
  compose up -d "$SERVICE"
  wait_until_healthy
  echo "dev.sh: Postgres siap di localhost:${POSTGRES_PORT:-5433}."
  node_modules/.bin/prisma db push
}

shutdown_all() {
  trap - EXIT INT TERM
  echo
  echo "dev.sh: mematikan website dan database…"
  compose down
  echo "dev.sh: semua sudah mati. Data database tetap tersimpan."
}

cmd_all() {
  start_database
  trap shutdown_all EXIT
  trap 'exit 130' INT TERM
  echo "dev.sh: menjalankan website di ${APP_URL} — tekan Ctrl+C untuk mematikan semuanya."
  # Di latar depan: Ctrl+C sampai ke npm/Astro dan ke skrip ini sekaligus. Setelah website berhenti
  # (karena Ctrl+C atau karena error), trap EXIT mematikan container.
  npm run dev || true
}

cmd_reset() {
  require_docker
  read -r -p "Semua data di database LOKAL akan dihapus. Ketik 'hapus' untuk lanjut: " answer
  if [[ "$answer" != "hapus" ]]; then
    echo "Dibatalkan."
    exit 1
  fi
  compose down -v
  start_database
  echo "dev.sh: database kosong siap. Jalankan ./dev.sh untuk menyalakan website."
}

# POSTGRES_PORT dari .env (bila ada) dipakai untuk pesan di atas.
if [[ -f .env ]]; then
  port_line=$(grep -E '^POSTGRES_PORT=' .env | tail -1 || true)
  if [[ -n "$port_line" ]]; then
    POSTGRES_PORT="${port_line#POSTGRES_PORT=}"
    POSTGRES_PORT="${POSTGRES_PORT//\"/}"
  fi
fi

case "${1:-}" in
  "")     cmd_all ;;
  db)     start_database; echo "dev.sh: database tetap berjalan. Matikan dengan ./dev.sh down." ;;
  status) require_docker; compose ps ;;
  logs)   require_docker; compose logs --tail 100 "$SERVICE" ;;
  psql)   require_docker; compose exec "$SERVICE" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' ;;
  down)   require_docker; compose down ;;
  reset)  cmd_reset ;;
  *)      usage ;;
esac
