#!/usr/bin/env bash
# Runs the E2E suites. Requires the local stack (scripts/local-supabase/up.sh + gateway) and the app on :3000.
set -euo pipefail
cd "$(dirname "$0")"
node auth.e2e.mjs
node features.e2e.mjs
