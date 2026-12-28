#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -s ios/App/App/public/index.html && ! -x node_modules/.bin/cap ]]; then npm ci --no-audit --no-fund; fi
bash scripts/ipa.sh
