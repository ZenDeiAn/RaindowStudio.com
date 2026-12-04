/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** OAuth Web client ID for the optional Google Drive sync of /widgets tools (docs/google-drive-sync.md). */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
