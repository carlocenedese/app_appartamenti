/**
 * The PDF on the left of «Da rivedere · Documenti» (Figma 03): one page drawn by pdf.js
 * (pdfjs-dist 6.5.438, Apache-2.0, chosen by user1 on 30 November 2026) with the box of the field
 * in focus highlighted. Everything stays in the window: the bytes come from the folder, the
 * worker and the code from the app's own files, no network (pdf.js 6 has no `eval` path).
 */
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { el } from './view-util';

GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * The JS decoders of scans (JBIG2, CCITT, JPEG 2000), served by the app (`PDFJS_WASM_DIR` of
 * vite.config.ts): WebAssembly is off, the CSP of the window has no 'wasm-unsafe-eval'. Absolute,
 * since the worker imports them from its own address.
 */
const wasmUrl = new URL('/pdfjs-wasm/', document.baseURI).href;

/** Draws `page` of the PDF `bytes` into `container`; `highlight` is a box in top-left points. */
export interface PdfRenderer {
  render(
    container: HTMLElement,
    bytes: Uint8Array,
    page: number,
    highlight?: [number, number, number, number],
    zoom?: number,
  ): Promise<{ pages: number }>;
}

/** Points to CSS pixels: the page is drawn this much larger than its size in points. */
const SCALE = 1.25;

/**
 * R533: the PDF shown stays open while the same bytes are drawn again (another field, page or
 * zoom), so a scan is not parsed and decoded again each time; another file closes it.
 */
let open: { bytes: Uint8Array; task: ReturnType<typeof getDocument> } | undefined;
function documentOf(bytes: Uint8Array): ReturnType<typeof getDocument>['promise'] {
  if (open?.bytes !== bytes) {
    void open?.task.destroy();
    // A copy: pdf.js takes the buffer over, and the caller keeps its bytes for the import.
    open = { bytes, task: getDocument({ data: bytes.slice(), useWasm: false, wasmUrl }) };
  }
  const { task } = open;
  // A file that does not open is tried again at the next drawing.
  task.promise.catch(() => {
    if (open?.task === task) open = undefined;
    void task.destroy();
  });
  return task.promise;
}

export const pdfJsRenderer: PdfRenderer = {
  async render(container, bytes, page, highlight, zoom = 1) {
    const pdf = await documentOf(bytes);
    // A page the file does not have: no preview rather than another page without its box.
    if (page < 1 || page > pdf.numPages) throw new RangeError('No such page');
    const pdfPage = await pdf.getPage(page);
    // Unrotated, as the reader measured the boxes (top-left points of the page as stored): a
    // page turned by its /Rotate shows sideways, but the box lands on its field.
    const viewport = pdfPage.getViewport({ scale: SCALE * zoom, rotation: 0 });
    // WebKit leaves a canvas blank above about 16.7 million pixels: a zoomed page on a sharp
    // screen is drawn a little less sharp instead.
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      Math.sqrt(16e6 / (viewport.width * viewport.height)),
    );
    const canvas = el('canvas', 'pdf-canvas');
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    // As wide as the column at 100%, wider (scrolled) when zoomed in.
    const frame = el('div', 'pdf-frame');
    frame.style.width = `${String(zoom * 100)}%`;
    frame.append(canvas);
    await pdfPage.render({
      canvas,
      viewport,
      transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    }).promise;
    if (highlight !== undefined) {
      const [x0, top, x1, bottom] = highlight;
      const mark = el('div', 'pdf-highlight');
      mark.setAttribute('aria-hidden', 'true');
      // In percent of the page: the box stays on its field whatever width the page is shown at.
      const w = viewport.width / (SCALE * zoom);
      const h = viewport.height / (SCALE * zoom);
      mark.style.left = `${String((x0 / w) * 100)}%`;
      mark.style.top = `${String((top / h) * 100)}%`;
      mark.style.width = `${String(((x1 - x0) / w) * 100)}%`;
      mark.style.height = `${String(((bottom - top) / h) * 100)}%`;
      frame.append(mark);
    }
    container.replaceChildren(frame);
    return { pages: pdf.numPages };
  },
};
