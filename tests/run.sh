#!/usr/bin/env bash
# Menjalankan seluruh pengujian otomatis.
#
#   npm test              unit + end-to-end (butuh Docker berjalan)
#   npm run test:unit     hanya unit test (tanpa Docker)
#
# End-to-end memakai database TERPISAH (accent_bali_test; datanya diberi penanda unik per putaran),
# bucket MinIO terpisah (accent-bali-test), dan website di port 4399 — data pengembangan tidak disentuh.
# Email TIDAK dikirim ke Resend: fungsi pengirim tetap terpanggil, tetapi isinya ditulis ke folder
# sementara (MAIL_OUTBOX_DIR) supaya pengujian bisa membaca kode OTP. Pengiriman email sendiri
# tidak diuji.
set -euo pipefail

cd "$(dirname "$0")/.."

readonly TEST_PORT="${TEST_PORT:-4399}"
readonly TEST_DB="accent_bali_test"
readonly RUN_ID="t$(date +%s)"

env_value() {
  local line
  line=$(grep -E "^$1=" .env 2>/dev/null | tail -1 || true)
  line="${line#*=}"
  line="${line//\"/}"
  echo "${line:-$2}"
}

if ! docker info >/dev/null 2>&1; then
  echo "Docker belum berjalan. Buka Docker Desktop lalu ulangi (atau jalankan: npm run test:unit)." >&2
  exit 1
fi
if [[ ! -x node_modules/.bin/astro ]]; then
  npm install
fi

PG_USER=$(env_value POSTGRES_USER accent)
PG_PASS=$(env_value POSTGRES_PASSWORD accent_dev)
PG_PORT=$(env_value POSTGRES_PORT 5433)

# Catat layanan yang sudah berjalan, supaya yang dinyalakan oleh tes saja yang dimatikan lagi.
was_running=$(docker compose ps -q --status running postgres 2>/dev/null || true)
docker compose up -d postgres minio >/dev/null 2>&1
for _ in $(seq 1 60); do
  status=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q postgres)" 2>/dev/null || echo starting)
  [[ "$status" == "healthy" ]] && break
  sleep 1
done
# MinIO (Bitnami) menyala dua kali saat pertama dibuat; tunggu yang kedua (lihat dev.sh).
MINIO_HOST_PORT=$(env_value MINIO_PORT 9000)
for _ in $(seq 1 90); do
  docker compose logs minio 2>/dev/null | grep -q '\*\* Starting MinIO \*\*' \
    && curl -fs -o /dev/null "http://127.0.0.1:${MINIO_HOST_PORT}/minio/health/live" && break
  sleep 1
done

docker compose exec -T postgres sh -c \
  "psql -U \"\$POSTGRES_USER\" -d postgres -tAc \"SELECT 1 FROM pg_database WHERE datname='$TEST_DB'\" | grep -q 1 \
   || createdb -U \"\$POSTGRES_USER\" $TEST_DB"

export DATABASE_URL="postgresql://${PG_USER}:${PG_PASS}@localhost:${PG_PORT}/${TEST_DB}?schema=public"
# Hanya menyamakan struktur tabel; data uji lama tidak dihapus. Setiap putaran memakai
# penanda unik (RUN_ID) pada semua datanya, jadi sisa putaran sebelumnya tidak mengganggu.
node_modules/.bin/prisma db push --skip-generate >/dev/null

MAIL_OUTBOX_DIR=$(mktemp -d "${TMPDIR:-/tmp}/accent-bali-test-outbox.XXXXXX")
LOG=$(mktemp "${TMPDIR:-/tmp}/accent-bali-test-server.XXXXXX")
export RUN_ID MAIL_OUTBOX_DIR
# Gambar uji masuk bucket terpisah (dibuat otomatis), bukan bucket pengembangan.
export MINIO_BUCKET="accent-bali-test"
# Nilai di sini mengalahkan .env: kunci Resend dikosongkan, jadi email uji tidak mungkin terkirim.
export RESEND_API_KEY="" MAIL_FROM="Accent Bali Uji <no-reply@example.test>"
export BASE_URL="http://127.0.0.1:${TEST_PORT}"

cleanup() {
  local rc=$?
  if [[ -n "${SERVER_PID:-}" ]]; then
    kill -TERM -- "-$SERVER_PID" 2>/dev/null || kill -TERM "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  rm -rf "$MAIL_OUTBOX_DIR"
  if [[ -z "$was_running" ]]; then
    docker compose stop >/dev/null 2>&1 || true
  fi
  if (( rc != 0 )) && [[ -s "$LOG" ]]; then
    echo "--- log server uji (error) ---"
    sed -E 's/\x1b\[[0-9;]*m//g' "$LOG" | grep -iE "error|exception" | grep -v "EADDRINUSE" | tail -20 || true
  fi
  rm -f "$LOG"
  exit $rc
}
trap cleanup EXIT

# Server uji dijalankan di grup prosesnya sendiri supaya bisa dimatikan bersih.
set -m
node_modules/.bin/astro dev --port "$TEST_PORT" --host 127.0.0.1 >"$LOG" 2>&1 &
SERVER_PID=$!
set +m

for _ in $(seq 1 90); do
  curl -s -o /dev/null "$BASE_URL/" && break
  sleep 1
done
if ! curl -s -o /dev/null "$BASE_URL/"; then
  echo "Server uji tidak menyala di $BASE_URL." >&2
  exit 1
fi

node --test --test-concurrency=1 "tests/unit/*.test.mjs" "tests/e2e/*.test.mjs"
