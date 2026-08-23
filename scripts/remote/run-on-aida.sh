#!/usr/bin/env bash
# Runs `npm run optimize` on the remote host "aida" instead of locally, so the local
# Mac isn't tied up for the full run. Syncs the repo (code + cached candle history) to
# aida, installs Node via nvm if it isn't already there (aida has no sudo access and no
# system Node), runs the optimizer, then syncs the refreshed .data/ back to this machine.
#
# Usage: scripts/remote/run-on-aida.sh
# Requires: an `aida` entry in ~/.ssh/config (already set up), rsync on both ends.
set -euo pipefail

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

echo "==> Installing dependencies and running the optimizer on ${REMOTE_HOST}"
ssh "$REMOTE_HOST" bash -s <<REMOTE_RUN
set -eo pipefail
export NVM_DIR="\$HOME/.nvm"
[ -s "\$NVM_DIR/nvm.sh" ] && source "\$NVM_DIR/nvm.sh"
cd ${REMOTE_DIR}
npm install
npm run optimize
REMOTE_RUN

echo "==> Syncing results back"
rsync -az "$REMOTE_HOST:$REMOTE_DIR/.data/" "$LOCAL_DIR/.data/"

echo "==> Done. .data/optimize-result.json refreshed from ${REMOTE_HOST}."
