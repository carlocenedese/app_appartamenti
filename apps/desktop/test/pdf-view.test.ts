// Prova dell'app, 9 December 2026: the preview of a scan stayed white («JBig2 failed to
// initialize»), WebAssembly being off under the CSP of the window.
import { describe, expect, it, vi } from 'vitest';
import { PDFJS_FALLBACKS, PDFJS_WASM_DIR, pdfjsFallbacks } from '../vite.config';

const getDocument = vi.fn<(options: unknown) => unknown>(() => ({
  promise: Promise.reject(new Error('no PDF here')),
  destroy: () => Promise.resolve(),
}));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument }));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.mjs' }));

describe('the preview of a scan (prova app)', () => {
  it('asks pdf.js for its JS decoders, served by the app', async () => {
    const { pdfJsRenderer } = await import('../src/pdf-view');
    await expect(
      pdfJsRenderer.render(document.createElement('div'), new Uint8Array([1]), 1),
    ).rejects.toThrow();
    const options = getDocument.mock.calls[0]?.[0] as { useWasm: boolean; wasmUrl: string };
    expect(options.useWasm).toBe(false);
    expect(options.wasmUrl).toBe(new URL(`/${PDFJS_WASM_DIR}/`, document.baseURI).href);
  });

  it('writes the decoders into the build, and serves them in development', async () => {
    const plugin = pdfjsFallbacks();
    const emitted: { fileName: string; source: Uint8Array }[] = [];
    const generate = plugin.generateBundle as (this: unknown) => void;
    generate.call({ emitFile: (file: (typeof emitted)[number]) => emitted.push(file) });
    expect(emitted.map((f) => f.fileName)).toEqual([
      'pdfjs-wasm/jbig2_nowasm_fallback.js',
      'pdfjs-wasm/openjpeg_nowasm_fallback.js',
      // Their notices go with them (BSD, Apache-2.0).
      'pdfjs-wasm/LICENSE_JBIG2',
      'pdfjs-wasm/LICENSE_OPENJPEG',
      'pdfjs-wasm/LICENSE_PDFJS_JBIG2',
      'pdfjs-wasm/LICENSE_PDFJS_OPENJPEG',
    ]);
    for (const f of emitted.slice(0, 2)) {
      expect(Buffer.from(f.source).toString()).toContain('export default');
    }
    for (const f of emitted.slice(2)) expect(Buffer.from(f.source).toString()).toMatch(/Copyright/);

    type Handler = (req: { url: string }, res: unknown, next: () => void) => void;
    let handler: Handler | undefined;
    const configure = plugin.configureServer as (server: unknown) => void;
    configure({ middlewares: { use: (h: Handler) => (handler = h) } });
    const res = { setHeader: vi.fn(), end: vi.fn() };
    const next = vi.fn();
    handler?.({ url: `/${PDFJS_WASM_DIR}/${PDFJS_FALLBACKS[0] ?? ''}?v=1` }, res, next);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/javascript');
    expect(String(res.end.mock.calls[0]?.[0])).toContain('export default');
    handler?.({ url: `/${PDFJS_WASM_DIR}/jbig2.wasm` }, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('the same PDF, field after field (R533)', () => {
  it('opens the file once while it stays the same, and closes it for another one', async () => {
    const destroy = vi.fn(() => Promise.resolve());
    const page = {
      getViewport: () => ({ width: 100, height: 140 }),
      render: () => ({ promise: Promise.resolve() }),
    };
    getDocument.mockImplementation(() => ({
      promise: Promise.resolve({ numPages: 2, getPage: () => Promise.resolve(page) }),
      destroy,
    }));
    getDocument.mockClear();
    const { pdfJsRenderer } = await import('../src/pdf-view');
    const bytes = new Uint8Array([1, 2]);
    const box = document.createElement('div');
    await pdfJsRenderer.render(box, bytes, 1, [1, 2, 3, 4]);
    await pdfJsRenderer.render(box, bytes, 2);
    await pdfJsRenderer.render(box, bytes, 1, [5, 6, 7, 8], 2);
    expect(getDocument).toHaveBeenCalledTimes(1);
    expect(destroy).not.toHaveBeenCalled();
    await pdfJsRenderer.render(box, new Uint8Array([3]), 1);
    expect(getDocument).toHaveBeenCalledTimes(2);
    expect(destroy).toHaveBeenCalledOnce();
  });
});
