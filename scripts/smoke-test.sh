#!/usr/bin/env bash
set -Eeuo pipefail

if [[ -z "${PUBLIC_BASE_URL:-}" ]]; then
  echo "Set PUBLIC_BASE_URL to the running HTTPS server before the smoke test." >&2
  exit 1
fi

if [[ ! "$PUBLIC_BASE_URL" =~ ^https:// ]]; then
  echo "The phone smoke test requires an HTTPS PUBLIC_BASE_URL." >&2
  exit 1
fi

E2E_BASE_URL="${PUBLIC_BASE_URL%/}" E2E_EXTERNAL=true npm run test:e2e:run
