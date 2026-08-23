#!/usr/bin/env bash
# Runs the optimizer on the remote host "aida" instead of locally, so the local Mac isn't
# tied up for the full run. Every invocation re-syncs the current repo (code + cached
# candle history) to aida first via rsync, so aida never runs against stale code, then
# installs Node via nvm if it isn't already there (aida has no sudo access and no system
# Node), runs one optimizer process PER ASSET IN PARALLEL (aida has 20 cores for a
# 20-asset universe — one process per asset is a natural fit, each asset's own grid
# search across strategies stays single-process/sequential), merges the per-asset shards
# back into .data/optimize-result.json, then syncs the refreshed .data/ back here.
#
# Usage: scripts/remote/run-on-aida.sh [--only-missing]
#   --only-missing   skip any (asset, strategy) cell already in the local
#                    .data/optimize-result.json — e.g. after adding 1-2 new strategies,
#                    this computes just the new cells across all 20 assets in parallel
#                    instead of re-running the full 20x13 matrix. The existing local
#                    results are synced to aida (rsync already does this) and split into
#                    per-asset shards there before dispatch, so each process has
#                    something to compare against.
# Requires: an `aida` entry in ~/.ssh/config (already set up), rsync on both ends.
set -euo pipefail

ONLY_MISSING=""
if [[ "${1:-}" == "--only-missing" ]]; then
  ONLY_MISSING="--only-missing"
fi

REMOTE_HOST="aida"
REMOTE_DIR="~/trading-strategy-simulator"
LOCAL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "==> Syncing repo to ${REMOTE_HOST}:${REMOTE_DIR}"
ssh "$REMOTE_HOST" "mkdir -p ${REMOTE_DIR}"
rsync -az --progress \
  --exclude node_modules \
  --exclude .next \
  --exclude .git \
  --exclude .vercel \
  --exclude "*.tsbuildinfo" \
  "$LOCAL_DIR"/ "$REMOTE_HOST:$REMOTE_DIR/"

echo "==> Ensuring Node.js is available on ${REMOTE_HOST}"
ssh "$REMOTE_HOST" bash -s <<'REMOTE_SETUP'
# No -u here: nvm.sh itself references unset variables internally (a known nvm quirk),
# which aborts the script under `set -u` before Node ever gets installed.
set -eo pipefail
if ! command -v node >/dev/null 2>&1; then
  if [ ! -d "$HOME/.nvm" ]; then
    echo "Installing nvm..."
    curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
  fi
  export NVM_DIR="$HOME/.nvm"
  # shellcheck disable=SC1091
  source "$NVM_DIR/nvm.sh"
  nvm install --lts
  nvm use --lts
fi
node -v
npm -v
REMOTE_SETUP

echo "==> Installing dependencies and running the optimizer on ${REMOTE_HOST} (one process per asset, in parallel)${ONLY_MISSING:+ [only-missing]}"
ssh "$REMOTE_HOST" bash -s <<REMOTE_RUN
set -eo pipefail
export NVM_DIR="\$HOME/.nvm"
[ -s "\$NVM_DIR/nvm.sh" ] && source "\$NVM_DIR/nvm.sh"
cd ${REMOTE_DIR}
npm install

rm -rf .data/shards
mkdir -p .data/shards
mkdir -p .data/logs
$([ -n "$ONLY_MISSING" ] && echo "npx tsx scripts/split-optimize-results.ts")

pids=()
for asset_id in \$(npx tsx scripts/list-asset-ids.ts); do
  npx tsx scripts/optimize.ts --assets="\$asset_id" --out=".data/shards/\${asset_id}.json" $ONLY_MISSING \
    > ".data/logs/\${asset_id}.log" 2>&1 &
  pids+=(\$!)
done

echo "Dispatched \${#pids[@]} parallel optimizer processes (one per asset)."

fail=0
for pid in "\${pids[@]}"; do
  wait "\$pid" || fail=1
done

if [ "\$fail" -ne 0 ]; then
  echo "One or more asset shards failed — see .data/logs/*.log. Tail of each:"
  for log in .data/logs/*.log; do
    echo "--- \$log ---"
    tail -n 15 "\$log"
  done
  exit 1
fi

npm run merge-optimize-results
REMOTE_RUN

echo "==> Syncing results back"
rsync -az "$REMOTE_HOST:$REMOTE_DIR/.data/" "$LOCAL_DIR/.data/"

echo "==> Done. .data/optimize-result.json refreshed from ${REMOTE_HOST}."
