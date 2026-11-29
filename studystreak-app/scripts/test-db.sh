#!/usr/bin/env bash
# Runs supabase/tests/*.sql against the local stack (scripts/local-supabase/up.sh). Rolls back.
set -euo pipefail
cd "$(dirname "$0")/local-supabase"
for f in ../../supabase/tests/*.sql; do
  echo "== $(basename "$f")"
  docker compose exec -T -e PGPASSWORD=postgres db psql -h localhost -U postgres -d postgres -q -t -v ON_ERROR_STOP=1 < "$f"
done
