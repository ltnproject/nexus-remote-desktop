#!/usr/bin/env bash
set -euo pipefail

# Reproducible web/shared verification for NEXUS.
# Requires Node.js 20+ and npm 10+.

cd "$(dirname "$0")/.."

node --version
npm --version

npm ci --no-audit --no-fund
npx tsc --noEmit
npx vitest run
npx vite build

echo "Web client, shared protocol and unit tests verified."
