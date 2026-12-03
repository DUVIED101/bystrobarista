#!/usr/bin/env bash
# Starts every compose service that is not running. Docker's own restart
# policy is not enough: after the hard reset of 2026-12-03 it restored 11 of 12
# containers and left `rest` Exited (255) for 7 hours.
#
# Runs every 2 minutes from bystrobarista-supabase-watchdog.timer. To stop
# services on purpose (restore, manual surgery) create the MAINTENANCE file:
#   touch /opt/bystrobarista/supabase/MAINTENANCE   # rm it when done

set -euo pipefail
cd "$(dirname "$0")/.."

[[ -f MAINTENANCE ]] && exit 0

expected="$(docker compose config --services | sort)"
running="$(docker compose ps --format '{{.Service}}' | sort)"
mapfile -t missing < <(comm -23 <(echo "$expected") <(echo "$running"))

(( ${#missing[@]} == 0 )) && exit 0
logger -t bystrobarista-watchdog "not running: ${missing[*]}; docker compose up -d"
docker compose up -d "${missing[@]}"
