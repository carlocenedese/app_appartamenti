import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Where the app serves the JS decoders of pdf.js (the `wasmUrl` of pdf-view.ts). */
export const PDFJS_WASM_DIR = 'pdfjs-wasm';
/** The names the pdf.js worker imports from `wasmUrl` when WebAssembly is off. */
export const PDFJS_FALLBACKS = ['jbig2_nowasm_fallback.js', 'openjpeg_nowasm_fallback.js'];
const fallbackDir = join(
  dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')),
  'wasm',
);

/**
 * Scans in JBIG2, CCITT or JPEG 2000 are decoded by pdf.js with WebAssembly, which the CSP of the
 * window does not allow (no 'wasm-unsafe-eval'): its JS decoders instead, served by `vite dev` and
 * written into dist/ by `vite build` under `PDFJS_WASM_DIR`.
 */
export function pdfjsFallbacks(): Plugin {
  const prefix = `/${PDFJS_WASM_DIR}/`;
  return {
    name: 'pdfjs-nowasm-fallbacks',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const name = path.startsWith(prefix) ? path.slice(prefix.length) : undefined;
        if (name === undefined || !PDFJS_FALLBACKS.includes(name)) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'text/javascript');
        res.end(readFileSync(join(fallbackDir, name)));
      });
    },
    generateBundle() {
      for (const name of PDFJS_FALLBACKS) {
        this.emitFile({
          type: 'asset',
          fileName: `${PDFJS_WASM_DIR}/${name}`,
          source: readFileSync(join(fallbackDir, name)),
        });
      }
    },
  };
}

// Tauri loads the built files from dist/ (frontendDist in src-tauri/tauri.conf.json) and, in
// development, the dev server at the fixed address devUrl: a port that is taken is an error.
export default defineConfig({
  clearScreen: false,
  plugins: [pdfjsFallbacks()],
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
});
