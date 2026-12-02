#!/usr/bin/env bash
# Starts the newest Mail Manager source in demo mode on port 8080 (test data only, never real data).
set -e
cd "$(dirname "$0")/.."
APP=$(ls -d mail-manager-v*-source | sort -V | tail -1)
DATA="$HOME/mail-manager-demo-data"
if curl -s -o /dev/null -X POST http://127.0.0.1:8080/api -H 'Content-Type: application/json' -d '{"action":"whoami"}'; then
  echo "Mail Manager demo is already running on port 8080."; exit 0
fi
nohup python3 "$APP/server.py" --demo --port 8080 --data-dir "$DATA" > "$HOME/mail-manager-demo.log" 2>&1 &
for i in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -o /dev/null -X POST http://127.0.0.1:8080/api -H 'Content-Type: application/json' -d '{"action":"whoami"}' && break; sleep 1
done
cat "$HOME/mail-manager-demo.log"
curl -s -o /dev/null -X POST http://127.0.0.1:8080/api -H 'Content-Type: application/json' -d '{"action":"whoami"}' || { echo "Mail Manager demo did not start (see the log above)."; exit 1; }
echo "Open the PORTS tab -> port 8080 -> globe icon (Open in Browser). Keep the port Private."
