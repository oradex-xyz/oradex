#!/bin/bash
# Runs the mainnet-fork tests through a local DNS-over-HTTPS relay (the official node keeps recent state only, so the fork is
# taken at the latest block and the tests run right away).
#   bash scripts/fork-test.sh [relay-port] [extra forge args]
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-49732}"
export PATH="$HOME/.foundry/bin:$PATH"
node scripts/rpc-relay.mjs "$PORT" > /dev/null 2>&1 &
RELAY=$!
trap 'kill $RELAY 2>/dev/null || true' EXIT
sleep 1
cd contracts
forge test --fork-url "http://127.0.0.1:$PORT" --match-contract Fork -vv "${@:2}"
