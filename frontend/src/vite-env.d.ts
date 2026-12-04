/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ARCHIVE_MODE?: string
  readonly VITE_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
