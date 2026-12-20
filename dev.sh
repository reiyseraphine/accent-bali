#!/usr/bin/env bash
# Pembantu pengembangan lokal: PostgreSQL + MinIO di Docker, seeder, lalu website Astro.
#
# Setiap kali dinyalakan, semuanya mulai dari NOL: database dan MinIO dibuat ulang lalu diisi
# seeder (scripts/seed.mjs, data dari ./temp). Setiap kali dimatikan, isinya DIHAPUS (volume).
# Data yang Anda buat selama website berjalan tidak dibawa ke sesi berikutnya.
#
#   ./dev.sh              nyalakan: container Postgres & MinIO (baru) → samakan tabel → seeder →
#                         website (npm run dev). Ctrl+C mematikan website dan container sekaligus,
#                         dan menghapus isi database & MinIO.
#   ./dev.sh db           sama, tetapi tanpa website; container tetap berjalan di latar belakang
#   ./dev.sh admin EMAIL  jadikan akun EMAIL sebagai administrator
#   ./dev.sh status       lihat container yang berjalan
#   ./dev.sh logs [svc]   100 baris log terakhir (postgres atau minio; bawaan postgres)
#   ./dev.sh psql         buka konsol SQL ke database lokal
#   ./dev.sh down         matikan container dan hapus isinya
set -euo pipefail

cd "$(dirname "$0")"

readonly WAIT_TIMEOUT_SECONDS=90
readonly APP_URL="http://localhost:4321"

usage() {
  echo "pemakaian: $0 [db|admin EMAIL|status|logs [postgres|minio]|psql|down]" >&2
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

# .env dibuat dari templat bila belum ada. Semua nilai bawaannya sudah siap untuk lokal.
ensure_env() {
  if [[ ! -f .env ]]; then
    cp .env.example .env
    chmod 600 .env
    echo "dev.sh: .env dibuat dari .env.example."
  fi
  if ! grep -qE '^RESEND_API_KEY="?re_' .env; then
    echo "dev.sh: peringatan — RESEND_API_KEY di .env belum diisi: kode verifikasi dan notifikasi email tidak akan terkirim."
  fi
}

ensure_dependencies() {
  if [[ ! -x node_modules/.bin/prisma ]]; then
    echo "dev.sh: memasang dependencies (npm install)…"
    npm install
  fi
}

# Docker Compose membaca .env sendiri untuk POSTGRES_* dan MINIO_*; bawaannya di docker-compose.yml.
compose() {
  docker compose "$@"
}

env_value() {
  local line
  line=$(grep -E "^$1=" .env 2>/dev/null | tail -1 || true)
  line="${line#*=}"
  line="${line//\"/}"
  echo "${line:-$2}"
}

wait_until_healthy() {
  local service="$1" container status waited=0
  container=$(compose ps -q "$service")
  while (( waited < WAIT_TIMEOUT_SECONDS )); do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null || echo "starting")
    if [[ "$status" == "healthy" ]]; then
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done
  echo "$service belum siap setelah ${WAIT_TIMEOUT_SECONDS} detik. Lihat ./dev.sh logs $service." >&2
  exit 1
}

# Image MinIO Bitnami menyala dua kali saat pertama dibuat (tahap persiapan, lalu yang sebenarnya);
# healthcheck sudah lulus di tahap pertama. Tunggu sampai tahap kedua dimulai dan API menjawab.
wait_until_minio_ready() {
  local waited=0 port
  port=$(env_value MINIO_PORT 9000)
  while (( waited < WAIT_TIMEOUT_SECONDS )); do
    if compose logs minio 2>/dev/null | grep -q '\*\* Starting MinIO \*\*' \
       && curl -fs -o /dev/null "http://127.0.0.1:${port}/minio/health/live"; then
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done
  echo "MinIO belum siap setelah ${WAIT_TIMEOUT_SECONDS} detik. Lihat ./dev.sh logs minio." >&2
  exit 1
}

# Hapus container DAN volume (isi database & MinIO).
wipe() {
  compose down -v --remove-orphans
}

# Mulai dari nol: buat ulang container, samakan tabel, isi seeder. Dipakai ./dev.sh dan ./dev.sh db.
start_services() {
  require_docker
  ensure_env
  ensure_dependencies
  echo "dev.sh: menghapus sisa data sesi sebelumnya (bila ada)…"
  wipe >/dev/null 2>&1 || true
  compose up -d postgres minio
  wait_until_healthy postgres
  wait_until_healthy minio
  wait_until_minio_ready
  echo "dev.sh: Postgres siap di localhost:$(env_value POSTGRES_PORT 5433)."
  echo "dev.sh: MinIO siap — konsol http://localhost:$(env_value MINIO_CONSOLE_PORT 9001)" \
    "(login: $(env_value MINIO_ACCESS_KEY accent) / lihat MINIO_SECRET_KEY di .env.example)."
  node_modules/.bin/prisma db push
  echo "dev.sh: mengisi data awal (seeder)…"
  node --env-file=.env scripts/seed.mjs
}

shutdown_all() {
  trap - EXIT INT TERM
  echo
  echo "dev.sh: mematikan website, database, dan MinIO, lalu menghapus isinya…"
  wipe
  echo "dev.sh: semua sudah mati dan bersih. ./dev.sh berikutnya mulai lagi dari data seeder."
}

cmd_all() {
  # Trap dipasang sebelum menyalakan layanan, supaya Ctrl+C saat seeder pun tetap membersihkan.
  trap shutdown_all EXIT
  trap 'exit 130' INT TERM
  start_services
  echo "dev.sh: menjalankan website di ${APP_URL} — tekan Ctrl+C untuk mematikan dan menghapus semuanya."
  # Di latar depan: Ctrl+C sampai ke npm/Astro dan ke skrip ini sekaligus. Setelah website berhenti
  # (karena Ctrl+C atau karena error), trap EXIT mematikan dan menghapus container.
  npm run dev || true
}

cmd_admin() {
  local email="${1:-}"
  if [[ -z "$email" ]]; then
    echo "pemakaian: $0 admin EMAIL" >&2
    exit 2
  fi
  require_docker
  # Email dikirim sebagai variabel psql (:'email'), bukan disambung ke SQL — aman dari injeksi.
  local updated
  updated=$(compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -v email="$1" -f -' _ "$email" <<'SQL'
UPDATE profiles SET role = 'ADMIN', updated_at = now() WHERE email = lower(:'email') RETURNING email;
SQL
)
  if [[ -z "$updated" ]]; then
    echo "Akun dengan email itu belum ada. Daftar dulu di website, lalu ulangi." >&2
    exit 1
  fi
  echo "dev.sh: akun tersebut sekarang administrator. Muat ulang halaman website."
}

case "${1:-}" in
  "")     cmd_all ;;
  db)     start_services; echo "dev.sh: layanan tetap berjalan. Matikan (dan hapus isinya) dengan ./dev.sh down." ;;
  admin)  cmd_admin "${2:-}" ;;
  status) require_docker; compose ps ;;
  logs)
    case "${2:-postgres}" in
      postgres|minio) require_docker; compose logs --tail 100 "${2:-postgres}" ;;
      *) usage ;;
    esac ;;
  psql)   require_docker; compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' ;;
  down)   require_docker; wipe ;;
  *)      usage ;;
esac
