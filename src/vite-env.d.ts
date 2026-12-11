/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly PUBLIC_BASE_URL: string;
  readonly API_URL: string;
  readonly WS_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
