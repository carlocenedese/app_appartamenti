import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExtractionResultSchema } from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import type { PdfRenderer } from '../src/pdf-view';
import {
  movementsHead,
  renderReview,
  warningStrip,
  reviewTabs,
  setTabCount,
  setRescanBusy,
  setRescanEmpty,
} from '../src/review';
import reviewCss from '../src/review.css?raw';
import type { ReviewInput } from '../src/review';
import type { ConfirmResult, ReviewDoc, TrustedResult } from '../src/review-data';
import { infoText } from './helpers/info';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const source = (page: number) => ({
  page,
  box: [10, 20, 110, 40] as [number, number, number, number],
  text: 't',
});

function reading(): ExtractionResult {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash: 'a'.repeat(64),
    fileName: 'gas.pdf',
    pages: 2,
    pageRange: [1, 2],
    status: 'da-confermare',
    profileId: 'p',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'gas',
    fields: {
      supplier: { value: 'Gasnova', confidence: 'high', source: source(1) },
      dueDate: { value: '2026-12-20', confidence: 'medium', source: source(2) },
      periodStart: { value: '2026-10-01', confidence: 'high', source: source(1) },
      periodEnd: { value: '2026-10-31', confidence: 'high', source: source(1) },
      amount: { value: 4620, confidence: 'high', source: source(1) },
    },
    parts: [],
    identifiers: [],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
  });
}
const doc = (over: Partial<ReviewDoc> = {}): ReviewDoc => ({
  pendingId: 'doc-1',
  apartmentId: 'a1',
  apartmentName: 'Appartamento Uno',
  path: 'AppartamentoUno/Da_smistare/gas.pdf',
  fileName: 'gas.pdf',
  bytes: new Uint8Array([1]),
  reading: reading(),
  reasons: [{ kind: 'profile', why: 'first-bill', message: 'Fornitore da confermare.' }],
  checks: [
    { code: 'consumption-alarm', severity: 'warn', message: 'Allarme consumi: importo +38,00 %.' },
  ],
  ...over,
});

let outlet: HTMLElement;
let pdf: { render: ReturnType<typeof vi.fn> } & PdfRenderer;
let input: ReviewInput & {
  onShow: ReturnType<typeof vi.fn>;
  onConfirm: ReturnType<typeof vi.fn>;
  onDismiss: ReturnType<typeof vi.fn>;
  onDone: ReturnType<typeof vi.fn>;
  toast: ReturnType<typeof vi.fn>;
};
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  // No document: what was typed in the test before goes, and the page held (R584).
  renderReview(document.createElement('div'), { docs: [] } as unknown as ReviewInput);
  pdf = { render: vi.fn(() => Promise.resolve({ pages: 2 })) };
  input = {
    docs: [doc(), doc({ pendingId: 'doc-2' })],
    index: 0,
    apartments: [
      { id: 'a1', name: 'Appartamento Uno' },
      { id: 'a2', name: 'Appartamento Due' },
    ],
    pdf,
    onShow: vi.fn<(index: number) => void>(),
    onConfirm: vi.fn(() =>
      Promise.resolve<ConfirmResult>({
        status: 'saved',
        apartmentName: 'Appartamento Uno',
        moved: true,
      }),
    ),
    onDismiss: vi.fn(() => Promise.resolve(true)),
    onDone: vi.fn<() => void>(),
    toast: vi.fn<(text: string) => void>(),
  };
});
const draw = () => renderReview(outlet, input);
const button = (name: string) =>
  [...outlet.querySelectorAll('button')].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement;
const field = (name: string) =>
  outlet.querySelector<HTMLInputElement>(`#campo-${name}`) as HTMLInputElement;

describe('renderReview', () => {
  it('gives Documenti and Movimenti one head, so the tabs stay where they are (R542)', () => {
    draw();
    const documents = outlet.querySelector('.page-head');
    const movements = movementsHead(document.createElement('h1'));
    expect(documents?.classList.contains('review-head')).toBe(true);
    expect(movements.classList.contains('review-head')).toBe(true);
    const heading = document.createElement('h1');
    heading.textContent = 'Da rivedere';
    // R573: no line under the title. R606 (F): no chip beside it either; the «i» stays.
    const head = movementsHead(heading);
    expect(head.querySelector('.page-head-text p')).toBeNull();
    expect(head.querySelector('.review-count')).toBeNull();
    expect(head.querySelector('h1 + .legend-host')).not.toBeNull();
    expect(heading.textContent).toBe('Da rivedere');
    expect(infoText(head, 'Informazioni su Da rivedere')).toBe(
      'Robin ignora le categorie della banca («Affitti incassati», «Bonifici ricevuti») e usa solo la classificazione che confermi.',
    );
    expect(documents?.querySelector('.page-head-text p')).toBeNull();
    // An example in a field reads as an example, not as a value (R543).
    expect(reviewCss).toMatch(
      /\.field-input::placeholder \{[^}]*color: var\(--testo-secondario\);[^}]*opacity: 1;/,
    );
    // Both are as high as the button of Movimenti, there or not (review.css).
    expect(reviewCss).toMatch(/\.review-head \{[^}]*min-height: var\(--pulsante-altezza\)/);
  });

  it('R606 (F): each tab has the chip of what waits in it, and says it in its name', () => {
    const nav = reviewTabs('movimenti', { documenti: 0, movimenti: 19 });
    expect(nav.getAttribute('aria-label')).toBe('Da rivedere');
    const [docs, moves] = [...nav.querySelectorAll('a')];
    expect([docs?.getAttribute('href'), moves?.getAttribute('href')]).toEqual([
      '#/da-rivedere',
      '#/movimenti',
    ]);
    expect([docs?.getAttribute('aria-current'), moves?.getAttribute('aria-current')]).toEqual([
      null,
      'page',
    ]);
    // Nothing waits: the word alone. Something waits: the chip right of the word, in the look of
    // today's (review-count), not read twice: the name of the tab says the count in words.
    expect([docs?.textContent, docs?.getAttribute('aria-label')]).toEqual(['Documenti', null]);
    expect(docs?.querySelector('.review-count')).toBeNull();
    expect(moves?.firstElementChild?.textContent).toBe('Movimenti');
    const chip = moves?.querySelector<HTMLElement>(':scope > span + .review-count');
    expect([chip?.textContent, chip?.getAttribute('aria-hidden')]).toEqual(['19', 'true']);
    expect(moves?.getAttribute('aria-label')).toBe('Movimenti, 19 da rivedere');
    expect(chip?.title).toBe(
      '19 movimenti aspettano la tua conferma: finché non li confermi, non entrano nei dati.',
    );
    // Mixed: two chips, each with its own number.
    setTabCount(nav, 'documenti', 2);
    expect(docs?.querySelector('.review-count')?.textContent).toBe('2');
    expect(docs?.getAttribute('aria-label')).toBe('Documenti, 2 da rivedere');
    expect(docs?.querySelector<HTMLElement>('.review-count')?.title).toBe(
      'Due voci aspettano la tua conferma: finché non confermi, non entrano nei dati.',
    );
    // A count that changes keeps the same tab (and the keyboard on it); one chip, or none.
    moves?.focus();
    setTabCount(nav, 'movimenti', 18);
    expect(document.activeElement === moves || !moves?.isConnected).toBe(true);
    expect(nav.querySelectorAll('a')[1]).toBe(moves);
    expect(moves?.querySelectorAll('.review-count')).toHaveLength(1);
    expect(moves?.getAttribute('aria-label')).toBe('Movimenti, 18 da rivedere');
    setTabCount(nav, 'movimenti', 0);
    expect([moves?.textContent, moves?.getAttribute('aria-label')]).toEqual(['Movimenti', null]);
    expect(reviewCss).toMatch(/\.tabs > \* > \.review-count \{[^}]*display: inline-grid;/);
  });

  it('says there is nothing to review', () => {
    input.docs = [];
    draw();
    expect(outlet.querySelector('h1')?.textContent).toBe('Da rivedere');
    expect(outlet.querySelector('.empty-state h2')?.textContent).toBe('Niente da rivedere');
    // Nothing waits: no chip, and no line under the title (R573).
    expect(outlet.querySelector('.page-head .review-count')).toBeNull();
    expect(outlet.querySelector('.page-head p')).toBeNull();
  });

  it('shows one document at a time, with where it is in the list', () => {
    draw();
    // R606 (F): the count is on the tab, not beside the title.
    expect(outlet.querySelector('.page-head .review-count')).toBeNull();
    expect(outlet.querySelector('.page-head p')).toBeNull();
    expect(outlet.querySelector('h1')?.textContent).toBe('Da rivedere');
    // A position as a fraction (UI audit B 32).
    expect(outlet.querySelector('.review-position')?.textContent).toBe('1/2');
    expect(button('Precedente').disabled).toBe(true);
    button('Successivo').click();
    expect(input.onShow).toHaveBeenCalledWith(1);
  });

  it('puts the fields to check first, with labels, required marks and their sign', () => {
    draw();
    const groups = [...outlet.querySelectorAll('.review-form .overline')].map((p) => p.textContent);
    expect(groups).toEqual(['Da controllare', 'Letti con sicurezza']);
    const labels = [...outlet.querySelectorAll('.field-label')].map((l) => l.textContent);
    expect(labels.slice(0, 3)).toEqual(['Numero fattura', 'Data di emissione', 'Scadenza']);
    expect(labels).toContain('Importo *');
    expect(field('dueDate').value).toBe('20/12/2026');
    expect(field('amount').value).toBe('€ 46,20');
    expect(outlet.textContent).toContain('* Campo obbligatorio');
    expect(outlet.querySelector('.banner-attention')?.textContent).toContain('Allarme consumi');
  });

  it('says the reasons in few lines, and opens the others past three (R543)', () => {
    input.docs = [
      doc({
        reasons: [
          {
            kind: 'profile',
            why: 'first-bill',
            message: 'Prima bolletta di questo fornitore: va confermata a mano.',
          },
          {
            kind: 'reading-status',
            status: 'da-confermare',
            message: 'La lettura è «da-confermare», non «riconosciuta».',
          },
          {
            kind: 'field',
            field: 'number',
            state: 'not-read',
            message: 'Il campo «numero» non è stato letto.',
          },
          {
            kind: 'field',
            field: 'issueDate',
            state: 'not-read',
            message: 'Il campo «data di emissione» non è stato letto.',
          },
          {
            kind: 'check',
            check: {
              code: 'status',
              severity: 'warn',
              message: 'Lettura da confermare: fornitore nuovo o cambiato, o campi dubbi.',
              about: { what: 'to-confirm' },
            },
            message: 'Lettura da confermare: fornitore nuovo o cambiato, o campi dubbi.',
          },
        ],
      }),
    ];
    draw();
    const box = outlet.querySelector<HTMLElement>('.banner-attention') ?? outlet;
    const lines = () =>
      [...box.querySelectorAll<HTMLElement>('.banner-detail')]
        .filter((p) => p.closest('[hidden], details:not([open])') === null)
        .map((p) => p.textContent);
    expect(lines()).toEqual(['2 campi non letti: numero e data di emissione']);
    expect(box.textContent).not.toContain('«da-confermare»');
    // A native disclosure with the same label (choice 29, R603; R543 C).
    const more = box.querySelector('details');
    expect(more?.querySelector('summary')?.textContent).toBe('Perché va confermata');
    expect(more?.open).toBe(false);
    if (more !== null) more.open = true;
    expect(lines()).toEqual([
      '2 campi non letti: numero e data di emissione',
      'Prima bolletta di questo fornitore: va confermata a mano.',
      'Lettura da confermare: fornitore nuovo o cambiato, o campi dubbi.',
      // C-L10: the alarm ends with the link to its thresholds.
      'Allarme consumi: importo +38,00 %. Soglie dei consumi',
    ]);
    // Three or fewer: all in sight, nothing to open.
    input.docs = [doc()];
    draw();
    expect(outlet.querySelector('.banner-attention button, .banner-attention details')).toBeNull();
  });

  it('shows the page of the field in focus, with its box', async () => {
    draw();
    await flush();
    pdf.render.mockClear();
    field('dueDate').dispatchEvent(new Event('focus'));
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([2, [10, 20, 110, 40], 1]);
  });

  it('turns the pages and zooms the PDF', async () => {
    draw();
    await flush();
    const tool = (label: string) =>
      outlet.querySelector<HTMLButtonElement>(`.pdf-tools button[aria-label="${label}"]`);
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('Pagina 1/2');
    expect(tool('Pagina precedente')?.disabled).toBe(true);
    pdf.render.mockClear();
    tool('Pagina successiva')?.click();
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([2, undefined, 1]);
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('Pagina 2/2');
    expect(tool('Pagina successiva')?.disabled).toBe(true);
    pdf.render.mockClear();
    tool('Ingrandisci')?.click();
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([2, undefined, 1.5]);
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('150%');
    tool('Ingrandisci')?.click();
    tool('Ingrandisci')?.click();
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('300%');
    expect(tool('Ingrandisci')?.disabled).toBe(true);
    for (let i = 0; i < 3; i += 1) tool('Riduci')?.click();
    expect(tool('Riduci')?.disabled).toBe(true);
  });

  it('keeps the page and zoom the person chose while they fill in the fields (R584)', async () => {
    draw();
    await flush();
    const tool = (label: string) =>
      outlet.querySelector<HTMLButtonElement>(`.pdf-tools button[aria-label="${label}"]`);
    // The type, first to check, has no place on the page: page 1.
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('Pagina 1/2');
    tool('Pagina successiva')?.click();
    tool('Ingrandisci')?.click();
    pdf.render.mockClear();
    // On page 2 the box of a field of page 2 still shows; a field of page 1 turns nothing.
    field('dueDate').dispatchEvent(new Event('focus'));
    expect(pdf.render.mock.calls.at(-1)?.slice(2)).toEqual([2, [10, 20, 110, 40], 1.5]);
    field('amount').dispatchEvent(new Event('focus'));
    expect(pdf.render.mock.calls.at(-1)?.slice(2)).toEqual([2, undefined, 1.5]);
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('Pagina 2/2');
    // Drawn again with the same document (new data, a failed batch): where it was.
    pdf.render.mockClear();
    draw();
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([2, undefined, 1.5]);
    expect(outlet.querySelector('.pdf-tools')?.textContent).toContain('150%');
    // Another document starts from its own page, at 100%.
    pdf.render.mockClear();
    input.index = 1;
    draw();
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([1, undefined, 1]);
    // An index past the end shows the last document, held now: its zoom stays.
    tool('Ingrandisci')?.click();
    pdf.render.mockClear();
    input.index = 5;
    draw();
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([1, undefined, 1.5]);
    // Back to the first: it starts again too.
    pdf.render.mockClear();
    input.index = 0;
    draw();
    expect(pdf.render.mock.calls[0]?.slice(2)).toEqual([1, undefined, 1]);
  });

  it('opens the PDF from its name inside the app; in the browser the name is plain (R584)', () => {
    draw();
    expect(outlet.querySelector('.review-pdf p button')).toBeNull();
    expect(outlet.querySelector('.review-pdf p')?.textContent).toBe('gas.pdf · 2 pagine');
    const onOpenPdf = vi.fn();
    input.onOpenPdf = onOpenPdf;
    draw();
    const name = outlet.querySelector<HTMLButtonElement>('.review-pdf p button.btn-link');
    expect(name?.textContent).toBe('gas.pdf');
    expect(name?.type).toBe('button');
    // What it does in the house tooltip, read after the name (R603 round 1, m6).
    const tip = name?.parentElement?.querySelector('[role=tooltip]');
    expect([
      name?.getAttribute('aria-label'),
      name?.hasAttribute('title'),
      tip?.textContent,
      name?.getAttribute('aria-describedby'),
    ]).toEqual(['gas.pdf', false, 'Apri con il lettore del computer', tip?.id]);
    name?.click();
    expect(onOpenPdf).toHaveBeenCalledWith('AppartamentoUno/Da_smistare/gas.pdf');
    // No name to show: no empty button.
    const nameless = doc();
    delete nameless.fileName;
    input.docs = [nameless];
    draw();
    expect(outlet.querySelector('.review-pdf p button')).toBeNull();
  });

  it('keeps the tools still and the box as high as the window: only the page scrolls (R533)', async () => {
    // A zoomed page used to scroll the tools away and make the box taller.
    expect(reviewCss).toMatch(
      /\.review-pdf:has\(\.pdf-page\) \{[^}]*position: sticky;[^}]*height: calc\(100vh[^}]*overflow: hidden;/,
    );
    expect(reviewCss).toMatch(
      /\.pdf-page \{[^}]*flex: 1 1 0;[^}]*min-height: 0;[^}]*overflow: auto;/,
    );
    draw();
    await flush();
    const page = outlet.querySelector<HTMLElement>('.pdf-page');
    if (page === null) throw new Error('no page');
    page.scrollTop = 200;
    outlet
      .querySelector<HTMLButtonElement>('.pdf-tools button[aria-label="Pagina successiva"]')
      ?.click();
    await flush();
    expect(page.scrollTop).toBe(0);
  });

  it('checks a field when the person leaves it', () => {
    draw();
    field('dueDate').value = '2O/12/2026';
    field('dueDate').dispatchEvent(new Event('blur'));
    expect(outlet.querySelector('#campo-dueDate-errore')?.textContent).toBe(
      'Scrivi una data come 20/12/2026.',
    );
    expect(field('dueDate').getAttribute('aria-invalid')).toBe('true');
    expect(field('dueDate').getAttribute('aria-describedby')).toBe(
      'campo-dueDate-segno campo-dueDate-errore',
    );
    // A field read with confidence and now in error is described by its error alone.
    const supplier = field('supplier') as HTMLInputElement;
    supplier.value = '';
    supplier.dispatchEvent(new Event('blur'));
    expect(supplier.getAttribute('aria-describedby')).toBe('campo-supplier-errore');
    field('dueDate').value = '20/12/2026';
    field('dueDate').dispatchEvent(new Event('blur'));
    expect(field('dueDate').hasAttribute('aria-invalid')).toBe(false);
  });

  it('reads the end of the period against its start when the person leaves it', () => {
    draw();
    field('periodStart').value = '01/12/2026';
    field('periodEnd').value = '01/11/2026';
    field('periodEnd').dispatchEvent(new Event('blur'));
    expect(outlet.querySelector('#campo-periodEnd-errore')?.textContent).toBe(
      'Il periodo finisce prima di cominciare.',
    );
    // Said under the end also when the start is the one left, and gone when the start is fixed.
    field('periodStart').value = '01/10/2026';
    field('periodStart').dispatchEvent(new Event('blur'));
    expect(outlet.querySelector('#campo-periodEnd-errore')?.textContent).toBe('');
    expect(field('periodEnd').hasAttribute('aria-invalid')).toBe(false);
    field('periodStart').value = '01/12/2026';
    field('periodStart').dispatchEvent(new Event('blur'));
    expect(outlet.querySelector('#campo-periodEnd-errore')?.textContent).toBe(
      'Il periodo finisce prima di cominciare.',
    );
    expect(outlet.querySelector('#campo-periodStart-errore')?.textContent).toBe('');
    // An end that does not read keeps its own error, whatever the start.
    field('periodEnd').value = '31/11/2026';
    field('periodEnd').dispatchEvent(new Event('blur'));
    field('periodStart').dispatchEvent(new Event('blur'));
    expect(outlet.querySelector('#campo-periodEnd-errore')?.textContent).toMatch(
      /^Scrivi una data/,
    );
  });

  it('keeps what was typed when the document comes back, and has nothing to skip to alone', () => {
    draw();
    field('supplier').value = 'Luce Nuova';
    field('supplier').dispatchEvent(new Event('input'));
    draw();
    expect(field('supplier').value).toBe('Luce Nuova');
    expect(button('Successivo').disabled).toBe(false);
    // The list read again gives new objects: what was typed follows the document, not the object.
    input.docs = [doc()];
    draw();
    expect(field('supplier').value).toBe('Luce Nuova');
    expect(button('Successivo').disabled).toBe(true);
    // Gone from the list, it takes what was typed with it.
    input.docs = [doc({ pendingId: 'doc-2' })];
    draw();
    input.docs = [doc()];
    draw();
    expect(field('supplier').value).not.toBe('Luce Nuova');
  });

  it('confirms with the corrections and the apartment chosen, then moves on', async () => {
    draw();
    field('dueDate').value = '21/12/2026';
    (outlet.querySelector('#campo-appartamento') as HTMLSelectElement).value = 'a2';
    button('Conferma la bolletta').click();
    await flush();
    expect(input.onConfirm).toHaveBeenCalledWith(input.docs[0], {
      apartmentId: 'a2',
      corrections: { dueDate: '2026-12-21' },
    });
    expect(input.toast).toHaveBeenCalledWith('Bolletta salvata in Appartamento Uno.');
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('adds the warning of a bill of the same type and period (plan 87)', async () => {
    input.onConfirm.mockResolvedValueOnce({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: true,
      warning: 'Attenzione: c’è già una bolletta.',
    });
    draw();
    button('Conferma la bolletta').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Bolletta salvata in Appartamento Uno. Attenzione: c’è già una bolletta.',
    );
  });

  it('adds the note of a closed period or of an empty file to the message (audit)', async () => {
    input.onConfirm.mockResolvedValueOnce({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: false,
      note: 'Togli a mano il file vuoto in A/x.pdf.',
    });
    draw();
    button('Conferma la bolletta').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Bolletta salvata in Appartamento Uno; il PDF è rimasto in Da_smistare. Togli a mano il file vuoto in A/x.pdf.',
    );
  });

  it('does not confirm with a field to fix, and goes to it', () => {
    draw();
    field('amount').value = 'tanto';
    button('Conferma la bolletta').click();
    expect(input.onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field('amount'));
  });

  it('says why the core refused, and keeps the document', async () => {
    input.onConfirm.mockResolvedValueOnce({
      status: 'rejected',
      reason: 'Il periodo finisce prima di cominciare.',
    });
    draw();
    button('Conferma la bolletta').click();
    await flush();
    expect(outlet.querySelector('.review-fields [role="alert"]')?.textContent).toBe(
      'Il periodo finisce prima di cominciare.',
    );
    expect(input.onDone).not.toHaveBeenCalled();
    expect(button('Conferma la bolletta').disabled).toBe(false);
  });

  it('sets a document aside, or skips to the next', async () => {
    draw();
    button('Successivo').click();
    expect(input.onShow).toHaveBeenCalledWith(1);
    button('Non è una bolletta').click();
    await flush();
    expect(input.onDismiss).toHaveBeenCalledWith(input.docs[0], expect.any(Array));
    expect(input.toast).toHaveBeenCalledWith('Documento messo da parte: non è una bolletta.');
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('says when the PDF of a document is not found, and still lets it be set aside', async () => {
    input.docs = [doc({ problem: 'not-found', reading: undefined, bytes: undefined })];
    draw();
    expect(outlet.textContent).toContain(
      'Non trovo più il PDF di questo documento in Da_smistare: forse è stato tolto o sostituito. Se la bolletta è arrivata di nuovo, è un altro documento da rivedere: questo toglilo con «Non è una bolletta».',
    );
    expect(button('Conferma la bolletta')).toBeUndefined();
    expect(button('Successivo').disabled).toBe(true);
    button('Non è una bolletta').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith('Documento messo da parte: non è una bolletta.');
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('keeps the fields when the preview cannot be drawn', async () => {
    pdf.render.mockRejectedValueOnce(new Error('canvas'));
    draw();
    await flush();
    expect(outlet.querySelector('.pdf-page')?.textContent).toMatch(
      /^L'anteprima non si può mostrare/,
    );
    expect(field('amount')).not.toBeNull();
  });

  it('puts the keyboard on the document shown after an action, not on the first opening', async () => {
    draw();
    expect(document.activeElement).not.toBe(outlet.querySelector('.review-position'));
    button('Conferma la bolletta').focus();
    input.onDone.mockImplementation(() => renderReview(outlet, { ...input, focusOnDraw: true }));
    button('Conferma la bolletta').click();
    await flush();
    expect(document.activeElement).toBe(outlet.querySelector('.review-position'));
  });

  it('tells a possible duplicate from a sure one', async () => {
    input.onConfirm.mockResolvedValueOnce({ status: 'possible-duplicate' });
    draw();
    button('Conferma la bolletta').click();
    await flush();
    expect(outlet.querySelector('.review-fields [role="alert"]')?.textContent).toMatch(/^Forse/);
  });

  it('shows a TARI notice as read and confirms it as it is', async () => {
    const tari = reading();
    input.docs = [
      doc({ reading: { ...tari, kind: 'tari', documentKind: 'tari', category: null } }),
    ];
    draw();
    expect(field('amount').disabled).toBe(true);
    // It says what it is and why its fields do not change.
    expect(outlet.querySelector('.review-nav .muted')?.textContent).toMatch(/^Avviso TARI/);
    expect(outlet.textContent).toContain('I dati letti di un avviso TARI non si cambiano.');
    // Only the apartment is chosen; the read fields carry no mark of required.
    expect(outlet.querySelector<HTMLSelectElement>('#campo-appartamento')?.disabled).toBe(false);
    expect(outlet.querySelector('label[for="campo-amount"]')?.textContent).toBe('Importo');
    // Nor a hint to fill in what cannot be changed.
    const empty = field('issueDate').closest('.field');
    expect(empty).not.toBeNull();
    expect(empty?.querySelector('.field-help')).toBeNull();
    input.onConfirm.mockResolvedValueOnce({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: true,
    });
    button("Conferma l'avviso").click();
    await flush();
    expect(input.onConfirm).toHaveBeenCalledWith(input.docs[0], {
      apartmentId: 'a1',
      corrections: {},
    });
    // Its PDF is filed (R396, R610): no word of Da_smistare.
    expect(input.toast).toHaveBeenCalledWith('Avviso TARI salvato in Appartamento Uno.');
  });

  it('R611: asks whose each utility of a shared TARI notice is, before confirming', async () => {
    const part = (label: string, amount: number) => ({ label, amount, source: source(2) });
    const tari = {
      ...reading(),
      kind: 'tari',
      documentKind: 'tari',
      category: null,
      // The first is read twice: one utility, one choice.
      parts: [
        part('00000000000001', 1000),
        part('00000000000001', 2000),
        part('00000000000002', 1620),
      ],
    } as ExtractionResult;
    const unknown = (label: string) => ({
      code: 'unknown-part',
      severity: 'fail' as const,
      message: 'Collegala qui sotto.',
      about: { what: 'unknown-part' as const, label },
    });
    input.docs = [
      doc({
        reading: tari,
        checks: ['00000000000001', '00000000000001', '00000000000002'].map(unknown),
      }),
    ];
    draw();
    // The type is no datum of a TARI notice: no empty field that cannot be filled in.
    expect(field('category')).toBeNull();
    const selects = [...outlet.querySelectorAll<HTMLSelectElement>('select[id^="campo-utenza-"]')];
    expect(selects).toHaveLength(2);
    expect(outlet.querySelector('label[for="campo-utenza-0"]')?.textContent).toBe(
      '00000000000001 · € 30,00 *',
    );
    button("Conferma l'avviso").click();
    expect(input.onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(selects[0]);
    expect(outlet.querySelector('#campo-utenza-0-errore')?.textContent).toBe(
      "Scegli l'appartamento.",
    );
    const choose = (...ids: string[]) => {
      for (const [i, id] of ids.entries()) {
        const select = selects[i] as HTMLSelectElement;
        select.value = id;
        select.dispatchEvent(new Event('input'));
      }
      button("Conferma l'avviso").click();
    };
    choose('a1', 'a1');
    expect(input.onConfirm).not.toHaveBeenCalled();
    expect(outlet.querySelector('#campo-utenza-1-errore')?.textContent).toBe(
      "Questo appartamento è già scelto per un'altra utenza.",
    );
    choose('a1', 'a2');
    await flush();
    expect(input.onConfirm).toHaveBeenCalledWith(input.docs[0], {
      apartmentId: 'a1',
      corrections: {},
      links: [
        { label: '00000000000001', apartmentId: 'a1' },
        { label: '00000000000002', apartmentId: 'a2' },
      ],
    });
  });

  it('R614: shows the utility Robin already knows beside the one it asks about', () => {
    const part = (label: string, amount: number) => ({ label, amount, source: source(2) });
    input.docs = [
      doc({
        reading: {
          ...reading(),
          kind: 'tari',
          documentKind: 'tari',
          category: null,
          parts: [part('00000000000001', 3000), part('00000000000002', 1620)],
        } as ExtractionResult,
        checks: [
          {
            code: 'outside-part',
            severity: 'ok',
            message: '',
            about: { what: 'outside-part', label: '00000000000001' },
          },
        ],
        linked: [{ label: '00000000000002', apartments: ['Appartamento Uno'] }],
      }),
    ];
    draw();
    expect([...outlet.querySelectorAll('.utility-known')].map((p) => p.textContent)).toEqual([
      '00000000000002 · € 16,20 · Appartamento Uno',
    ]);
    expect(outlet.querySelectorAll('select[id^="campo-utenza-"]')).toHaveLength(1);
  });

  it('R611: takes «Non è in Robin» for a utility, not for all of them', async () => {
    const part = (label: string, amount: number) => ({ label, amount, source: source(2) });
    const about = (what: 'unknown-part' | 'outside-part', label: string) => ({
      code: what,
      severity: what === 'unknown-part' ? ('fail' as const) : ('ok' as const),
      message: '',
      about: { what, label },
    });
    const parts = [part('00000000000001', 3000), part('00000000000002', 1620)];
    input.docs = [
      doc({
        reading: {
          ...reading(),
          kind: 'tari',
          documentKind: 'tari',
          category: null,
          parts,
        } as ExtractionResult,
        // The second was said not in Robin on an earlier notice.
        checks: [about('unknown-part', '00000000000001'), about('outside-part', '00000000000002')],
      }),
    ];
    draw();
    expect(outlet.querySelector('.utility-known')).toBeNull();
    const [one, two] = [
      ...outlet.querySelectorAll<HTMLSelectElement>('select[id^="campo-utenza-"]'),
    ] as [HTMLSelectElement, HTMLSelectElement];
    expect(two.selectedOptions[0]?.textContent).toBe('Non è in Robin');
    one.value = two.value;
    button("Conferma l'avviso").click();
    expect(input.onConfirm).not.toHaveBeenCalled();
    expect(outlet.querySelector('#campo-utenza-0-errore')?.textContent).toBe(
      "Almeno un'utenza deve essere di un appartamento in Robin.",
    );
    one.value = 'a1';
    button("Conferma l'avviso").click();
    await flush();
    expect(input.onConfirm.mock.calls[0]?.[1]).toMatchObject({
      links: [{ label: '00000000000001', apartmentId: 'a1' }, { label: '00000000000002' }],
    });
  });

  it('keeps the preview of the field in focus when an older one arrives late', async () => {
    let late: () => void = () => undefined;
    pdf.render.mockImplementationOnce(
      (container: HTMLElement) =>
        new Promise((resolve) => {
          late = () => {
            container.textContent = 'vecchia';
            resolve({ pages: 2 });
          };
        }),
    );
    pdf.render.mockImplementationOnce((container: HTMLElement) => {
      container.textContent = 'nuova';
      return Promise.resolve({ pages: 2 });
    });
    draw();
    field('supplier').dispatchEvent(new Event('focus'));
    await flush();
    late();
    await flush();
    expect(outlet.querySelector('.pdf-page')?.textContent).toBe('nuova');
  });
});

describe('R568: «Registra quelle dei fornitori fidati»', () => {
  const trusted = (id: string) => doc({ pendingId: id, trusted: true });
  const register = (result: {
    registered: number;
    stayed: number;
    notMoved: number;
    samePeriod?: number;
    emptyFiles?: string[];
    busy?: number;
    undo: string[];
  }) => vi.fn(() => Promise.resolve({ samePeriod: 0, ...result }));

  it('shows only with something to register, its count in the label and an «i»', () => {
    draw();
    expect(outlet.querySelector('.review-trusted')).toBeNull();
    input.docs = [trusted('doc-1'), trusted('doc-2'), doc({ pendingId: 'doc-3' })];
    input.onRegisterTrusted = register({ registered: 2, stayed: 0, notMoved: 0, undo: [] });
    draw();
    const bar = outlet.querySelector('.review-trusted');
    expect(bar?.textContent).toContain('2 bollette sono di fornitori fidati e lette senza dubbi');
    // The green happy Robin, decorative.
    expect(bar?.querySelector('.robin-ok')?.getAttribute('aria-hidden')).toBe('true');
    expect(button('Registra le 2').disabled).toBe(false);
    // One primary per screen: «Conferma» (UI audit B 4).
    expect(button('Registra le 2').classList.contains('btn-secondary')).toBe(true);
    expect(infoText(outlet, 'Informazioni sulle bollette dei fornitori fidati')).toContain(
      'Cronologia',
    );
    input.docs = [trusted('doc-1'), doc({ pendingId: 'doc-2' })];
    draw();
    expect(outlet.querySelector('.review-trusted')?.textContent).toContain(
      '1 bolletta è di un fornitore fidato e letta senza dubbi',
    );
    expect(button('Registra')).toBeDefined();
  });

  it('is off while the folder is read-only', () => {
    input.docs = [trusted('doc-1')];
    input.onRegisterTrusted = register({ registered: 1, stayed: 0, notMoved: 0, undo: [] });
    input.writable = false;
    draw();
    expect(button('Registra').disabled).toBe(true);
  });

  it('registers them, says how many with «Annulla» for all, and draws the list again', async () => {
    input.docs = [trusted('doc-1'), trusted('doc-2'), trusted('doc-3')];
    input.onRegisterTrusted = register({
      registered: 3,
      stayed: 0,
      notMoved: 0,
      undo: ['o1', 'o2', 'o3'],
    });
    draw();
    button('Registra le 3').click();
    await flush();
    expect(input.onRegisterTrusted).toHaveBeenCalledWith(input.docs);
    expect(input.toast).toHaveBeenCalledWith('Registrate 3 bollette.', ['o1', 'o2', 'o3']);
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('keeps the batch and «Conferma» off across redraws until it ends: no second batch', async () => {
    let end: (r: TrustedResult) => void = () => undefined;
    const run = vi.fn(() => new Promise<TrustedResult>((resolve) => (end = resolve)));
    input.docs = [trusted('doc-1'), trusted('doc-2')];
    input.onRegisterTrusted = run;
    draw();
    button('Registra le 2').click();
    // The page draws again meanwhile (an arrow, «Salta», a load).
    draw();
    expect(button('Registra le 2').disabled).toBe(true);
    expect(button('Conferma la bolletta').disabled).toBe(true);
    expect(button('Altre azioni').disabled).toBe(true);
    button('Registra le 2').click();
    expect(run).toHaveBeenCalledOnce();
    end({ registered: 2, stayed: 0, notMoved: 0, samePeriod: 0, undo: [] });
    await flush();
    draw();
    expect(button('Registra le 2').disabled).toBe(false);
    expect(button('Conferma la bolletta').disabled).toBe(false);
  });

  it('gives the keyboard back to «Registra» when the batch fails', async () => {
    input.docs = [trusted('doc-1'), trusted('doc-2')];
    input.onRegisterTrusted = vi.fn(() => Promise.reject(new Error('x')));
    draw();
    button('Registra le 2').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Non è stato possibile registrarle. Riprova tra poco.',
    );
    expect(button('Registra le 2').disabled).toBe(false);
    expect(document.activeElement).toBe(button('Registra le 2'));
  });

  it('warns when some have a bill of the same type and period already (plan 87)', async () => {
    input.docs = [trusted('doc-1'), trusted('doc-2')];
    input.onRegisterTrusted = register({
      registered: 2,
      stayed: 0,
      notMoved: 0,
      samePeriod: 1,
      undo: ['o1', 'o2'],
    });
    draw();
    button('Registra le 2').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Registrate 2 bollette. Attenzione: per una c’è già una bolletta dello stesso tipo e dello stesso periodo: controlla in Bollette.',
      ['o1', 'o2'],
    );
  });

  it('says how many stayed, and which PDFs did not move', async () => {
    input.docs = [trusted('doc-1'), trusted('doc-2'), trusted('doc-3')];
    input.onRegisterTrusted = register({ registered: 1, stayed: 2, notMoved: 1, undo: ['o1'] });
    draw();
    button('Registra le 3').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Registrata una bolletta; 2 sono rimaste da rivedere. Il PDF di una è rimasto in Da_smistare.',
      ['o1'],
    );
  });

  it('names the empty file a move left in Bollette (audit)', async () => {
    input.docs = [trusted('doc-1')];
    input.onRegisterTrusted = register({
      registered: 1,
      stayed: 0,
      notMoved: 1,
      emptyFiles: ['A/x.pdf'],
      undo: ['o1'],
    });
    draw();
    button('Registra').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Registrata una bolletta. Il PDF di una è rimasto in Da_smistare. Togli a mano il file vuoto in A/x.pdf.',
      ['o1'],
    );
  });

  it('says when the PDFs that stayed are open in another program (NATIVE-2)', async () => {
    input.docs = [trusted('doc-1'), trusted('doc-2')];
    input.onRegisterTrusted = register({
      registered: 2,
      stayed: 0,
      notMoved: 2,
      busy: 2,
      undo: ['o1', 'o2'],
    });
    draw();
    button('Registra le 2').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Registrate 2 bollette. I PDF di 2 sono rimasti in Da_smistare. 2 PDF sono aperti in un altro programma: chiudili e premi «Controlla Da_smistare».',
      ['o1', 'o2'],
    );
    // One of the two: «Il PDF» would not say which.
    input.onRegisterTrusted = register({
      registered: 2,
      stayed: 0,
      notMoved: 2,
      busy: 1,
      undo: ['o1', 'o2'],
    });
    draw();
    button('Registra le 2').click();
    await flush();
    expect(input.toast).toHaveBeenLastCalledWith(
      'Registrate 2 bollette. I PDF di 2 sono rimasti in Da_smistare. Uno è aperto in un altro programma: chiudilo e premi «Controlla Da_smistare».',
      ['o1', 'o2'],
    );
  });
});

describe('R569: the document view in one bar', () => {
  it('puts the round arrows on each side of where it is, then what it is', () => {
    draw();
    const nav = outlet.querySelector('.review-nav') as HTMLElement;
    const parts = [...nav.children].map(
      (c) => (c.querySelector('button') ?? c).getAttribute('aria-label') ?? c.textContent ?? '',
    );
    expect(parts).toEqual(['Precedente', '1/2', 'Successivo', 'Bolletta gas · Appartamento Uno']);
    expect(button('Successivo').classList.contains('btn-step')).toBe(true);
    expect(button('Successivo').textContent).toBe('›');
    // Their word in the house tooltip, not `title` (R603 round 1, m6).
    expect(button('Successivo').hasAttribute('title')).toBe(false);
    expect(button('Successivo').parentElement?.querySelector('[role=tooltip]')?.textContent).toBe(
      'Successivo',
    );
  });

  it('says why it waits in one line, with no title and no bird', () => {
    draw();
    const line = outlet.querySelector('.review-warning') as HTMLElement;
    expect(line.textContent).toContain('Fornitore da confermare.');
    expect(line.querySelector('.banner-title, .robin-attention')).toBeNull();
    // Above the fields, inside the form card.
    expect(line.parentElement?.classList.contains('card')).toBe(true);
    expect(line.compareDocumentPosition(outlet.querySelector('form') as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('puts each field beside its pair; a field without its pair takes the whole row', () => {
    draw();
    const wide = (name: string) =>
      field(name).closest('.field')?.classList.contains('field-wide') === true;
    expect(wide('supplier')).toBe(true);
    expect(wide('periodStart')).toBe(false);
    expect(wide('periodEnd')).toBe(false);
    // Its pair, the due date, is to check: each one alone in its group.
    expect(wide('amount')).toBe(true);
    expect(wide('dueDate')).toBe(true);
    const order = [...outlet.querySelectorAll('.review-grid .field-input')].map((i) => i.id);
    expect(order.indexOf('campo-periodEnd')).toBe(order.indexOf('campo-periodStart') + 1);
  });

  it('has one bar: «Conferma» the only primary, «⋯» with «Non è una bolletta»', async () => {
    draw();
    const bar = outlet.querySelector('.review-bar') as HTMLElement;
    expect(bar.parentElement?.classList.contains('card')).toBe(true);
    expect(outlet.querySelectorAll('.btn-primary')).toHaveLength(1);
    expect(button('Conferma la bolletta').textContent).toBe('Conferma');
    const more = button('Altre azioni');
    expect(more.getAttribute('aria-haspopup')).toBe('menu');
    // One name for the button and its menu.
    expect(bar.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Altre azioni');
    expect(
      [...bar.querySelectorAll('[role="menuitem"], .row-menu-item')].map((b) => b.textContent),
    ).toEqual(['Non è una bolletta']);
    input.onDismiss.mockResolvedValueOnce(false);
    button('Non è una bolletta').click();
    await flush();
    // Not set aside: the keyboard is back on «⋯», the reason under the bar.
    expect(document.activeElement).toBe(more);
    expect(outlet.querySelector('[role="alert"]')?.textContent).toContain(
      'la cartella va controllata',
    );
  });

  it('opens the PDF from its name inside the app, not twice from «⋯» (UI audit B 19)', () => {
    draw();
    expect(button('Apri il PDF')).toBeUndefined();
    const onOpenPdf = vi.fn();
    input.onOpenPdf = onOpenPdf;
    draw();
    expect(button('Apri il PDF')).toBeUndefined();
    outlet.querySelector<HTMLButtonElement>('.review-pdf .btn-link')?.click();
    expect(onOpenPdf).toHaveBeenCalledWith('AppartamentoUno/Da_smistare/gas.pdf');
    // A document that cannot be read has no name to press: «⋯» offers it.
    input.docs = [doc({ problem: 'unreadable' })];
    draw();
    button('Apri il PDF').click();
    expect(onOpenPdf).toHaveBeenCalledTimes(2);
  });

  it('says what the apartment means in an «i» (UI audit B 5)', () => {
    draw();
    expect(infoText(outlet, 'Informazioni su Appartamento')).toBe(
      'Quello della cartella Da_smistare in cui era il PDF.',
    );
    expect(outlet.querySelector('#campo-appartamento')?.getAttribute('aria-describedby')).toBe(
      'campo-appartamento-info',
    );
  });

  it('shows Robin asleep when there is nothing to review', () => {
    input.docs = [];
    draw();
    const robin = outlet.querySelector('.empty-state .robin-sleep');
    expect(robin?.getAttribute('aria-hidden')).toBe('true');
    expect(outlet.querySelector('.empty-state')?.textContent).toContain('Niente da rivedere');
  });
});

describe('R583: «Controlla Da_smistare»', () => {
  const rescan = () => outlet.querySelector<HTMLButtonElement>('.rescan-button');
  const tip = () => rescan()?.parentElement?.querySelector('[role="tooltip"]');
  const description = () => {
    const id = rescan()?.getAttribute('aria-describedby');
    return id === null || id === undefined ? undefined : document.getElementById(id)?.textContent;
  };
  const off = () => rescan()?.getAttribute('aria-disabled') === 'true';

  it('is not there without a reading of the folder', () => {
    draw();
    expect(rescan()).toBeNull();
  });

  it('is a round icon right after the title, with the list or without', () => {
    input.rescan = { run: vi.fn(() => Promise.resolve()), busy: false, empty: false };
    for (const docs of [input.docs, []]) {
      input.docs = docs;
      draw();
      const button = rescan();
      expect(button?.getAttribute('aria-label')).toBe('Controlla Da_smistare');
      // The tooltip of the app, on hover and on keyboard focus; not read out a second time.
      expect(tip()?.textContent).toBe('Controlla Da_smistare');
      expect(button?.hasAttribute('aria-describedby')).toBe(false);
      expect(button?.classList.contains('icon-button')).toBe(true);
      expect(outlet.querySelector('h1')?.nextElementSibling?.contains(button ?? null)).toBe(true);
      // The arrow in its own group, so it can move; the drawing is not read out.
      expect(button?.querySelector('svg g.arr')).not.toBeNull();
      expect(button?.querySelector('svg g.tray')).not.toBeNull();
      expect(button?.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('reads once at a time: busy until the reading ends, a second press does nothing', async () => {
    let end = (): void => undefined;
    const run = vi.fn(() => new Promise<void>((resolve) => (end = resolve)));
    input.rescan = { run, busy: false, empty: false };
    draw();
    rescan()?.click();
    expect(rescan()?.getAttribute('aria-busy')).toBe('true');
    rescan()?.click();
    expect(run).toHaveBeenCalledOnce();
    end();
    await flush();
    expect(rescan()?.hasAttribute('aria-busy')).toBe(false);
  });

  it('drawn again while a reading is under way: still busy, a press does nothing', () => {
    const run = vi.fn(() => Promise.resolve());
    input.rescan = { run, busy: true, empty: false };
    draw();
    expect(rescan()?.getAttribute('aria-busy')).toBe('true');
    rescan()?.click();
    expect(run).not.toHaveBeenCalled();
    setRescanBusy(outlet, false);
    rescan()?.click();
    expect(run).toHaveBeenCalledOnce();
  });

  it('is off, focusable, saying why, while every Da_smistare is empty', () => {
    const run = vi.fn(() => Promise.resolve());
    input.rescan = { run, busy: false, empty: true };
    draw();
    expect(off()).toBe(true);
    expect(rescan()?.disabled).toBe(false);
    expect(tip()?.textContent).toBe('Da_smistare è vuota');
    expect(description()).toBe('Da_smistare è vuota');
    rescan()?.click();
    expect(run).not.toHaveBeenCalled();
    setRescanEmpty(outlet, false);
    expect(off()).toBe(false);
    expect(tip()?.textContent).toBe('Controlla Da_smistare');
    expect(rescan()?.hasAttribute('aria-describedby')).toBe(false);
    setRescanEmpty(outlet, true);
    expect(off()).toBe(true);
  });

  it('is off with nothing to say until the first listing answers, the paragraph of the tooltip kept', () => {
    const run = vi.fn(() => Promise.resolve());
    input.rescan = { run, busy: false, empty: undefined };
    draw();
    expect(off()).toBe(true);
    expect(rescan()?.hasAttribute('aria-describedby')).toBe(false);
    expect(tip()?.querySelector('.legend-paragraph')?.textContent).toBe('Controlla Da_smistare');
    rescan()?.click();
    expect(run).not.toHaveBeenCalled();
    setRescanEmpty(outlet, true);
    expect(tip()?.querySelector('.legend-paragraph')?.textContent).toBe('Da_smistare è vuota');
    setRescanEmpty(outlet, false);
    expect(off()).toBe(false);
  });

  it('is off while the folder is read-only, saying so, even with PDFs to read (R565)', () => {
    const run = vi.fn(() => Promise.resolve());
    input.rescan = { run, busy: false, empty: false };
    input.writable = false;
    draw();
    expect(off()).toBe(true);
    expect(tip()?.textContent).toBe('Sola lettura');
    expect(description()).toBe('Sola lettura');
    rescan()?.click();
    expect(run).not.toHaveBeenCalled();
    // A check of Da_smistare does not turn it on.
    setRescanEmpty(outlet, false);
    expect(off()).toBe(true);
    expect(description()).toBe('Sola lettura');
  });

  it('moves only when allowed: not off, not with reduced motion', () => {
    const css = reviewCss.replace(/\s+/g, ' ');
    expect(css).toContain(
      ".rescan-button:not([aria-disabled='true'], [aria-busy='true']):hover .arr",
    );
    expect(css).toContain(".rescan-button[aria-busy='true'] .arr");
    // Every animation of the button is inside the media query: none with reduced motion.
    const animated = css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(animated).not.toMatch(/rescan-button[^}]*animation/);
    expect(css).toMatch(/no-preference\) \{ \.shell \.rescan-button[^@]*animation: rescan-drop/);
  });
});

describe('wave 2 of the UI review (R603)', () => {
  it('choice 22: no «Salta»; «›» goes from the last to the first, off only when alone', () => {
    input.index = 1;
    draw();
    expect(button('Salta')).toBeUndefined();
    expect(button('Successivo').disabled).toBe(false);
    button('Successivo').click();
    expect(input.onShow).toHaveBeenCalledWith(0);
    input.docs = [doc()];
    input.index = 0;
    draw();
    expect(button('Successivo').disabled).toBe(true);
    // X4: «⋯», then the confirmation at the right.
    const bar = outlet.querySelector('.review-bar') as HTMLElement;
    expect(bar.firstElementChild?.contains(button('Altre azioni'))).toBe(true);
    expect(bar.children[1]?.className).toBe('spacer');
    expect(bar.lastElementChild).toBe(button('Conferma la bolletta'));
    expect(button('Altre azioni').title).toBe('');
  });

  it('choice 24: «Non è una bolletta» says so with «Annulla» for the operation', async () => {
    input.onDismiss.mockImplementationOnce((_doc: ReviewDoc, wrote: string[]) => {
      wrote.push('op-messo-da-parte');
      return Promise.resolve(true);
    });
    draw();
    button('Non è una bolletta').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith('Documento messo da parte: non è una bolletta.', [
      'op-messo-da-parte',
    ]);
  });

  it('choice 3: a same-period warning goes to the strip; the message points to it', async () => {
    const onWarn = vi.fn((lines: readonly string[]) =>
      lines.length === 0 ? '' : 'C’è 1 avviso in «Da rivedere».',
    );
    input.onWarn = onWarn;
    input.onConfirm.mockResolvedValueOnce({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: true,
      warning: 'Attenzione: c’è già una bolletta dello stesso tipo.',
    });
    draw();
    button('Conferma la bolletta').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Bolletta salvata in Appartamento Uno. C’è 1 avviso in «Da rivedere».',
    );
    expect(onWarn).toHaveBeenCalledWith(['Attenzione: c’è già una bolletta dello stesso tipo.']);
  });

  it('choice 3: the strip lists the warnings and closes with «×»', () => {
    const onClose = vi.fn();
    const strip = warningStrip(
      ['Togli a mano il file vuoto in A/x.pdf.', 'Altro avviso.'],
      onClose,
    );
    expect(strip.classList.contains('banner-attention')).toBe(true);
    expect([...strip.querySelectorAll('.banner-detail')].map((p) => p.textContent)).toEqual([
      'Togli a mano il file vuoto in A/x.pdf.',
      'Altro avviso.',
    ]);
    const close = strip.querySelector<HTMLButtonElement>('button.icon-action');
    expect(close?.getAttribute('aria-label')).toBe('Chiudi gli avvisi');
    close?.click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('R610: the many files of a warning are behind a disclosure', () => {
    const files = ['a (Uno)', 'b (Uno)', 'c (Uno)', 'd (Due)'];
    const strip = warningStrip(['Altro avviso.', { text: '4 file.', files }], vi.fn());
    const details = strip.querySelector('details');
    expect(details?.open).toBe(false);
    expect(details?.previousElementSibling?.textContent).toBe('4 file.');
    expect(details?.querySelector('summary')?.textContent).toBe('Mostra i file');
    expect([...strip.querySelectorAll('li')].map((li) => li.textContent)).toEqual(files);
  });

  it('C-L10: the consumption alarm ends with a link to «Soglie dei consumi»', () => {
    draw();
    const link = outlet.querySelector<HTMLAnchorElement>('.review-warning a');
    expect(link?.textContent).toBe('Soglie dei consumi');
    expect(link?.getAttribute('href')).toBe('#/impostazioni');
    expect(link?.closest('.banner-detail')?.textContent).toContain('Allarme consumi');
  });
});
