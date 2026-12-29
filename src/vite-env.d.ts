/// <reference types="vite/client" />

declare const __BUILD_TARGET__: 'web' | 'ext';

interface ImportMetaEnv {
  readonly VITE_CLOUD_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
