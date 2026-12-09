import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY, demoSettlement } from '../src/demo-data';
import { loadHistory, renderHistory } from '../src/history';
import type { HistoryData } from '../src/history';
import { loadSettlementData } from '../src/settlement-data';
import type { PeriodChoice, SettlementData } from '../src/settlement-data';
import { openTrialFolder } from '../src/trial-folder';

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const rowsOf = (data: HistoryData) => {
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.rows;
};
const texts = (selector: string, root: ParentNode = outlet) =>
  [...root.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');
const period = (label: string, from: string, to: string) =>
  ({ label, from, to, settlement: 'annuale' }) as PeriodChoice;
const PERIODS = [
  period('2025-26', '2025-10', '2026-09'),
  period('2026-27', '2026-10', '2027-09'),
  period('2027-28', '2027-10', '2028-09'),
];

describe('Storico, a bill outside every annualità (plan 88)', () => {
  const bill = {
    id: 'b1',
    category: 'elettricita' as const,
    supplier: 'Fornitore Luce',
    from: '2023-01' as YearMonth,
    to: '2023-02' as YearMonth,
    amount: 4200 as Cents,
    dueDate: '2023-03-10' as ISODate,
  };
  const document = { path: 'Casa/Bollette/b1.pdf', fileHash: 'h1' };

  it('opens on its details, with «Documento» as a secondary button inside', () => {
    const openDocument = vi.fn();
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a1',
      rows: [],
      outOfPeriods: [{ ...bill, document }],
      openDocument,
      link: vi.fn(),
    });
    const row = outlet.querySelector<HTMLButtonElement>('.out-of-period-row');
    const detail = outlet.querySelector<HTMLElement>('.out-of-period-detail');
    expect(row?.getAttribute('aria-expanded')).toBe('false');
    expect(detail?.hidden).toBe(true);
    expect(row?.getAttribute('aria-controls')).toBe(detail?.id);
    // Nothing on the row itself.
    expect(row?.querySelector('button')).toBeNull();
    row?.click();
    expect(row?.getAttribute('aria-expanded')).toBe('true');
    expect(detail?.hidden).toBe(false);
    expect(texts('.out-of-period-detail .settlement-facts span')).toEqual([
      'Luce',
      'Scadenza 10/03/2023',
    ]);
    expect(texts('.out-of-period-detail button')).toEqual(['Documento']);
    expect(
      outlet.querySelector('.out-of-period-detail button')?.classList.contains('btn-outline'),
    ).toBe(true);
    outlet.querySelector<HTMLButtonElement>('.out-of-period-detail button')?.click();
    expect(openDocument).toHaveBeenCalledWith(document);
    row?.click();
    expect(detail?.hidden).toBe(true);
  });

  it('offers «Collega il PDF» on a bill without one, only with the action', () => {
    const link = vi.fn();
    const linkable = { ...bill, linkable: true as const };
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a1',
      rows: [],
      outOfPeriods: [linkable],
      link,
    });
    expect(texts('.out-of-period-detail button')).toEqual(['Collega il PDF']);
    outlet.querySelector<HTMLButtonElement>('.out-of-period-detail button')?.click();
    expect(link).toHaveBeenCalledWith(linkable);
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a1', rows: [], outOfPeriods: [linkable] });
    expect(outlet.querySelectorAll('.out-of-period-detail button')).toHaveLength(0);
  });
});

describe('loadHistory', () => {
  it('reads the periods started, newest first, with the figures of «Conguaglio»', async () => {
    const rows = rowsOf(
      await loadHistory((label) => Promise.resolve(demoSettlement('demo-1', label)), DEMO_TODAY),
    );
    expect(rows.map((r) => r.period.label)).toEqual(['2026-27', '2025-26']);
    const data = demoSettlement('demo-1', '2025-26');
    expect(rows[1]?.view).toEqual(data.status === 'loaded' ? data.view : undefined);
  });

  it('keeps a period the core cannot compute, and leaves out the ones to come', async () => {
    const refused = (label: string): SettlementData => ({
      status: 'period-refused',
      reason: 'not-computable',
      label,
      periods: PERIODS,
    });
    const read = vi.fn((label?: string) => Promise.resolve(refused(label ?? '2026-27')));
    const rows = rowsOf(await loadHistory(read, '2026-11-24'));
    expect(rows.map((r) => [r.period.label, r.view])).toEqual([
      ['2026-27', undefined],
      ['2025-26', undefined],
    ]);
  });

  it('gives back what stops the whole page', async () => {
    for (const status of ['no-period', 'unreadable', 'inconsistent', 'unreachable'] as const) {
      expect(await loadHistory(() => Promise.resolve({ status }), '2026-11-24')).toEqual({
        status,
      });
    }
    // The folder goes away between one period and the next.
    let n = 0;
    expect(
      await loadHistory(
        () =>
          Promise.resolve(
            (n += 1) === 1
              ? { status: 'period-refused', reason: 'ambiguous', label: 'x', periods: PERIODS }
              : { status: 'unreachable' },
          ),
        '2026-11-24',
      ),
    ).toEqual({ status: 'unreachable' });
  });

  it('reads the trial folder with the real core', async () => {
    const { store } = await openTrialFolder();
    const today = DEMO_TODAY as ISODate;
    const rows = rowsOf(
      await loadHistory(
        (label) =>
          loadSettlementData(store, {
            apartmentId: 'demo-1',
            ...(label === undefined ? {} : { periodLabel: label }),
            today,
          }),
        today,
      ),
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]?.view).toBeDefined();
  });
});

describe('renderHistory', () => {
  const rows = async () =>
    rowsOf(
      await loadHistory((label) => Promise.resolve(demoSettlement('demo-1', label)), DEMO_TODAY),
    );

  it('draws a row for each period, the whole of it linked to its settlement', async () => {
    renderHistory(outlet, { kind: 'ready', apartmentId: 'demo-1', rows: await rows() });
    const links = [...outlet.querySelectorAll('tbody .row-link')];
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Annualità 2026-27', '#/appartamenti/demo-1/conguaglio/2026-27'],
      ['Annualità 2025-26', '#/appartamenti/demo-1/conguaglio/2025-26'],
    ]);
    const [, last] = [...outlet.querySelectorAll('tbody tr')];
    expect(last?.querySelector('[role=img]')?.getAttribute('aria-label')).toBe(
      'Inviato, saldi da ricevere o da rendere',
    );
    expect(texts('.list-detail', last)[0]).toBe('da ottobre 2025 a settembre 2026');
    expect(texts('.list-detail', last)[1]).toMatch(
      /^inviato il \d\d\/\d\d\/\d{4}, saldati \d di 6$/,
    );
    expect(texts('thead th')).toHaveLength(7);
    expect(outlet.textContent).toContain('non ci sono ancora');
  });

  it('tells a period to close, one reopened, one in course and a supplementary left', async () => {
    const [, year] = await rows();
    const view = year?.view;
    if (year === undefined || view === undefined) throw new Error('no view');
    const strip = (r: (typeof view.rows)[number]) => {
      const copy = { ...r };
      delete copy.settle;
      return copy;
    };
    const word = (over: boolean, step: typeof view.step, settle = false): string | undefined => {
      const list = view.rows.map((r) =>
        settle ? { ...r, settle: { main: 0 as never, supplementary: 100 as never } } : strip(r),
      );
      renderHistory(outlet, {
        kind: 'ready',
        apartmentId: 'a',
        rows: [{ ...year, over, view: { ...view, step, rows: list } }],
      });
      return outlet.querySelector('tbody [role=img]')?.getAttribute('aria-label') ?? undefined;
    };
    expect(word(false, { state: 'provisional' })).toBe('In corso, calcolo provvisorio');
    expect(word(true, { state: 'provisional' })).toBe('Finito, da chiudere');
    expect(word(true, { state: 'provisional', reopenedOn: '2026-11-02' })).toBe(
      'Riaperto, da chiudere di nuovo',
    );
    const tax = (over: boolean): string | undefined => {
      const withTax = { ...view, cedolare: 12345 as never };
      renderHistory(outlet, {
        kind: 'ready',
        apartmentId: 'a',
        rows: [{ ...year, over, view: withTax }],
      });
      return texts('tbody td.num').at(-1);
    };
    expect([tax(true), tax(false)]).toEqual(['€ 123,45', '—']);
    const settled = { state: 'settled', closedOn: '2026-10-10', settled: 6 } as const;
    expect(word(true, settled)).toBe('Saldato da tutti');
    expect(word(true, settled, true)).toBe('Saldato, resta un conguaglio supplementare');
  });

  it('says what cannot be computed with «—» and no figure', () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [{ period: PERIODS[0] as PeriodChoice, over: true }],
    });
    expect(texts('tbody td.num')).toEqual(['—', '—', '—', '—', '—']);
    expect(outlet.querySelector('tbody [role=img]')?.getAttribute('aria-label')).toBe(
      'Non si può calcolare ora',
    );
  });

  it('says when there is nothing, when it loads and when it fails', () => {
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [] });
    expect(outlet.textContent).toContain('Non c’è ancora un periodo');
    renderHistory(outlet, { kind: 'missing' });
    expect(outlet.textContent).toContain('non è nel gruppo');
    renderHistory(outlet, { kind: 'not-computable' });
    expect(outlet.textContent).toContain('non si possono calcolare');
    renderHistory(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    const onRetry = vi.fn();
    renderHistory(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.hasAttribute('aria-busy')).toBe(false);
    outlet.querySelector<HTMLButtonElement>('button')?.click();
    expect(onRetry).toHaveBeenCalled();
  });

  it('lists the bills outside every annualità, with a warning (plan 87, addendum)', () => {
    const outside = [
      {
        id: 'b1',
        category: 'elettricita' as const,
        supplier: 'Fornitore Luce',
        number: '42',
        from: '2023-01' as YearMonth,
        to: '2023-02' as YearMonth,
        amount: 4200 as Cents,
      },
    ];
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a1', rows: [], outOfPeriods: outside });
    expect(texts('h2')).toEqual(['Bollette fuori da ogni annualità registrata']);
    expect(texts('.out-of-periods .page-note')).toEqual([
      'Attenzione: queste bollette non cadono in nessun periodo di conguaglio, quindi non entrano in nessun conguaglio. Controlla le date o i contratti.',
    ]);
    expect(texts('.out-of-periods .out-of-period-row')).toEqual([
      'Fornitore Luce · N. 42 · gennaio–febbraio 2023 · € 42,00',
    ]);
    expect(texts('p.muted')).toEqual(['Non c’è ancora un periodo di conguaglio cominciato.']);
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a1', rows: [], outOfPeriods: [] });
    expect(outlet.querySelector('.out-of-periods')).toBeNull();
  });
});
