import { beforeEach, describe, expect, it } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { billTitle, debitText, renderBills } from '../../src/bills';
import type { BillRow, BillsList } from '../../src/bills-data';
import { samePeriodWarning } from '../../src/bill-add-data';
import { inboxLeft, inboxMessage, inboxWarnings } from '../../src/inbox';
import { importMessage, templatesMessage } from '../../src/import-pdfs-data';
import { missingText, pastImportText } from '../../src/past-import-data';
import { suggestionsFor } from '../../src/folder-files-data';
import { monthRange } from '../../src/view-util';

const c = (n: number) => n as Cents;
const ym = (m: string) => m as YearMonth;
const d = (s: string) => s as ISODate;

const row = (over: Partial<BillRow>): BillRow => ({
  itemType: 'bill',
  id: 'b',
  category: 'elettricita',
  supplier: 'Power One',
  from: ym('2026-10'),
  to: ym('2026-11'),
  amount: c(14280),
  debitDates: [],
  state: 'waiting',
  ...over,
});
const list = (): BillsList => ({
  label: '2026-27',
  from: ym('2026-10'),
  to: ym('2027-09'),
  rows: [
    row({ id: 'b1', number: '2026/97120', dueDate: d('2026-12-10') }),
    row({
      id: 'b2',
      category: 'internet',
      supplier: 'Net One',
      amount: c(2790),
      debited: c(2990),
      debitDates: [d('2026-11-12')],
      state: 'different',
    }),
  ],
  total: { amount: c(17070), count: 2 },
  counted: { amount: c(2790), count: 1 },
  waiting: { amount: c(14280), count: 1 },
});

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('«Bollette» in English', () => {
  it('names the rows, their debits and their months', () => {
    expect(billTitle(row({ number: 'N1' }))).toBe('Power One · No. N1');
    expect(
      billTitle(
        row({
          category: 'tari',
          supplier: undefined,
          instalment: { index: 3, count: 3, esercizio: '2026' },
        }),
      ),
    ).toBe('TARI · notice 3/3 2026');
    expect(
      billTitle(
        row({ category: 'condominio', instalment: { index: 1, count: 3, esercizio: '2026-27' } }),
      ),
    ).toBe('Building fees · instalment 1/3 2026-27');
    expect(debitText(row({ dueDate: d('2026-12-10') }))).toBe('Due on 10/12/2026');
    expect(debitText(row({ debitDates: [d('2026-11-12')], debited: c(2990) }))).toBe(
      'Debited 12/11/2026, € 29,90',
    );
    expect(debitText(row({ debitDates: [d('2026-10-10'), d('2026-11-10')], state: 'paid' }))).toBe(
      'Debited 10/10/2026 and 10/11/2026',
    );
    expect(debitText(row({ state: 'paid', byHand: { date: d('2025-01-05') } }))).toBe(
      'Paid by hand on 05/01/2025',
    );
    expect(monthRange('2026-01', '2026-04')).toBe('January–April 2026');
    expect(monthRange('2025-12', '2026-01')).toBe('December 2025–January 2026');
  });

  it('shows the box, the filters, the heads and the states', () => {
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    expect(texts('.period-chip')).toEqual(['Lease year 2026-27']);
    expect(texts('.rent-box .figure-label')).toEqual([
      'Bills of the lease year',
      '2 items since October',
      'Count in the settlement',
      'Awaiting payment',
      '1 item',
    ]);
    // Choice 20 (R603): what the figures mean is in the «i» of the tab.
    const tip = outlet.querySelector('.condo-bar [role=tooltip]')?.textContent ?? '';
    expect(tip).toContain(
      '«Count in the settlement»: the bills paid, in the bank statement or marked by hand.',
    );
    expect(tip).toContain('«Awaiting payment»: outside the settlement until it is debited.');
    // R605: amount before status.
    expect(texts('th').slice(0, 2)).toEqual(['Bill', 'Amount']);
    expect(texts('th').at(-1)).toBe('Debit');
    expect(texts('th').join(' ')).toContain('Bill Amount Status');
    expect(texts('th').join(' ')).toContain(
      'Paid Awaiting payment · To verify · To check Different amount Outside the settlement · Credit note',
    );
    expect(outlet.textContent).toContain('Electricity');
    expect(outlet.textContent).toContain('October–November 2026');
    expect(outlet.textContent).toContain('Type: all');
    expect(outlet.textContent).toContain('Status: all');
  });

  it('explains the split of a TARI notice (R609)', () => {
    const months = { from: ym('2026-09'), to: ym('2026-12') };
    const part = (n: string, inNotice: number, share: number) => ({
      apartmentId: n,
      apartmentName: `Flat ${n}`,
      ...months,
      inNotice: c(inNotice),
      share: c(share),
    });
    const tari = {
      number: '2026/1/00000',
      issueDate: d('2026-10-05'),
      ...months,
      total: c(16500),
      commission: c(80),
      date: d('2026-11-16'),
      share: c(8947),
      payer: { id: 'A', name: 'Flat A' },
      parts: [part('A', 9003, 8947), part('B', 7600, 7553)],
      debts: [{ apartmentId: 'B', apartmentName: 'Flat B', amount: c(7590), commission: c(37) }],
    };
    const rows = [row({ category: 'tari', state: 'paid', ...months, tari })];
    renderBills(outlet, { kind: 'ready', list: { ...list(), rows }, annual: true });
    outlet.querySelector<HTMLElement>('[aria-controls="tari-quota"]')?.click();
    expect(
      texts('#tari-quota :is(h2, dt, dd, th, p)').map((t) => t.replace(/\u00a0/g, ' ')),
    ).toEqual([
      'How the share is calculated',
      'Notice',
      '2026/1/00000, issued on 05/10/2026',
      'Months assigned',
      'September–December 2026',
      'Debit',
      '€ 165,00 on 16/11/2026, account Flat A',
      'Apartment',
      'On the notice',
      'Share of the debit',
      'Flat B owes € 75,90 to Flat A (of which € 0,37 bank fee).',
    ]);
  });

  it('says there are no bills, and that a lease year is missing', () => {
    renderBills(outlet, { kind: 'ready', list: { ...list(), rows: [] }, annual: true });
    expect(outlet.textContent).toContain(
      'No bill in the period 2026-27. Those of past periods are in the «Past periods» tab.',
    );
    renderBills(outlet, {
      kind: 'ready',
      list: { ...list(), label: 'annualita:2026-27', rows: [] },
      annual: false,
    });
    expect(outlet.textContent).toContain('No bill in the lease year 2026-27.');
    renderBills(outlet, { kind: 'missing' });
    expect(outlet.textContent).toContain('This apartment is not in the group.');
  });
});

describe('messages of the bills in English', () => {
  it('warns of a bill of the same type and period', () => {
    const bill = {
      id: 'b',
      v: 1 as const,
      rev: 1,
      apartmentId: 'a',
      supplier: 'Gas One',
      periodStart: d('2026-01-01'),
      periodEnd: d('2026-02-28'),
      amount: c(1),
      category: 'gas' as const,
      includedInConguaglio: true,
      sharedWithTenants: true,
    };
    expect(samePeriodWarning([bill])).toBe(
      'Note: there is already a bill of the same type and the same period: Gas One (January–February 2026).',
    );
    expect(samePeriodWarning([bill, { ...bill, number: '7' }])).toBe(
      'Note: there are already 2 bills of the same type and the same period: Gas One (January–February 2026); Gas One · No. 7 (January–February 2026).',
    );
  });

  it('says what Robin did by itself in Da_smistare', () => {
    const one = {
      apartmentName: 'Flat One',
      what: 'bill X',
      operationId: 'o',
      samePeriod: true as const,
    };
    const read = {
      status: 'read' as const,
      registered: [one, { ...one, filedTo: 'a/b.pdf', samePeriod: undefined }],
      waiting: 0,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    };
    expect(inboxMessage(read)).toBe(
      'Robin recorded 2 bills by itself; 1 PDF stayed in Da_smistare: you will find them in History.',
    );
    // In the strip of «Da rivedere» (choice 3, R603).
    expect(inboxWarnings(read)).toEqual([
      'Note: there is already a bill of the same type and the same period for bill X (Flat One): check in Bills.',
    ]);
  });

  it('one bill recorded by itself', () => {
    expect(
      inboxMessage({
        status: 'read',
        registered: [
          { apartmentName: 'Flat One', what: 'TARI notice', operationId: 'o', filedTo: 'a/b.pdf' },
        ],
        waiting: 0,
        trashed: 0,
        filed: 0,
        emptyFiles: [],
        skipped: [],
      }),
    ).toBe('Robin recorded one bill by itself and moved its PDF: you will find it in History.');
  });

  it('says what waits for the Trash (R610)', () => {
    const left = (n: number) =>
      inboxLeft({
        status: 'read',
        registered: [],
        waiting: 0,
        trashed: 0,
        filed: 0,
        emptyFiles: [],
        skipped: Array.from({ length: n }, () => ({
          file: 'a.pdf',
          apartmentName: 'Flat One',
          why: 'later' as const,
        })),
      });
    expect(left(1)).toEqual([
      '1 PDF already recorded: Robin moves it to the Trash at the next reading, after 10 minutes. a.pdf (Flat One).',
    ]);
    expect(left(28)).toMatchObject([
      {
        text: '28 PDFs already recorded: Robin moves them to the Trash at the next reading, after 10 minutes.',
      },
    ]);
  });

  it('says a name Robin cannot read, a reader that does not start, a PDF already filed (audit)', () => {
    const base = { status: 'read' as const, waiting: 0, trashed: 0, filed: 0, emptyFiles: [] };
    const file = { file: 'a:b.pdf', apartmentName: 'Flat One' };
    expect(
      inboxLeft({
        ...base,
        registered: [],
        skipped: [
          { ...file, why: 'bad-name' },
          { ...file, why: 'no-reader' },
          { ...file, why: 'no-reader' },
        ],
      }),
    ).toEqual([
      'Robin cannot start the PDF reader: the bills in Da_smistare stay there. Close and reopen Robin; if it happens again, install it again.',
      '1 file in Da_smistare has a name Robin cannot read: rename it without the characters : ? * " < > | and without a dot or a space at the end. a:b.pdf (Flat One).',
    ]);
    // NATIVE-2: a PDF another program holds open (Windows).
    const held = { file: 'a.pdf', apartmentName: 'Flat One', why: 'busy' as const };
    expect(inboxLeft({ ...base, registered: [], skipped: [held] })).toEqual([
      '1 PDF already recorded stays in Da_smistare: it is open in another program. Close it and press «Check Da_smistare». a.pdf (Flat One).',
    ]);
    expect(inboxLeft({ ...base, registered: [], skipped: [held, held] })).toEqual([
      '2 PDFs already recorded stay in Da_smistare: they are open in another program. Close them and press «Check Da_smistare». a.pdf (Flat One) and a.pdf (Flat One).',
    ]);
    const entry = { apartmentName: 'Flat One', what: 'bill X', operationId: 'o', filedTo: 'a' };
    expect(
      inboxMessage({ ...base, skipped: [], registered: [{ ...entry, alreadyFiled: true }] }),
    ).toBe(
      'Robin recorded one bill by itself; its PDF was already in Bollette: you will find it in History.',
    );
    expect(
      inboxWarnings({ ...base, skipped: [], registered: [{ ...entry, closed: ['2025-26'] }] }),
    ).toEqual([
      'The settlement 2025-26 is closed: the bill counts in the supplementary settlement. bill X (Flat One).',
    ]);
  });

  it('counts the files imported', () => {
    expect(importMessage({ copied: 2, duplicate: 1, archived: 2, failed: 1 })).toBe(
      'Robin copied 2 PDFs into Da_smistare. One PDF was already there or Robin already knows it: it was not copied. 2 files end in _archivio: left out. One file could not be copied (it is not a PDF, cannot be read or is too big). The files you chose stay where they are.',
    );
    expect(templatesMessage({ copied: 1, duplicate: 0, archived: 0, failed: 0 })).toBe(
      'Robin copied one template into Modelli. The files you chose stay where they are.',
    );
  });

  it('says what a past lease year lacks and what was imported', () => {
    expect(
      missingText({
        bills: 3,
        amount: c(0),
        finalAmount: c(0),
        missing: { type: 3, issueDate: 1 },
      }),
    ).toBe(
      'Not in the file: the type in all bills, the issue date in 1 bill and no Conguagli sheet.',
    );
    expect(
      pastImportText({
        status: 'imported',
        operationId: 'o',
        recordId: 'r',
        bills: 4,
        settlements: 1,
        skipped: 2,
      }).text,
    ).toBe(
      'Lease year imported: 4 bills, 1 settlement row. 2 rows were already imported and were left out.',
    );
  });

  it('offers a name for a file of the tenant’s folder', () => {
    const [first] = suggestionsFor(
      { name: 'scan 05-11-2026.pdf' },
      [
        {
          kind: 'impegno-canone',
          file: '20261105_Tenant one__impegno_canone.docx',
          on: d('2026-11-05'),
          needsSignature: true,
        },
      ],
      new Map(),
    );
    expect(first?.label).toMatch(/^It is «.+» \(to sign\)$/);
  });
});
