# Local Supabase-compatible stack

For development and end-to-end tests only. `up.sh` starts Postgres (supabase/postgres), GoTrue
(auth), PostgREST and Mailpit with Docker, applies `supabase/migrations`, and writes `.env.local`.
`gateway.mjs` exposes them as `http://localhost:54321/{auth,rest}/v1` like a hosted project.
Keys are generated locally into `.local-keys.json` (git-ignored). Stop with `docker compose down -v`.
