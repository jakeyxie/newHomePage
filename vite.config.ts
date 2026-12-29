import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { copyFileSync, existsSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig(() => {
  const target = process.env.VITE_TARGET === 'ext' ? 'ext' : 'web';
  const isExt = target === 'ext';
  const outDir = isExt ? 'dist-ext' : 'dist-web';

  return {
    base: isExt ? './' : '/',
    define: {
      __BUILD_TARGET__: JSON.stringify(target),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'newhomepage-dual-target',
        transformIndexHtml(html) {
          if (!isExt) return html;
          return html.replace(/\s*<link rel="manifest"[^>]*>\s*/g, '\n');
        },
        closeBundle() {
          const destDir = resolve(__dirname, outDir);
          if (isExt) {
            // Copy Chrome Manifest V3 and background service worker into dist-ext
            copyFileSync(
              resolve(__dirname, 'extension/manifest.json'),
              resolve(destDir, 'manifest.json')
            );
            copyFileSync(
              resolve(__dirname, 'extension/background.js'),
              resolve(destDir, 'background.js')
            );
            // Remove web-only PWA files from Chrome Extension package
            for (const webOnly of ['sw.js', 'manifest.webmanifest']) {
              const p = resolve(destDir, webOnly);
              if (existsSync(p)) unlinkSync(p);
            }
          }
        },
      },
    ],
    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2020',
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
        },
      },
    },
  };
});
