# Connect ConnectOut to Supabase

ConnectOut uses PostgreSQL directly through `pg`; it does not need the
Supabase JavaScript client or an anon/service-role key. The server applies the
SQL files in `server/migrations` at startup. Redis remains a separate required
service for pairing codes, presence, and WebSocket event delivery.

## Create and configure the Supabase database

1. Create a Supabase project and set its database password in Supabase. Keep
   the password private.
2. In the Supabase dashboard, open **Connect** and copy the PostgreSQL
   **Transaction pooler** connection string. Replace any password placeholder
   with the actual password; URL-encode special characters in the password.
   Keep `sslmode=require` in the URL.
3. Store the connection string in an ignored local environment file:
   `DATABASE_URL` in `.env.local` when running the app directly, or
   `SUPABASE_DATABASE_URL` in `.env` when using Docker Compose. Compose reads
   `.env` automatically:

   ```dotenv
   SUPABASE_DATABASE_URL=postgresql://postgres.PROJECT_REF:PASSWORD@REGION.pooler.supabase.com:6543/postgres?sslmode=require
   ```

   Do not commit `.env` or `.env.local`, paste the URL into chat, or put it in
   `.env.example`. The checked-in `.gitignore` excludes local environment
   files.

## Run and verify locally

For Docker Compose, keep the existing local PostgreSQL service configured in
`.env` (including `POSTGRES_PASSWORD`), then set `SUPABASE_DATABASE_URL` in
that file. Compose prefers that external URL for the app while preserving
local PostgreSQL as the default. Recreate the app container:

```sh
docker compose up -d --force-recreate app
docker compose logs --tail=100 app
curl -fsS http://127.0.0.1:4173/health
```

The health response must show `"database":"ok"` and `"redis":"ok"`. Startup
applies the app's migrations to the selected Supabase database. Verify the
`schema_migrations`, `users`, `sessions`, `devices`, and `pairing_sessions`
tables in Supabase's Table Editor.

When running `npm run phone` directly on the host instead, set
`DATABASE_URL` in `.env.local`; `server/env.ts` loads that file before `.env`.
Restart the app after changing the connection URL.

## Keep credentials private

- Never put a database password or connection string in source, shell history,
  screenshots, or chat. Prefer editing the ignored `.env.local` file.
- Use the Transaction Pooler URL for serverless deployments; function instances
  use a one-connection PostgreSQL pool.
- Do not use a Supabase client-side key as `DATABASE_URL`. This connection is
  server-only and grants direct database access.
- A successful local health check verifies the configured database connection,
  not phone pairing or the availability of unfinished sync features.
