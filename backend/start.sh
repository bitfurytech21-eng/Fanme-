#!/usr/bin/env bash
set -u

mkdir -p "${LIVEPORTRAIT_INPUT_DIR:-/workspace/data/inputs}" "${LIVEPORTRAIT_OUTPUT_DIR:-/workspace/data/outputs}"

python3 -m uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}" &
API_PID=$!

python3 worker.py &
WORKER_PID=$!

shutdown() {
  kill "$API_PID" "$WORKER_PID" 2>/dev/null || true
  wait "$API_PID" "$WORKER_PID" 2>/dev/null || true
}
trap shutdown INT TERM EXIT

# Keep the container alive only while both required services remain alive.
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$WORKER_PID" 2>/dev/null; do
  sleep 2
done

if ! kill -0 "$API_PID" 2>/dev/null; then
  wait "$API_PID"
  STATUS=$?
else
  wait "$WORKER_PID"
  STATUS=$?
fi
exit "$STATUS"
