import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExtractionResultSchema } from '@bollette/core';
import type {
  ConsumptionAlarm,
  ExtractionResult,
  ProposalCheck,
  RegistrationReason,
  YearMonth,
} from '@bollette/core';
import type { PdfRenderer } from '../../src/pdf-view';
import { renderReview, reviewTabs } from '../../src/review';
import { TEXT } from '../../src/review.text';
import type { ReviewInput } from '../../src/review';
import type { ConfirmResult, ReviewDoc, TrustedResult } from '../../src/review-data';
import { bannerLines, correctionsFrom, reviewFields } from '../../src/review-model';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const source = { page: 1, box: [10, 20, 110, 40] as [number, number, number, number], text: 't' };

function reading(over: Record<string, unknown> = {}): ExtractionResult {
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
      supplier: { value: 'Gasnova', confidence: 'high', source },
      number: { value: null, confidence: 'missing', source: null },
      periodStart: { value: '2026-10-01', confidence: 'high', source },
      periodEnd: { value: '2026-10-31', confidence: 'high', source },
      amount: { value: 4620, confidence: 'high', source },
    },
    parts: [],
    identifiers: [],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...over,
  });
}
const check = (about: ProposalCheck['about'], code = 'x'): ProposalCheck => ({
  code,
  severity: 'warn',
  message: 'Frase italiana del core.',
  ...(about === undefined ? {} : { about }),
});
const said = (c: ProposalCheck): RegistrationReason => ({ kind: 'check', check: c, message: '' });
const doc = (over: Partial<ReviewDoc> = {}): ReviewDoc => ({
  pendingId: 'doc-1',
  apartmentId: 'a1',
  apartmentName: 'Flat One',
  path: 'FlatOne/Da_smistare/gas.pdf',
  fileName: 'gas.pdf',
  bytes: new Uint8Array([1]),
  reading: reading(),
  reasons: [{ kind: 'profile', why: 'first-bill', message: 'Prima bolletta.' }],
  checks: [],
  ...over,
});

let outlet: HTMLElement;
let input: ReviewInput & { onConfirm: ReturnType<typeof vi.fn>; toast: ReturnType<typeof vi.fn> };
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  input = {
    docs: [doc(), doc({ pendingId: 'doc-2' })],
    index: 0,
    apartments: [{ id: 'a1', name: 'Flat One' }],
    pdf: { render: vi.fn(() => Promise.resolve({ pages: 2 })) } as unknown as PdfRenderer,
    onShow: vi.fn(),
    onConfirm: vi.fn(() =>
      Promise.resolve<ConfirmResult>({ status: 'saved', apartmentName: 'Flat One', moved: false }),
    ),
    onDismiss: vi.fn(() => Promise.resolve(true)),
    onDone: vi.fn(),
    toast: vi.fn<(text: string) => void>(),
  };
});
const button = (name: string) =>
  [...outlet.querySelectorAll('button')].find(
    (b) => b.textContent === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement;

describe('«Da rivedere · Documenti» in English', () => {
  it('the page, the fields and the bar', () => {
    renderReview(outlet, input);
    expect(outlet.querySelector('h1')?.textContent).toBe('To review');
    // R606 (F): the count is on its tab.
    expect(outlet.querySelector('.review-count')).toBeNull();
    const tabs = [...reviewTabs('documenti', { documenti: 2, movimenti: 1 }).querySelectorAll('a')];
    expect(tabs.map((a) => a.getAttribute('aria-label'))).toEqual([
      'Documents, 2 to review',
      'Transactions, 1 to review',
    ]);
    expect(tabs.map((a) => a.querySelector<HTMLElement>('.review-count')?.title)).toEqual([
      '2 items are waiting for your confirmation: until you confirm them, they do not go into the data.',
      'One transaction is waiting for your confirmation: until you confirm it, it does not go into the data.',
    ]);
    expect(outlet.querySelector('.review-position')?.textContent).toBe('1/2');
    expect(outlet.querySelector('.review-nav .muted')?.textContent).toBe('Gas bill · Flat One');
    expect(outlet.textContent).toContain('gas.pdf · 2 pages');
    const labels = [...outlet.querySelectorAll('label.field-label')].map((l) => l.textContent);
    expect(labels).toEqual([
      'Invoice number',
      'Issue date',
      'Due date',
      'Type *',
      'Supplier *',
      'Start of the period *',
      'End of the period *',
      'Amount *',
      'Apartment *',
    ]);
    expect(outlet.textContent).toContain('If it is missing, Robin uses an internal identifier.');
    expect(outlet.textContent).toContain('* Required field');
    expect([...outlet.querySelectorAll('.overline')].map((p) => p.textContent)).toEqual([
      'To check',
      'Read with certainty',
    ]);
    expect(button('Confirm the bill').textContent).toBe('Confirm');
    expect(button('Skip')).toBeUndefined();
    expect(button('More actions')).toBeDefined();
    expect(outlet.querySelector('.sign-ok')?.getAttribute('aria-label')).toBe(
      'read with certainty',
    );
    const select = outlet.querySelector<HTMLSelectElement>('#campo-category');
    expect([...(select?.options ?? [])].map((o) => o.textContent)).toEqual([
      '',
      'Electricity',
      'Gas',
      'Water',
      'Internet',
      'Other',
    ]);
  });

  it('the message that points to the strip of warnings (R603 round 1)', () => {
    expect(TEXT.warningsPointer(1)).toBe('There is 1 warning in «To review».');
    expect(TEXT.warningsPointer(2)).toBe('There are 2 warnings in «To review».');
  });

  it('nothing to review, and the head of «Movimenti»', () => {
    renderReview(outlet, { ...input, docs: [] });
    expect(outlet.querySelector('h2')?.textContent).toBe('Nothing to review');
  });

  it('says why a document waits from the data of the core, never its Italian', () => {
    const consumption = {
      thresholds: true,
      yearBefore: { differences: [{ metric: 'amount', differenceBp: 3800, level: 'giallo' }] },
    } as unknown as ConsumptionAlarm;
    const alarm = check(undefined, 'consumption-alarm');
    const lines = bannerLines(
      [
        { kind: 'profile', why: 'always-confirm', message: '' },
        { kind: 'reading-status', status: 'da-confermare', message: '' },
        { kind: 'field', field: 'number', state: 'not-read', message: '' },
        { kind: 'field', field: 'issueDate', state: 'not-read', message: '' },
        { kind: 'field', field: 'amount', state: 'doubtful', message: '' },
        said(check({ what: 'duplicate-number', supplier: 'Gasnova', number: '42' })),
        said(
          check({ what: 'months-without-tenants', months: ['2026-10', '2026-11'] as YearMonth[] }),
        ),
        said(check({ what: 'extraction', code: 'items-sum' })),
        said(
          check({ what: 'tari-months', from: '2026-05' as YearMonth, to: '2026-08' as YearMonth }),
        ),
        { kind: 'apartment-codes-unknown', message: '' },
      ],
      [alarm],
      consumption,
    );
    expect([...lines.shown, ...lines.more]).toEqual([
      '2 fields not read: number and issue date',
      'This supplier is set to «always to confirm».',
      'The reading is «to confirm», not «recognised».',
      'The field «amount» is uncertain.',
      'There is already a bill from Gasnova with number 42.',
      'Months of the period without tenants: October 2026 and November 2026.',
      'The sum of the items is not the total amount.',
      'Period of the notice not read: the months May 2026 – August 2026 come from the due date.',
      'No code of the apartment is known: check the reading.',
      'Consumption alarm: amount +38,00 % compared with the same period of the year before (yellow).',
    ]);
    // The status said in words drops the status by its name, as in Italian.
    expect(
      bannerLines([
        { kind: 'reading-status', status: 'da-confermare', message: '' },
        said(check({ what: 'to-confirm' })),
      ]).shown,
    ).toEqual(['Reading to confirm: a new or changed supplier, or uncertain fields.']);
    expect(
      bannerLines([
        {
          kind: 'nothing',
          failed: [check({ what: 'not-read', status: 'senza-testo' })],
          message: '',
        },
      ]).shown,
    ).toEqual([
      'No document to record. The PDF has no readable text (a scan): fill it in by hand.',
    ]);
  });

  it('the errors of the fields', () => {
    const fields = reviewFields(reading());
    expect(correctionsFrom(fields, { amount: 'tanto', periodEnd: '' }).errors).toEqual([
      { name: 'periodEnd', message: 'Write the end of the period.' },
      { name: 'amount', message: 'Write an amount like 46,20.' },
    ]);
    expect(correctionsFrom(fields, { periodEnd: '01/09/2026' }).errors).toEqual([
      { name: 'periodEnd', message: 'The period ends before it starts.' },
    ]);
  });

  it('the outcomes of a confirmation and of «Record all N»', async () => {
    renderReview(outlet, input);
    button('Confirm the bill').click();
    await flush();
    expect(input.toast.mock.calls[0]?.[0]).toBe(
      'Bill saved in Flat One; the PDF stayed in Da_smistare.',
    );
    input.onConfirm.mockResolvedValueOnce({
      status: 'rejected',
      reason: 'Il file non è quello letto: va letto di nuovo.',
      code: 'file-changed',
      checks: [],
    });
    renderReview(outlet, input);
    button('Confirm the bill').click();
    await flush();
    expect(outlet.querySelector('.review-fields [role="alert"]')?.textContent).toBe(
      'The file is not the one that was read: it needs reading again.',
    );
    const result: TrustedResult = {
      registered: 2,
      stayed: 1,
      notMoved: 1,
      samePeriod: 1,
      undo: ['op-1', 'op-2'],
    };
    const docs = [doc({ trusted: true }), doc({ pendingId: 'doc-2', trusted: true })];
    renderReview(outlet, { ...input, docs, onRegisterTrusted: () => Promise.resolve(result) });
    expect(outlet.querySelector('.review-trusted p')?.textContent).toBe(
      '2 bills are from trusted suppliers and were read without doubts',
    );
    button('Record all 2').click();
    await flush();
    expect(input.toast.mock.calls.at(-1)?.[0]).toBe(
      '2 bills recorded; one is still to review. The PDF of one stayed in Da_smistare. Note: for one there is already a bill of the same type and the same period: check in Bills.',
    );
    // NATIVE-2: the PDF that stayed is open in another program.
    renderReview(outlet, {
      ...input,
      docs,
      onRegisterTrusted: () => Promise.resolve({ ...result, samePeriod: 0, busy: 1 }),
    });
    button('Record all 2').click();
    await flush();
    expect(input.toast.mock.calls.at(-1)?.[0]).toBe(
      '2 bills recorded; one is still to review. The PDF of one stayed in Da_smistare. The PDF is open in another program: close it and press «Check Da_smistare».',
    );
    renderReview(outlet, {
      ...input,
      docs,
      onRegisterTrusted: () =>
        Promise.resolve({ ...result, stayed: 0, notMoved: 2, samePeriod: 0, busy: 1 }),
    });
    button('Record all 2').click();
    await flush();
    expect(input.toast.mock.calls.at(-1)?.[0]).toBe(
      '2 bills recorded. The PDFs of 2 stayed in Da_smistare. One is open in another program: close it and press «Check Da_smistare».',
    );
  });
});

it('says what to do when the PDF of a document is gone (audit)', () => {
  expect(TEXT.notFound).toBe(
    'The PDF of this document is no longer in Da_smistare: it may have been removed or replaced. If the bill came again, it is another document to review: remove this one with «Not a bill».',
  );
});
