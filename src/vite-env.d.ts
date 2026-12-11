/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly PUBLIC_BASE_URL: string;
  readonly API_URL: string;
  readonly WS_URL: string;
  readonly VITE_LIVE_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
