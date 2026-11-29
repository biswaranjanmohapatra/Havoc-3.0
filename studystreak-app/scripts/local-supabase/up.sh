#!/usr/bin/env bash
# Starts the local stack, applies migrations and writes ../../.env.local. Local use only.
set -euo pipefail
cd "$(dirname "$0")"
APP_DIR="$(cd ../.. && pwd)"
KEYS="$(node keys.mjs)"
export JWT_SECRET="$(node -e "console.log(JSON.parse(process.argv[1]).jwtSecret)" "$KEYS")"
ANON="$(node -e "console.log(JSON.parse(process.argv[1]).anonKey)" "$KEYS")"
docker compose up -d db
until docker compose exec -T db pg_isready -U postgres -h localhost >/dev/null 2>&1; do sleep 1; done
sleep 3
docker compose exec -T -e PGPASSWORD=postgres db psql -h localhost -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c \
  "alter role authenticator with password 'postgres'; alter role supabase_auth_admin with password 'postgres';" >/dev/null
docker compose up -d auth rest mailpit
echo "Waiting for auth…"
until curl -sf http://127.0.0.1:54325/health >/dev/null; do sleep 1; done
for f in "$APP_DIR"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$f")"
  docker compose exec -T -e PGPASSWORD=postgres db psql -h localhost -v ON_ERROR_STOP=1 -q -U postgres -d postgres < "$f"
done
docker compose exec -T -e PGPASSWORD=postgres db psql -h localhost -q -U postgres -d postgres -c "notify pgrst, 'reload schema';"
if [ ! -f "$APP_DIR/.env.local" ]; then
  cat > "$APP_DIR/.env.local" <<ENV
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON
NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV
  echo "Wrote .env.local"
fi
echo "Stack ready. Start the gateway with: node scripts/local-supabase/gateway.mjs"
echo "Mailpit (verification emails): http://localhost:54324"
