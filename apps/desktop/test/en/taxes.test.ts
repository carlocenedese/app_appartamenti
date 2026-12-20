import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISODate } from '@bollette/core';
import {
  assignedText,
  discrepancyText,
  lineDetail,
  renderTaxes,
  stateReasons,
} from '../../src/taxes';
import type { TaxActions, TaxesState } from '../../src/taxes';
import { exportTaxes, owing } from '../../src/taxes-data';
import type { TaxDebit, TaxLine, TaxpayerView } from '../../src/taxes-data';
import { recentOperations } from '../../src/notifications';
import { openTrialFolder } from '../../src/trial-folder';
import { DEMO_TODAY } from '../../src/demo-data';
import { infoText } from '../helpers/info';

const line = (over: Record<string, unknown>): TaxLine =>
  ({
    voce: 'tari',
    state: 'in-linea',
    reasons: [],
    proposals: [],
    estimates: {},
    ...over,
  }) as unknown as TaxLine;
const VIEW: TaxpayerView = {
  taxpayer: 'Elena',
  apartments: [
    { id: 'demo-2', name: 'Corte degli Olmi 2' },
    { id: 'demo-1', name: 'Via dei Tigli 4' },
  ],
  noEstimates: true,
  canCopy: true,
  copyFrom: true,
  debits: [],
  rows: [
    line({
      voce: 'cedolare',
      state: 'da-verificare',
      reasons: ['missing-estimate'],
      paid: 0,
      proposals: [{ apartmentId: 'demo-1', apartment: 'Via dei Tigli 4', amount: 216000 }],
    }),
    line({
      voce: 'imu',
      state: 'discrepanza',
      estimate: 60000,
      paid: 29800,
      expected: 23900,
      difference: -6300,
      annualDifference: -300,
      causes: ['estimate', 'annual-total'],
      source: 'copied',
    }),
  ],
};
const done = { ok: true, text: 'Done.' };
const actions = (): TaxActions => ({
  estimate: vi.fn(() => Promise.resolve(done)),
  copy: vi.fn(() => Promise.resolve(done)),
  confirm: vi.fn(() => Promise.resolve(done)),
  assign: vi.fn(() => Promise.resolve(done)),
  unassign: vi.fn(() => Promise.resolve(done)),
  exportFile: vi.fn(() => Promise.resolve(done)),
  toast: vi.fn(),
  reload: vi.fn(),
});
const ready = (): TaxesState =>
  ({
    actions: actions(),
    kind: 'ready',
    year: '2026',
    thisYear: '2026',
    years: ['2026', '2025'],
    tables: [VIEW],
    onYear: vi.fn(),
  }) as TaxesState;

let outlet: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  outlet = document.createElement('main');
  document.body.append(outlet);
});
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('«Tasse e stime» in English', () => {
  it('the page, the table and its states', () => {
    renderTaxes(outlet, ready());
    expect(outlet.querySelector('h1')?.textContent).toBe('Taxes and estimates');
    expect(
      [...outlet.querySelectorAll('.taxes-table thead th')]
        .slice(0, 5)
        .map((th) => th.firstChild?.textContent),
    ).toEqual(['Item', 'Start-of-year estimate', 'Paid so far', 'Still expected', 'Difference']);
    expect(texts('.taxes-table tbody .list-title-plain')).toEqual(['Cedolare secca', 'IMU']);
    expect(outlet.textContent).toContain('to enter');
    expect(outlet.textContent).toContain('copied from 2025');
    expect(texts('.taxes-who-label')).toEqual(['Taxpayer']);
    expect(texts('.btn-primary')).toContain('Export for the accountant');
    expect(infoText(outlet, 'About Difference')).toContain(
      'Difference = paid + still expected − estimate.',
    );
    expect(texts('.taxes-notice p')[0]).toBe(
      'There is no start-of-year estimate for 2026 yet for Corte degli Olmi 2 and Via dei Tigli 4: without estimates Robin cannot compare.',
    );
    expect(texts('.taxes-notice button')).toContain('Copy the estimates of 2025');
    expect(texts('.taxes-notice button')).toContain('Looks right');
  });

  it('the sentences of a row', () => {
    const [cedolare, imu] = VIEW.rows as [TaxLine, TaxLine];
    expect(stateReasons(cedolare)).toEqual([
      'the start-of-year estimate of at least one apartment is missing',
    ]);
    expect(lineDetail(cedolare)).toEqual([
      'estimate proposed by the contracts, to confirm: Via dei Tigli 4 € 2.160,00',
    ]);
    expect(discrepancyText(imu)).toBe(
      'IMU: estimate € 600,00, paid € 298,00, still expected € 239,00: € 63,00 less than the estimate; the F24s of the year are € 3,00 less than the expected annual total. Is this right, or does something need changing?',
    );
    const debit = {
      parts: [{ voce: 'cedolare', year: '2026', amount: 10000 }],
      imu: true,
      other: 'bollo',
      stale: true,
    } as unknown as TaxDebit;
    expect(assignedText(debit)).toBe(
      'IMU instalment, Cedolare secca 2026 € 100,00, other: bollo (no longer valid)',
    );
    expect(assignedText({ parts: [], imu: false, stale: false } as unknown as TaxDebit)).toBe(
      'to assign',
    );
  });

  it('who owes whom', () => {
    const names = new Map([
      ['a', 'Anna'],
      ['b', 'Bruno'],
    ]);
    expect(owing(names, 'a', 'b', 0 as never)).toBe('Anna and Bruno are even');
    expect(owing(names, 'a', 'b', 500 as never)).toBe('Bruno owes € 5,00 to Anna');
  });

  it('the export: English on screen, Italian in the journal and in the path', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    const first = await exportTaxes(io, { year: '2026', today: DEMO_TODAY as ISODate });
    expect(first.text).toMatch(
      /^File for the accountant saved in Riservato_proprietari\/.+2026.*\.xlsx\.$/,
    );
    const [op] = await recentOperations(io.store);
    expect(op?.summary).toBe('Esportato il file per il commercialista del 2026.');
    expect((await exportTaxes(io, { year: '2026', today: DEMO_TODAY as ISODate })).text).toBe(
      'The file of 2026 already exists: move or rename it to make a new one.',
    );
  });
});
