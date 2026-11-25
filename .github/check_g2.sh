#!/usr/bin/env bash
set -euo pipefail
app=http://127.0.0.1:4173
sim=http://127.0.0.1:9898
mkdir -p g2-results
export DATA_DIR
DATA_DIR=$(mktemp -d)
node server.js >g2-results/server.log 2>&1 &
server_pid=$!
trap 'kill "$server_pid" "${sim_pid:-}" 2>/dev/null || true' EXIT
curl -fsS --retry 20 --retry-connrefused "$app/api/state" >/dev/null
curl -fsS -X POST -H 'X-ClosedLoop: 1' "$app/api/sample" >/dev/null
evenhub-simulator "$app" --automation-port 9898 >g2-results/simulator.log 2>&1 &
sim_pid=$!
curl -fsS --retry 15 --retry-delay 1 --retry-connrefused "$sim/api/ping" >/dev/null

capture() {
  local stage=$1 expected=$2
  for _ in {1..35}; do
    curl -fsS "$sim/api/screenshot/glasses" -o "g2-results/$stage.png"
    convert "g2-results/$stage.png" -background black -alpha remove -colorspace Gray -auto-level -negate -resize 200% /tmp/g2-reading.png
    tesseract /tmp/g2-reading.png stdout --psm 6 2>/dev/null > "g2-results/$stage.txt"
    if grep -iqF "$expected" "g2-results/$stage.txt"; then return; fi
    sleep 1
  done
  curl -fsS "$sim/api/console" >g2-results/console.json
  cat "g2-results/$stage.txt" >&2
  return 1
}
tap() {
  curl -fsS -H 'Content-Type: application/json' -d '{"action":"click"}' "$sim/api/input" >/dev/null
}
status() {
  curl -fsS "$app/api/state" | jq -e --arg s "$1" '.queue[0].status == $s'
}
capture open 'handle this'
tap
capture taken 'Ask for confirmation'
status taken
sleep 1
tap
capture waiting 'Waiting for requester'
status waiting
curl -fsS -X POST -H 'X-ClosedLoop: 1' "$app/api/1/confirm" >/dev/null
capture resolved 'Resolved'
status done
