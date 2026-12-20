#!/usr/bin/env bash
# Pembantu pengembangan lokal: PostgreSQL + Mailpit di Docker, lalu website Astro.
#
#   ./dev.sh              nyalakan semuanya: container Postgres & Mailpit → tunggu database siap →
#                         samakan tabel dengan prisma/schema.prisma → jalankan website (npm run dev).
#                         Tekan Ctrl+C untuk mematikan website DAN semua container sekaligus.
#                         Data database dan gambar unggahan tetap tersimpan.
#   ./dev.sh db           hanya nyalakan container (tetap berjalan di latar belakang) + samakan tabel
#   ./dev.sh admin EMAIL  jadikan akun EMAIL sebagai administrator
#   ./dev.sh status       lihat container yang berjalan
#   ./dev.sh logs [svc]   100 baris log terakhir (postgres atau mailpit; bawaan postgres)
#   ./dev.sh psql         buka konsol SQL ke database lokal
#   ./dev.sh down         matikan container (data tetap tersimpan)
#   ./dev.sh reset        HAPUS seluruh isi database lokal dan gambar unggahan, lalu mulai kosong
set -euo pipefail

cd "$(dirname "$0")"

readonly WAIT_TIMEOUT_SECONDS=60
readonly APP_URL="http://localhost:4321"

usage() {
  echo "pemakaian: $0 [db|admin EMAIL|status|logs [postgres|mailpit]|psql|down|reset]" >&2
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
  elif grep -q '^PUBLIC_SUPABASE_URL=' .env; then
    echo "dev.sh: catatan — .env Anda masih berisi pengaturan Supabase lama yang tidak dipakai lagi."
    echo "        Aplikasi tetap jalan. Untuk merapikan: hapus .env lalu jalankan ./dev.sh lagi."
  fi
}

ensure_dependencies() {
  if [[ ! -x node_modules/.bin/prisma ]]; then
    echo "dev.sh: memasang dependencies (npm install)…"
    npm install
  fi
}

# Docker Compose membaca .env sendiri untuk POSTGRES_* dan MAILPIT_*; bawaannya di docker-compose.yml.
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
  local container status waited=0
  container=$(compose ps -q postgres)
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

# Nyalakan Postgres + Mailpit dan samakan tabel. Dipakai oleh ./dev.sh, ./dev.sh db dan ./dev.sh reset.
start_services() {
  require_docker
  ensure_env
  ensure_dependencies
  compose up -d postgres mailpit
  wait_until_healthy
  echo "dev.sh: Postgres siap di localhost:$(env_value POSTGRES_PORT 5433)."
  echo "dev.sh: kotak masuk email (Mailpit) di http://localhost:$(env_value MAILPIT_UI_PORT 8025)"
  node_modules/.bin/prisma db push
}

shutdown_all() {
  trap - EXIT INT TERM
  echo
  echo "dev.sh: mematikan website, database, dan Mailpit…"
  compose down
  echo "dev.sh: semua sudah mati. Data database dan gambar tetap tersimpan."
}

cmd_all() {
  start_services
  trap shutdown_all EXIT
  trap 'exit 130' INT TERM
  echo "dev.sh: menjalankan website di ${APP_URL} — tekan Ctrl+C untuk mematikan semuanya."
  # Di latar depan: Ctrl+C sampai ke npm/Astro dan ke skrip ini sekaligus. Setelah website berhenti
  # (karena Ctrl+C atau karena error), trap EXIT mematikan semua container.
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
  echo "dev.sh: akun tersebut sekarang administrator. Keluar lalu masuk lagi di website."
}

cmd_reset() {
  require_docker
  read -r -p "Semua data database LOKAL dan gambar unggahan akan dihapus. Ketik 'hapus' untuk lanjut: " answer
  if [[ "$answer" != "hapus" ]]; then
    echo "Dibatalkan."
    exit 1
  fi
  compose down -v
  local uploads
  uploads=$(env_value UPLOAD_DIR uploads)
  # Hanya folder bernama sederhana di dalam project yang boleh dihapus otomatis.
  if [[ "$uploads" =~ ^[A-Za-z0-9_-][A-Za-z0-9._-]*$ && "$uploads" != ".." ]]; then
    rm -rf "./$uploads"
  else
    echo "dev.sh: UPLOAD_DIR ($uploads) bukan folder sederhana di dalam project — gambar tidak dihapus otomatis."
  fi
  start_services
  echo "dev.sh: database kosong siap. Jalankan ./dev.sh untuk menyalakan website."
}

case "${1:-}" in
  "")     cmd_all ;;
  db)     start_services; echo "dev.sh: layanan tetap berjalan. Matikan dengan ./dev.sh down." ;;
  admin)  cmd_admin "${2:-}" ;;
  status) require_docker; compose ps ;;
  logs)   require_docker; compose logs --tail 100 "${2:-postgres}" ;;
  psql)   require_docker; compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' ;;
  down)   require_docker; compose down ;;
  reset)  cmd_reset ;;
  *)      usage ;;
esac
