#!/bin/sh
# Runtime demo: compartir el mismo filesystem temporal permite procesar CSV.
set -eu
python -m uvicorn analytics.api:app --host 127.0.0.1 --port 8001 &
PY_PID=$!
node server/src/index.js &
NODE_PID=$!
cleanup() { kill "$NODE_PID" "$PY_PID" 2>/dev/null || true; }
trap cleanup TERM INT
wait "$NODE_PID" || { code=$?; cleanup; exit "$code"; }
cleanup
