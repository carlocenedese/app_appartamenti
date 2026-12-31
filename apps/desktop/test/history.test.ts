import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY, demoSettlement } from '../src/demo-data';
import { loadBillsData } from '../src/bills-data';
import type { BillRow, BillsData } from '../src/bills-data';
import { loadHistory, renderHistory } from '../src/history';
import type { HistoryData, HistoryRow, HistoryState } from '../src/history';
import type { PastRow } from '../src/past-import-data';
import { loadSettlementData } from '../src/settlement-data';
import type { PeriodChoice, SettlementData } from '../src/settlement-data';
import { openTrialFolder } from '../src/trial-folder';
import { infoText } from './helpers/info';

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

  it('opens on its details, with the icon of its PDF inside (SCREENS-5)', () => {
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
    // Choice 29: the whole row opens it, with its chevron.
    expect(row?.querySelector('.icon-chevron-down')?.getAttribute('aria-hidden')).toBe('true');
    row?.click();
    expect(row?.getAttribute('aria-expanded')).toBe('true');
    expect(detail?.hidden).toBe(false);
    expect(texts('.out-of-period-detail .settlement-facts span')).toEqual([
      'Luce',
      'Scadenza 10/03/2023',
    ]);
    // The icon of «Bollette» with the house tooltip (owner rule of 21 Dec 2026), not a word.
    const open = outlet.querySelector<HTMLButtonElement>('.out-of-period-detail button');
    expect([
      open?.className,
      open?.getAttribute('aria-label'),
      open?.textContent,
      open?.hasAttribute('title'),
    ]).toEqual(['icon-action', 'Documento: Fornitore Luce', '', false]);
    expect(open?.querySelector('.icon-file-pdf')?.getAttribute('aria-hidden')).toBe('true');
    expect(texts('.out-of-period-detail [role=tooltip]')).toEqual(['Apri il PDF']);
    open?.click();
    expect(openDocument).toHaveBeenCalledWith(document);
    row?.click();
    expect(detail?.hidden).toBe(true);
  });

  it('names a bill without a supplier by its kind (R595)', () => {
    const { supplier, ...noSupplier } = bill;
    void supplier;
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a1',
      rows: [],
      outOfPeriods: [noSupplier],
    });
    expect(outlet.querySelector('.out-of-period-row')?.textContent).toBe(
      'Luce · gennaio–febbraio 2023 · € 42,00',
    );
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
    const pick = outlet.querySelector<HTMLButtonElement>('.out-of-period-detail button');
    expect([pick?.className, pick?.getAttribute('aria-label'), pick?.textContent]).toEqual([
      'icon-action',
      'Collega il PDF: Fornitore Luce',
      '',
    ]);
    expect(pick?.querySelector('.icon-file-plus')).not.toBeNull();
    expect(texts('.out-of-period-detail [role=tooltip]')).toEqual(['Collega il PDF']);
    pick?.click();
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
    expect(texts('.list-detail', last)[1]).toMatch(/^inviato il \d\d\/\d\d\/\d{4}, saldati \d\/6$/);
    expect(texts('.history-table thead th')).toHaveLength(8);
    expect(outlet.textContent).not.toContain('Affitti incassati');
    // How the figures are made is in the «i» of the tab, first on the page (R542).
    expect(outlet.firstElementChild?.querySelector('.info-button')).not.toBeNull();
    expect(infoText(outlet.firstElementChild ?? outlet, 'Informazioni su Storico')).toBe(
      'Gli importi sono quelli della scheda Conguaglio. La cedolare è ripartita: gli affitti incassati del periodo, senza forfait, per l’aliquota del contratto; solo a periodo finito.',
    );
    expect(outlet.querySelector('.page-note')).toBeNull();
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

  it('#69: «Incassato» comes after «Inquilini», «—» without the field', async () => {
    const [, year] = await rows();
    const view = year?.view;
    if (year === undefined || view === undefined) throw new Error('no view');
    const incassato = (v: typeof view): string[] => {
      renderHistory(outlet, {
        kind: 'ready',
        apartmentId: 'a',
        rows: [{ ...year, view: v }],
      });
      return [texts('.history-table thead th')[3] ?? '', texts('tbody td.num')[1] ?? ''];
    };
    expect(incassato({ ...view, rentsCollected: 50000 as Cents })).toEqual([
      'Incassato',
      '€ 500,00',
    ]);
    const without = { ...view };
    delete without.rentsCollected;
    expect(incassato(without)).toEqual(['Incassato', '—']);
  });

  it('says what cannot be computed with «—» and no figure', () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [{ period: PERIODS[0] as PeriodChoice, over: true }],
    });
    expect(texts('tbody td.num')).toEqual(['—', '—', '—', '—', '—', '—']);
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
    // The warning first, right under the bar, in every state (audit M7); the «i» of the tab too (L3).
    expect(outlet.querySelector('.out-of-periods')?.nextElementSibling?.textContent).toBe(
      'Non c’è ancora un periodo di conguaglio cominciato.',
    );
    expect(outlet.querySelector('.tab-info')).not.toBeNull();
    renderHistory(outlet, { kind: 'not-computable' });
    expect(outlet.querySelector('.tab-info')).not.toBeNull();
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a1', rows: [], outOfPeriods: [] });
    expect(outlet.querySelector('.out-of-periods')).toBeNull();
  });
});

describe('Storico, the bills of each period (plan 96)', () => {
  const bill = (over: Partial<BillRow> = {}): BillRow => ({
    itemType: 'bill',
    id: 'bx',
    category: 'gas',
    supplier: 'Gas Prova',
    number: '7',
    from: '2026-09' as YearMonth,
    to: '2026-10' as YearMonth,
    amount: 6100 as Cents,
    dueDate: '2026-11-20' as ISODate,
    debitDates: [],
    state: 'paid',
    ...over,
  });
  const listOf = (p: PeriodChoice, rows: BillRow[]): BillsData => ({
    status: 'loaded',
    list: {
      label: p.label,
      from: p.from,
      to: p.to,
      rows,
      total: { amount: 0 as Cents, count: rows.length },
      counted: { amount: 0 as Cents, count: rows.length },
      waiting: { amount: 0 as Cents, count: 0 },
    },
    periods: PERIODS,
  });
  const ready = async (
    extra: Partial<Extract<HistoryState, { kind: 'ready' }>> = {},
  ): Promise<HistoryState> => {
    const all = rowsOf(
      await loadHistory((label) => Promise.resolve(demoSettlement('demo-1', label)), DEMO_TODAY),
    );
    return { kind: 'ready', apartmentId: 'demo-1', rows: all, ...extra };
  };
  const toggles = () => [...outlet.querySelectorAll<HTMLButtonElement>('.history-bills-toggle')];
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const periodOf = (label: string) => PERIODS.find((x) => x.label === label) as PeriodChoice;

  it('opens the list of a period under its row, read only when opened', async () => {
    const shares: Record<string, number> = { '2025-26': 3000, '2026-27': 3100 };
    const bills = vi.fn((label: string) =>
      Promise.resolve(
        listOf(periodOf(label), [bill({ crossing: { inPeriod: shares[label] as Cents } })]),
      ),
    );
    const state = await ready({ bills });
    renderHistory(outlet, state);
    const counts = state.kind === 'ready' ? state.rows.map((r) => r.view?.bills) : [];
    expect(texts('.history-bills-toggle')).toEqual(counts.map((n) => `Bollette (${String(n)})`));
    expect(bills).not.toHaveBeenCalled();
    const [newer, older] = toggles();
    expect(newer?.getAttribute('aria-expanded')).toBe('false');
    // Choice 29: a chevron; the row itself stays the link to its Conguaglio, so only this opens.
    expect(newer?.querySelector('.icon-chevron-down')).not.toBeNull();
    expect(newer?.closest('tr')?.classList.contains('clickable')).toBe(false);
    newer?.click();
    await flush();
    older?.click();
    await flush();
    expect(bills.mock.calls).toEqual([['2026-27'], ['2025-26']]);
    expect(newer?.getAttribute('aria-expanded')).toBe('true');
    expect(newer?.getAttribute('aria-controls')).toBe(
      outlet.querySelector('.history-bills-row')?.id,
    );
    const lists = [...outlet.querySelectorAll('.history-bills')];
    expect(lists).toHaveLength(2);
    // A straddling bill is in both, a cavallo, with the share of each period as Bollette says it.
    expect(lists.map((l) => texts('.bill-crossing', l))).toEqual([
      ['A cavallo: € 31,00 in questo periodo'],
      ['A cavallo: € 30,00 in questo periodo'],
    ]);
    const first = lists[0] as Element;
    expect(texts('thead th', first)).toEqual(['Data', 'Bolletta', 'Mesi', 'Importo']);
    expect(texts('tbody td', first)).toEqual([
      'Scade il 20/11/2026',
      'Gas Prova · N. 7A cavallo: € 31,00 in questo periodo',
      'settembre–ottobre 2026',
      '€ 61,00',
    ]);
    expect(first.querySelector('tbody td .bill-cell')?.firstElementChild).not.toBeNull();
    // Closed again, then opened without reading twice.
    newer?.click();
    expect(newer?.getAttribute('aria-expanded')).toBe('false');
    expect(outlet.querySelector<HTMLElement>('.history-bills-row')?.hidden).toBe(true);
    newer?.click();
    expect(bills).toHaveBeenCalledTimes(2);
    // The table of the periods keeps its eight headers.
    expect(texts('.history-table > thead th')).toHaveLength(8);
  });

  it('never follows the row link from the toggle, with the mouse or the keyboard', async () => {
    const bills = vi.fn(() => Promise.resolve(listOf(periodOf('2026-27'), [])));
    renderHistory(outlet, await ready({ bills }));
    const link = outlet.querySelector<HTMLAnchorElement>('tbody .row-link');
    const followed = vi.fn((event: Event) => event.preventDefault());
    link?.addEventListener('click', followed);
    const [toggle] = toggles();
    expect(toggle?.tagName).toBe('BUTTON');
    expect(toggle?.type).toBe('button');
    expect(link?.contains(toggle ?? null)).toBe(false);
    toggle?.click();
    for (const key of ['Enter', ' ']) {
      toggle?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      toggle?.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }
    expect(followed).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
    await flush();
    expect(texts('.history-bills-row p.muted')).toEqual(['Nessuna bolletta in questo periodo.']);
  });

  it('offers the icons of the PDF and of «Collega il PDF» inside a bill, never on a closed one', async () => {
    const openDocument = vi.fn();
    const link = vi.fn();
    const document = { path: 'Casa/Bollette/b1.pdf', fileHash: 'h1' };
    const rows = [
      bill({ id: 'b1', document }),
      bill({ id: 'b2', linkable: true }),
      bill({ id: 'b3', linkable: true, locked: '2026-27' }),
    ];
    const bills = () => Promise.resolve(listOf(periodOf('2026-27'), rows));
    renderHistory(outlet, await ready({ bills, openDocument, link }));
    toggles()[0]?.click();
    await flush();
    const opens = [...outlet.querySelectorAll<HTMLButtonElement>('.history-bill-open')];
    expect(opens).toHaveLength(2);
    expect(opens[0]?.getAttribute('aria-expanded')).toBe('false');
    // Nothing on the row itself: the actions are inside, once it is opened.
    expect(outlet.querySelectorAll('.history-bill-actions:not([hidden])')).toHaveLength(0);
    // Choice 29: the whole row of a bill opens it too, with a chevron; the title is the button.
    expect(opens[0]?.querySelector('.icon-chevron-down')).not.toBeNull();
    const billRow = opens[0]?.closest('tr');
    expect(billRow?.classList.contains('clickable')).toBe(true);
    billRow?.querySelector('td')?.click();
    expect(opens[0]?.getAttribute('aria-expanded')).toBe('true');
    // A click beside its buttons, in the box it opened, leaves it open.
    billRow?.querySelector<HTMLElement>('.history-bill-actions')?.click();
    expect(opens[0]?.getAttribute('aria-expanded')).toBe('true');
    billRow?.querySelector('td')?.click();
    expect(opens[0]?.getAttribute('aria-expanded')).toBe('false');
    for (const o of opens) o.click();
    expect(opens[0]?.getAttribute('aria-expanded')).toBe('true');
    const actions = [...outlet.querySelectorAll<HTMLButtonElement>('.history-bill-actions button')];
    // SCREENS-5: the same two icons as in «Bollette», named whole for a screen reader.
    expect(actions.map((b) => [b.className, b.getAttribute('aria-label'), b.textContent])).toEqual([
      ['icon-action', 'Documento: Gas Prova · N. 7', ''],
      ['icon-action', 'Collega il PDF: Gas Prova · N. 7', ''],
    ]);
    expect(actions.map((b) => b.querySelector('.icon')?.className)).toEqual([
      'icon icon-file-pdf',
      'icon icon-file-plus',
    ]);
    expect(texts('.history-bill-actions [role=tooltip]')).toEqual([
      'Apri il PDF',
      'Collega il PDF',
    ]);
    actions[0]?.click();
    actions[1]?.click();
    expect(openDocument).toHaveBeenCalledWith(document);
    expect(link).toHaveBeenCalledWith(rows[1]);
    // A closed or sent period only opens: no «Collega il PDF», even on a bill it did not count.
    const closed = (label: string) => {
      const data = listOf(periodOf(label), rows);
      return Promise.resolve(
        data.status === 'loaded'
          ? { ...data, list: { ...data.list, closed: true as const } }
          : data,
      );
    };
    renderHistory(outlet, await ready({ bills: closed, openDocument, link }));
    toggles()[0]?.click();
    await flush();
    for (const o of outlet.querySelectorAll<HTMLButtonElement>('.history-bill-open')) o.click();
    expect(texts('.history-bill-actions [role=tooltip]')).toEqual(['Apri il PDF']);
    // Outside the app: the bills are listed with nothing to open.
    renderHistory(outlet, await ready({ bills }));
    toggles()[0]?.click();
    await flush();
    expect(outlet.querySelectorAll('.history-bill-open')).toHaveLength(0);
    expect(outlet.querySelectorAll('.history-bills tbody tr')).toHaveLength(3);
  });

  it('has no list where the core cannot compute, nor without the loader', async () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [{ period: PERIODS[0] as PeriodChoice, over: true }],
      bills: vi.fn(),
    });
    expect(toggles()).toHaveLength(0);
    renderHistory(outlet, await ready());
    expect(toggles()).toHaveLength(0);
  });

  it('says when the list of the period cannot be read', async () => {
    // As the invented data of the browser: another period than the one asked.
    const bills = vi.fn(() => Promise.resolve(listOf(periodOf('2025-26'), [bill()])));
    renderHistory(outlet, await ready({ bills }));
    toggles()[0]?.click();
    expect(texts('.history-bills-row [role=status]')).toEqual(['Caricamento delle bollette…']);
    await flush();
    expect(texts('.history-bills-row p.muted')).toEqual([
      'Le bollette di questo periodo non si possono leggere ora.',
    ]);
    const failing = vi
      .fn<(label: string) => Promise<BillsData>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue(listOf(periodOf('2026-27'), [bill()]));
    renderHistory(outlet, await ready({ bills: failing }));
    toggles()[0]?.click();
    await flush();
    expect(texts('.history-bills-row p.muted')).toEqual([
      'Le bollette di questo periodo non si possono leggere ora.',
    ]);
    // «Riprova» reads it again, and the focus goes back to the toggle, never to the page.
    expect(texts('.history-bills-row button')).toEqual(['Riprova']);
    const again = outlet.querySelector<HTMLButtonElement>('.history-bills-row button');
    again?.focus();
    again?.click();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(toggles()[0]);
    await flush();
    expect(document.activeElement).toBe(toggles()[0]);
    expect(failing).toHaveBeenCalledTimes(2);
    expect(outlet.querySelectorAll('.history-bills tbody tr')).toHaveLength(1);
  });

  it('counts as many bills as Bollette lists, in the trial folder', async () => {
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
    for (const row of rows) {
      const data = await loadBillsData(store, {
        apartmentId: 'demo-1',
        periodLabel: row.period.label,
      });
      if (data.status !== 'loaded') throw new Error(data.status);
      expect(row.view?.bills).toBe(data.list.rows.length);
    }
  });

  it('lists the rows of an imported annualità under the names of its file, with no action', () => {
    const past: PastRow = {
      id: 'p1',
      label: '2023-24',
      from: '2023-10' as YearMonth,
      to: '2024-09' as YearMonth,
      summary: { bills: 2, amount: 9000 as Cents, finalAmount: 0 as Cents, missing: {} },
      byCategory: [],
      bills: [
        {
          row: 2,
          type: 'Gas',
          category: 'gas',
          amount: 9000 as Cents,
          from: '2023-12' as YearMonth,
          to: '2024-01' as YearMonth,
        },
        { row: 3, periodText: 'Inverno' },
      ],
    };
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [],
      past: [past],
      openDocument: vi.fn(),
      link: vi.fn(),
    });
    expect(texts('.past-annualita .history-bills-toggle')).toEqual(['Bollette (2)']);
    // Choice 29: an imported year has no link, so its whole row opens the bills, chevron and all.
    const pastRow = toggles()[0]?.closest('tr');
    expect(toggles()[0]?.querySelector('.icon-chevron-down')).not.toBeNull();
    expect(pastRow?.classList.contains('clickable')).toBe(true);
    pastRow?.querySelector('td')?.click();
    expect(toggles()[0]?.getAttribute('aria-expanded')).toBe('true');
    pastRow?.querySelector('td')?.click();
    expect(toggles()[0]?.getAttribute('aria-expanded')).toBe('false');
    expect(
      infoText(
        outlet.querySelector('.past-annualita') ?? outlet,
        'Informazioni su Annualità importate',
      ),
    ).toBe(
      'Importate dai vecchi Excel: chiuse e in sola lettura, non entrano in nessun conguaglio né calcolo. Le somme sono quelle delle colonne del file, solo delle righe che le hanno.',
    );
    toggles()[0]?.click();
    const list = outlet.querySelector('.history-bills') as Element;
    expect(texts('thead th', list)).toEqual(['Tipo', 'Mesi', 'Importo', 'Importo finale']);
    expect([...list.querySelectorAll('tbody tr')].map((tr) => texts('td', tr))).toEqual([
      ['Gas', 'dicembre 2023–gennaio 2024', '€ 90,00', 'non nel file'],
      ['non nel file', 'Inverno', 'non nel file', 'non nel file'],
    ]);
    expect(list.querySelectorAll('button')).toHaveLength(0);
  });
});

describe('Storico, «Confronta due annualità» (plan 96)', () => {
  const yearly = async () =>
    rowsOf(
      await loadHistory((label) => Promise.resolve(demoSettlement('demo-1', label)), DEMO_TODAY),
    );
  const past = (over: Partial<PastRow> = {}): PastRow => ({
    id: 'p1',
    label: '2020',
    from: '2020-01' as YearMonth,
    to: '2020-06' as YearMonth,
    summary: { bills: 3, amount: 9000 as Cents, finalAmount: 9100 as Cents, missing: {} },
    bills: [],
    byCategory: [
      { category: 'gas', amount: 9000 as Cents, count: 1, lacking: 0 },
      { category: 'acqua', count: 0, lacking: 2 },
    ],
    ...over,
  });
  const box = () => outlet.querySelector('.history-compare');
  const picks = () => [...outlet.querySelectorAll<HTMLSelectElement>('.history-compare select')];
  const heads = () =>
    [...outlet.querySelectorAll('.compare-table thead th.compare-head')].map((th) =>
      texts('.list-detail, .compare-label', th),
    );
  /** The cells of the line `label`, «—» or the amount and its details. */
  const line = (label: string) => {
    const tr = [...outlet.querySelectorAll('.compare-table tbody tr')].find(
      (r) => r.querySelector('th')?.textContent === label,
    );
    return tr === undefined ? undefined : texts('td', tr);
  };

  it('is absent with fewer than two annualità', async () => {
    const [one] = await yearly();
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [one as HistoryRow] });
    expect(box()).toBeNull();
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [], past: [past()] });
    expect(box()).toBeNull();
    renderHistory(outlet, { kind: 'not-computable', past: [past(), past({ id: 'p2' })] });
    expect(box()).not.toBeNull();
  });

  it('keeps the «i» about the Excel for lease years with a calculation (review of R626)', async () => {
    const bare = (await yearly()).map(({ period, over }) => ({ period, over }));
    renderHistory(outlet, { kind: 'ready', apartmentId: 'demo-1', rows: bare, past: [past()] });
    expect(
      infoText(
        outlet.querySelector('.history-compare') ?? outlet,
        'Informazioni su Confronta due annualità',
      ),
    ).not.toContain('a carico degli inquilini');
  });

  it('puts the two most recent side by side, the older first, newest first in the lists', async () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'demo-1',
      rows: await yearly(),
      past: [past()],
    });
    expect(texts('.history-compare h2')).toEqual(['Confronta due annualità']);
    expect(
      infoText(
        outlet.querySelector('.history-compare') ?? outlet,
        'Informazioni su Confronta due annualità',
      ),
    ).toBe(
      // Decision 4 of 30 Dec 2026 (MONEY-2): why a kind differs from the Excel, behind the «i».
      [
        'Nessuna differenza calcolata: le due colonne si leggono una accanto all’altra. Per le annualità importate le tipologie sono la somma della colonna Importo del file, solo delle righe che la hanno.',
        'Per le annualità di Robin gli importi per tipologia sono la parte a carico degli inquilini. Gli importi del foglio Bollette dell’Excel per gli inquilini possono essere più alti: hanno anche le commissioni della banca e quello che resta alla proprietà, come i mesi senza inquilini.',
      ].join('\n'),
    );
    const [a, b] = picks();
    expect([a?.getAttribute('aria-label'), b?.getAttribute('aria-label')]).toEqual([
      'Annualità A',
      'Annualità B',
    ]);
    expect([...(a?.options ?? [])].map((o) => o.text)).toEqual([
      'Annualità 2026-27',
      'Annualità 2025-26',
      '2020 · importata',
    ]);
    expect([a?.selectedOptions[0]?.text, b?.selectedOptions[0]?.text]).toEqual([
      'Annualità 2025-26',
      'Annualità 2026-27',
    ]);
    // Each says its months and what its kinds are; the one in course says so.
    const kinds = 'Per tipologia: a carico degli inquilini';
    expect(heads()).toEqual([
      ['Annualità 2025-26', 'da ottobre 2025 a settembre 2026', kinds],
      ['Annualità 2026-27', 'da ottobre 2026 a settembre 2027', kinds, 'calcolo provvisorio'],
    ]);
    // The status is a sign with its legend, never a word in the cell.
    expect(outlet.querySelectorAll('.compare-table thead th.compare-head [role=img]')).toHaveLength(
      2,
    );
    expect(outlet.querySelector('.compare-table thead .legend-host')).not.toBeNull();
    expect(line('Costi')).toEqual(['€ 1.935,00', expect.stringMatching(/^€ /)]);
    expect(line('Luce')?.[0]).toBe('€ 612,406 voci contate');
    // No file column beside two periods of Robin, and no difference column.
    expect(line('Importo finale')).toBeUndefined();
    expect(texts('.compare-table thead th')).toHaveLength(3);
  });

  it('says the months of periods of different length', async () => {
    const [newest, year] = await yearly();
    if (newest === undefined || year === undefined) throw new Error('no rows');
    // A shorter last period, as after a contract that ends early.
    const short = {
      ...newest,
      period: { ...newest.period, from: '2026-10' as YearMonth, to: '2027-03' as YearMonth },
    };
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [short, year] });
    expect(heads().map((h) => h[1])).toEqual([
      'da ottobre 2025 a settembre 2026',
      'da ottobre 2026 a marzo 2027',
    ]);
  });

  it('redraws when a select changes, with «—» where a figure is not of that side', async () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'demo-1',
      rows: await yearly(),
      past: [past()],
    });
    const [a] = picks();
    if (a === undefined) throw new Error('no select');
    a.value = [...a.options].find((o) => o.text === '2020 · importata')?.value ?? '';
    a.dispatchEvent(new Event('change'));
    expect(heads()[0]).toEqual([
      '2020',
      'da gennaio 2020 a giugno 2020 · importata',
      'Per tipologia: Importo (dal file)',
    ]);
    // Robin's figures only in Robin's column, the file's only in the file's.
    expect(line('Costi')?.[0]).toBe('—');
    expect(line('Incassato')?.[1]).toMatch(/^€ /);
    expect(line('Importo')).toEqual(['€ 90,00', '—']);
    expect(line('Importo finale')).toEqual(['€ 91,00', '—']);
    // No sheet «Conguagli» in the file.
    expect(line('Forfait versato')).toEqual(['—', '—']);
    expect(line('Gas')?.[0]).toBe('€ 90,001 voce');
    // No «Importo» in its rows: «—», never 0, and how many rows lack it.
    expect(line('Acqua')?.[0]).toBe('—2 senza Importo');
    // A kind on one side only.
    expect(line('Internet')?.[0]).toBe('—');
  });

  it('says «—» for a period the core cannot compute, with the reason under its name', async () => {
    const [newest] = await yearly();
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [newest as HistoryRow, { period: PERIODS[0] as PeriodChoice, over: true }],
      past: [past({ summary: { ...past().summary, settlements: undefined } })],
    });
    const [a] = picks();
    expect(a?.selectedOptions[0]?.text).toBe('Annualità 2025-26');
    expect(heads()[0]).toEqual([
      'Annualità 2025-26',
      'da ottobre 2025 a settembre 2026',
      'Non si può calcolare ora',
    ]);
    for (const label of ['Incassato', 'Costi', 'Forfait', 'Conguaglio', 'Luce', 'Internet']) {
      expect(line(label)?.[0]).toBe('—');
    }
  });

  it('shows the cedolare only when a period over has it, in red when negative', async () => {
    const [, year] = await yearly();
    const view = year?.view;
    if (year === undefined || view === undefined) throw new Error('no view');
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [
        { ...year, view: { ...view, cedolare: 12345 as Cents, difference: -500 as Cents } },
        year,
      ],
    });
    expect(line('Cedolare ripartita')).toEqual(['—', '€ 123,45']);
    expect(outlet.querySelector('.compare-table .negative')?.textContent).toBe('- € 5,00');
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [year, year] });
    expect(line('Cedolare ripartita')).toBeUndefined();
  });
});
