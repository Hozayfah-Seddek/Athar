#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export CI=true

echo "[1/3] Building Angular production bundle..."
cd "$ROOT_DIR/frontend"
if [ ! -d node_modules ]; then
  npm install
fi
npx ng build --configuration production

echo "[2/3] Copying static assets to backend/src/main/resources/static/..."
STATIC_DIR="$ROOT_DIR/backend/src/main/resources/static"
mkdir -p "$STATIC_DIR"
find "$STATIC_DIR" -mindepth 1 ! -name '.gitkeep' -delete
cp -R "$ROOT_DIR/frontend/dist/athar/browser/." "$STATIC_DIR/"

echo "[3/3] Packaging Spring Boot JAR..."
cd "$ROOT_DIR/backend"
if ! ./mvnw -o -DskipTests package; then
  ./mvnw -DskipTests package
fi

echo "Done: $ROOT_DIR/backend/target/athar-0.0.1-SNAPSHOT.jar"
