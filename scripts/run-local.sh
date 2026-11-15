#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGDATA="$ROOT_DIR/.pgdata"
PGPORT="${PGPORT:-5433}"
PGUSER="${PGUSER:-athar}"
PGDATABASE="${PGDATABASE:-athar}"

has_docker() {
  command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1
}

if [ "${USE_DOCKER_DB:-false}" = "true" ] || { ! command -v pg_ctl >/dev/null 2>&1 && has_docker; }; then
  echo "[db] Starting PostgreSQL via Docker Compose on port $PGPORT..."
  cd "$ROOT_DIR"
  PGPORT="$PGPORT" docker compose up -d db
  until docker compose exec -T db pg_isready -U "$PGUSER" -d "$PGDATABASE" >/dev/null 2>&1; do
    sleep 1
  done
elif command -v pg_ctl >/dev/null 2>&1; then
  if [ ! -d "$PGDATA" ]; then
    echo "[db] Initializing local PostgreSQL cluster in $PGDATA..."
    initdb -D "$PGDATA" -U "$PGUSER" --auth=trust --encoding=UTF8 --no-instructions >/dev/null
  fi

  if ! pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
    echo "[db] Starting PostgreSQL on port $PGPORT..."
    pg_ctl -D "$PGDATA" -l "$PGDATA/postgres.log" -o "-p $PGPORT -k /tmp" start >/dev/null
  fi

  if ! psql -h localhost -p "$PGPORT" -U "$PGUSER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$PGDATABASE'" | grep -q 1; then
    echo "[db] Creating database $PGDATABASE..."
    psql -h localhost -p "$PGPORT" -U "$PGUSER" -d postgres -c "CREATE DATABASE $PGDATABASE;" >/dev/null
  fi
else
  echo "Neither Docker (running) nor local PostgreSQL (pg_ctl/psql) was found." >&2
  echo "Start Docker Desktop and run: docker compose up -d db" >&2
  exit 1
fi

echo "[app] Starting Spring Boot on http://localhost:8080 (profile=local)..."
cd "$ROOT_DIR/backend"
export SPRING_PROFILES_ACTIVE=local
export PGPORT="$PGPORT"
export PGUSER="$PGUSER"
export PGPASSWORD="${PGPASSWORD:-athar}"
./mvnw -o spring-boot:run || ./mvnw spring-boot:run
