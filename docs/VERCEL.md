# Vercel deployment (Supabase + Redis)

The repository includes a Vercel Node.js function entry point, SPA/API rewrites,
and Redis pub/sub for WebSocket events across function instances. This is
deployment configuration, not evidence of a deployed or phone-tested service.
Vercel WebSockets require Fluid Compute; `vercel.json` enables it and limits a
connection to the configured function duration, so clients must reconnect.

## Set up the managed services

1. Create a Supabase project. In **Connect**, copy the PostgreSQL connection
   string for the **Transaction pooler** and keep its password private.
2. Create a Redis database that supports the Redis protocol and Pub/Sub (for
   example, Upstash Redis). Copy its TLS `rediss://` connection URL.
3. Import this repository into Vercel or link it with `npx vercel@latest link`.
   Use `npm run build` as the build command and `dist` as the output directory.

## Configure Vercel environment variables

Add these in **Project Settings → Environment Variables** for Production and
Preview. Never commit the values or paste database credentials into chat.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase Transaction Pooler connection string |
| `REDIS_URL` | Redis provider's TLS Redis URL (`rediss://...`) |
| `NODE_ENV` | `production` |
| `PUBLIC_BASE_URL` | The exact HTTPS origin users will open, without a trailing path |

Leave `API_URL` and `WS_URL` unset to use same-origin relative URLs. The app
uses `/api` for REST and rewrites `/ws` to the Vercel WebSocket endpoint.
Set `PUBLIC_BASE_URL` after the first deployment reveals the Vercel domain, or
before deploying if you already know the domain. Redeploy after changing it;
pairing refuses to start without this value.

## Deploy and check

```sh
npx vercel@latest deploy --prod
```

Check `https://YOUR_DOMAIN/health`; it must report both PostgreSQL and Redis as
`ok`. Then open the same origin in two browser profiles and run the pairing
flow. Check the Vercel function logs for startup, migration, and WebSocket
errors. The first cold start applies pending SQL migrations using a transaction
advisory lock; use the pooled Supabase URL because each function instance keeps
at most one PostgreSQL connection.

Vercel deployment is not considered verified until a real deployment passes
health and two-client pairing checks. This repository does not include Vercel
or Supabase project credentials; those must be provisioned by the account owner.
