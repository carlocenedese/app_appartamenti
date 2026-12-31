import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, DepositStatus, YearMonth } from '@bollette/core';
import { renderRent } from '../src/rent';
import type { RentGrid } from '../src/rent-data';
import { addRegistration, renderTenants } from '../src/tenants';
import type { PeriodChoice } from '../src/settlement-data';
import type { TenantLine, TenantsView } from '../src/tenants-data';
import tenantsCss from '../src/tenants.css?raw';
import { infoText } from './helpers/info';

const c = (n: number) => n as Cents;
const line = (over: Partial<TenantLine>): TenantLine => ({
  tenantId: 't',
  name: 'Marco T.',
  room: 'camera 1',
  situation: 'normale',
  stay: { from: '2025-10', to: '2027-09' } as TenantLine['stay'],
  rent: c(45000),
  forfait: c(3000),
  deposit: { state: 'versata', amount: c(50000), on: '2025-09-22' } as TenantLine['deposit'],
  notes: 0,
  ...over,
});
const VIEW: TenantsView = {
  label: '2026-27',
  from: '2026-10',
  to: '2027-09',
  rows: [
    line({ tenantId: 't1' }),
    line({
      tenantId: 't2',
      name: 'Luca P.',
      situation: 'arrivo',
      stay: { from: '2025-12' } as TenantLine['stay'],
      deposit: { state: 'mancante', amount: c(50000) },
      notes: 2,
    }),
    line({
      tenantId: 't3',
      name: 'Anna V.',
      room: undefined,
      situation: 'uscita',
      deposit: { state: 'da-restituire', amount: c(50000) },
      notes: 1,
    }),
    line({ tenantId: 't4', name: 'Irene C.', deposit: { state: 'non-impostata' } }),
    line({
      tenantId: 't5',
      name: 'Sofia B.',
      situation: 'uscito',
      deposit: { state: 'diversa', amount: c(20000), expected: c(50000) },
    }),
  ],
  handovers: [{ out: 'Anna V.', lastDay: '2026-12-31', in: 'Chiara M.', month: '2027-01' }],
} as TenantsView;
const PERIODS = [
  { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
  { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
] as PeriodChoice[];

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('the deposit sign (R548)', () => {
  it('a deposit paid is the outlined check; with its form and the signed copy, the full one', () => {
    const view = {
      ...VIEW,
      rows: [
        line({ tenantId: 't1' }),
        line({
          tenantId: 't2',
          name: 'Luca P.',
          deposit: { state: 'versata', amount: c(50000), on: '2025-09-22', papers: true },
        } as Partial<TenantLine>),
      ],
      handovers: [],
    };
    renderTenants(outlet, {
      kind: 'ready',
      view,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: () => undefined,
    });
    const signs = [...outlet.querySelectorAll('tbody tr')].map((r) => {
      const sign = r.querySelectorAll('td')[3]?.querySelector('[role=img]');
      return [sign?.className, sign?.getAttribute('aria-label')];
    });
    expect(signs).toEqual([
      ['sign sign-ok-soft', 'Caparra versata'],
      ['sign sign-ok', 'Caparra versata, documenti a posto'],
    ]);
    // Its legend in the «i» of the title.
    expect(
      [
        ...(document.getElementById('tenants-deposit-legend')?.querySelectorAll('.legend-item') ??
          []),
      ].map((i) => i.textContent),
    ).toEqual([
      'Caparra versata, documenti a posto',
      'Caparra versata',
      'Caparra diversa da quella attesa',
      'Caparra non versata',
      'Caparra non impostata',
      '—Caparra trattenuta',
    ]);
  });
});

describe('the deposit, the same in «Affitti» and in «Inquilini» (VISUAL-11)', () => {
  it('has the same sign, the same word and the amount after it, in both tables', () => {
    const facts: { status: DepositStatus; amount?: Cents; papers?: true }[] = [
      { status: 'versata', amount: c(50000), papers: true },
      { status: 'versata', amount: c(50000) },
      { status: 'diversa', amount: c(20000) },
      { status: 'mancante', amount: c(50000) },
      { status: 'non-impostata' },
    ];
    const marks = (root: HTMLElement, cell: string) =>
      [...root.querySelectorAll(`tbody ${cell} .deposit-mark`)].map((mark) => [
        mark.firstElementChild?.className,
        mark.firstElementChild?.getAttribute('aria-label'),
        mark.textContent,
      ]);
    const rent = document.createElement('div');
    renderRent(rent, {
      kind: 'ready',
      grid: {
        label: '2026-27',
        months: ['2026-10'] as YearMonth[],
        current: '2026-10' as YearMonth,
        rows: facts.map((deposit, i) => ({
          tenantId: `t${String(i)}`,
          name: `Inquilino ${String(i)}`,
          monthly: c(45000),
          deposit,
          months: ['paid'],
          collected: c(45000),
        })),
        expected: c(0),
        collected: c(0),
        toReceive: c(0),
        deposits: { versate: 2, of: 5, paid: c(120000) },
        monthCounts: [null],
        regular: { n: 5, of: 5 },
      } as RentGrid,
    });
    renderTenants(outlet, {
      kind: 'ready',
      view: {
        ...VIEW,
        handovers: [],
        rows: facts.map(({ status, amount = c(0), papers }, i) =>
          line({
            tenantId: `t${String(i)}`,
            deposit:
              status === 'versata'
                ? { state: status, amount, on: '2025-09-22', ...(papers ? { papers } : {}) }
                : status === 'diversa'
                  ? { state: status, amount, expected: c(50000) }
                  : status === 'mancante'
                    ? { state: status, amount }
                    : { state: status },
          } as Partial<TenantLine>),
        ),
      },
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: () => undefined,
    });
    const expected = [
      ['sign sign-ok', 'Caparra versata, documenti a posto', '€ 500,00'],
      ['sign sign-ok-soft', 'Caparra versata', '€ 500,00'],
      ['sign sign-partial', 'Caparra diversa da quella attesa', '€ 200,00'],
      ['sign sign-late', 'Caparra non versata', '€ 500,00'],
      ['sign sign-todo', 'Caparra non impostata', ''],
    ];
    expect(marks(rent, 'td.deposit')).toEqual(expected);
    expect(marks(outlet, 'td')).toEqual(expected);
    // What only «Inquilini» knows comes under it: the day, or the amount expected; never the
    // state in words, which the sign and the legend say.
    expect(
      [...outlet.querySelectorAll('tbody tr')].map(
        (r) => r.querySelectorAll('td')[3]?.querySelector('.list-detail')?.textContent ?? '',
      ),
    ).toEqual(['versata 22/09/2025', 'versata 22/09/2025', 'attesa €\u00a0500,00', '', '']);
    // One legend, in the same order; «Inquilini» adds what «Affitti» never shows.
    const legend = (root: ParentNode, id: string) =>
      [...(root.querySelector(`#${id}`)?.querySelectorAll('.legend-item') ?? [])].map(
        (i) => i.textContent,
      );
    expect(legend(outlet, 'tenants-deposit-legend')).toEqual([
      ...legend(rent, 'rent-deposit-legend'),
      '—Caparra trattenuta',
    ]);
    expect(legend(rent, 'rent-deposit-legend')).toHaveLength(5);
  });
});

describe('«Trattenuta» (#31, E6)', () => {
  it('shows only the sign «—» where the amount would be, named in the legend (audit A25)', () => {
    const view = { ...VIEW, rows: [line({ deposit: { state: 'trattenuta' } })], handovers: [] };
    renderTenants(outlet, {
      kind: 'ready',
      view,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: () => undefined,
    });
    const cell = outlet.querySelectorAll('tbody tr td')[3];
    expect(cell?.textContent).toBe('—');
    // Named for screen readers too.
    expect(cell?.querySelector('[role=img]')?.getAttribute('aria-label')).toBe(
      'Caparra trattenuta',
    );
    expect(outlet.querySelector('#tenants-deposit-legend')?.textContent).toContain(
      'Caparra trattenuta',
    );
  });
});

describe('renderTenants', () => {
  it('shows the period, the takeover to come and a row for each tenant', () => {
    const onPeriod = vi.fn();
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod,
    });
    const period = outlet.querySelector('select');
    expect(period?.value).toBe('2026-27');
    if (period === null) throw new Error('no period');
    period.value = '2025-26';
    period.dispatchEvent(new Event('change'));
    expect(onPeriod).toHaveBeenCalledWith('2025-26');
    expect(texts('.banner-title')).toEqual([
      'Anna V. esce il 31 dicembre: Chiara M. subentra dal 1° gennaio.',
    ]);
    const heads = [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent);
    expect(heads).toEqual([
      'Inquilino',
      'Situazione',
      'Presenza',
      'Affitto + forfait',
      'Caparra',
      'Documenti',
      'Note',
      'Apri',
    ]);
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows.map((r) => r.querySelector('th')?.textContent)).toEqual([
      'MMarco T.camera 1',
      'LLuca P.camera 1',
      'AAnna V.',
      'IIrene C.camera 1',
      'SSofia B.camera 1',
    ]);
    // R518 (answer 17): a page with things to do is marked beside the name (Irene: no deposit).
    expect(
      rows.map((r) => r.querySelector('th [role=img]')?.getAttribute('aria-label') ?? ''),
    ).toEqual(['', '', '', 'Pagina da completare', '']);
    expect(rows.map((r) => r.querySelector('td [role=img]')?.getAttribute('aria-label'))).toEqual([
      'Normale',
      'In arrivo',
      'In uscita',
      'Normale',
      'Uscito',
    ]);
    const situations = outlet.querySelector('#tenants-legend');
    expect(situations?.textContent).toContain('In arrivo · In uscita');
    expect(situations?.querySelector('.sign-soon')).not.toBeNull();
    expect(situations?.textContent).not.toContain('Normale · Cessionario');
    const cells = (r: Element) =>
      [...r.querySelectorAll('td:not(.action)')].map((td) =>
        td.textContent?.replace(/\u00a0/g, ' '),
      );
    expect(rows.map(cells)).toEqual([
      ['', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '€ 500,00versata 22/09/2025', '—', '—'],
      // Not paid: the sign says it, as in «Affitti» (VISUAL-11), not words beside the amount.
      ['', 'da dic 2025', '€ 450,00 + € 30,00', '€ 500,00', '—', '2 note'],
      ['', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '€ 500,00da restituire', '—', '1 nota'],
      // A deposit to set is up to the person: the triangle, named in the legend (audit A25).
      ['', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '', '—', '—'],
      ['—', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '€ 200,00attesa € 500,00', '—', '—'],
    ]);
    expect(texts('.page-note')).toEqual([]);
    expect(
      infoText(outlet.querySelector('.settlement-bar') ?? outlet, 'Informazioni su Inquilini'),
    ).toBe(
      'Dati personali (documento, codice fiscale, residenza) restano nella parte riservata ai proprietari: non finiscono negli Excel né nei messaggi.',
    );
    // The row opens the page of its tenant, by the link of the name.
    const open = rows[0]?.querySelector<HTMLAnchorElement>('a.row-open');
    expect(open?.getAttribute('href')).toMatch(/^#\/appartamenti\/a1\/inquilini\/.+/);
    // From anywhere on the row, once.
    const clicked = vi.fn((event: Event) => event.preventDefault());
    open?.addEventListener('click', clicked);
    rows[0]?.querySelector('td')?.click();
    open?.click();
    expect(clicked).toHaveBeenCalledTimes(2);
    const unset = rows[3]?.querySelectorAll('td')[3]?.querySelector<HTMLElement>('.sign');
    expect(unset?.className).toBe('sign sign-todo');
    expect(unset?.title).toBe('Caparra non impostata');
    expect(unset?.getAttribute('aria-hidden')).toBeNull();
    expect(outlet.querySelector('#tenants-deposit-legend')?.textContent).toContain(
      'Caparra non impostata',
    );
    // «In arrivo» is awaited: the empty ring.
    expect(rows[1]?.querySelector('[role=img]')?.className).toBe('sign sign-soon');
    // One shape, one entry in each legend (signs.ts); the notes of «Documenti» have none.
    for (const legend of outlet.querySelectorAll('.legend')) {
      const shapes = [...legend.querySelectorAll('.legend-item > *:first-child')]
        .map((s) => s.className)
        .filter((c) => c !== '');
      expect(new Set(shapes).size).toBe(shapes.length);
    }
  });

  it('has a Documenti column, icon only, with the signed form missing in it (plans 75, 82)', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: {
        ...VIEW,
        rows: [
          line({ unsigned: true, documents: ['contratto'] }),
          line({ tenantId: 't2', name: 'Luca P.', documents: ['contratto', 'registrazione'] }),
          line({ tenantId: 't3', name: 'Anna V.', documents: [] }),
          line({ tenantId: 't4', name: 'Irene C.' }),
          line({
            tenantId: 't5',
            name: 'Sofia B.',
            situation: 'arrivo',
            documents: ['modulo'],
          }),
          line({ tenantId: 't6', name: 'Marta R.', documents: ['firmato', 'registrazione'] }),
        ],
      },
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    const titles = [...outlet.querySelectorAll('tbody tr td.documents [title]')].map((n) =>
      n.getAttribute('title'),
    );
    expect(titles).toEqual([
      'Firma mancante · manca il contratto',
      'Documenti incompleti: mancano il contratto e la registrazione',
      'Documenti a posto',
      'Cartella non creata o non leggibile',
      'Documenti incompleti: manca il modulo di subentro',
      // A stay not in course: its form without the signed copy is still «Firma mancante».
      'Firma mancante · manca la registrazione',
    ]);
    // Beside the deposit nothing more: the column says it.
    expect(outlet.querySelector('tbody tr')?.textContent).not.toContain('firma mancante');
    const legend = outlet.querySelector('#tenants-documents-legend')?.textContent ?? '';
    expect(legend).toContain('Cessionario: il modulo è quello del subentro');
    expect(legend).toContain('Chi esce: anche la restituzione firmata');
    expect(legend).toContain('Firma mancante');
    expect(legend).not.toContain('Pagina da completare');
    // Review M12: the mark beside the name is explained on the column of the name.
    expect(outlet.querySelector('#tenants-name-legend')?.textContent).toBe('Pagina da completare');
    // Every row with something missing is marked beside the name; a folder not read says nothing.
    expect(
      [...outlet.querySelectorAll('tbody tr')].map(
        (r) => r.querySelector('th [role=img]') !== null,
      ),
    ).toEqual([true, true, false, false, true, true]);
  });

  it('says when nobody is in the period and has no banner without takeovers', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: { ...VIEW, rows: [], handovers: [] },
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    expect(outlet.querySelector('.banner')).toBeNull();
    expect(texts('p.muted')).toEqual(['Nessun inquilino nel periodo Annualità 2026-27.']);
    expect(outlet.querySelector('.empty-state .robin-sleep')).not.toBeNull();
  });

  it('names the region by its period and says each dash on hover (testing of 2 December)', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    expect(outlet.querySelector('.table-wrap')?.getAttribute('aria-label')).toBe(
      'Inquilini, Annualità 2026-27',
    );
    const dashes = [...outlet.querySelectorAll('tbody .dash')];
    expect(dashes.length).toBeGreaterThan(0);
    for (const d of dashes) expect(d.getAttribute('title')).toBe(d.getAttribute('aria-label'));
  });

  it('has «Nuovo contratto» right of «Aggiungi inquilino», both secondary (choice 5)', () => {
    const onAdd = vi.fn();
    const onNewContract = vi.fn();
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
      onAdd,
      onNewContract,
    });
    const buttons = [...outlet.querySelectorAll<HTMLButtonElement>('.settlement-bar > button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Aggiungi inquilino', 'Nuovo contratto']);
    expect(buttons.map((b) => b.className)).toEqual([
      'btn btn-secondary btn-small',
      'btn btn-secondary btn-small',
    ]);
    buttons[1]?.click();
    expect(onNewContract).toHaveBeenCalledOnce();
    expect(onAdd).not.toHaveBeenCalled();
    // Without the action, no button.
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    expect(outlet.querySelectorAll('.settlement-bar > button')).toHaveLength(0);
  });

  it('gives the focus back to the period after a change of period', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
      focusPeriod: true,
    });
    expect(document.activeElement).toBe(outlet.querySelector('.settlement-bar select'));
  });

  it('shows loading, the error with Riprova and each state without data', () => {
    renderTenants(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    const onRetry = vi.fn();
    renderTenants(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.getAttribute('aria-busy')).toBeNull();
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
    renderTenants(outlet, { kind: 'missing' });
    expect(texts('p.muted')).toEqual(['Questo appartamento non è nel gruppo.']);
    renderTenants(outlet, { kind: 'no-period' });
    expect(texts('p.muted')).toEqual([
      'Questo appartamento non ha ancora un periodo: serve un contratto, aggiungilo da «Modifica».',
    ]);
  });
});

describe('registration box (plan 77)', () => {
  const CODE = 'TXX24T123456000AA';
  const ready = (registration: Parameters<typeof renderTenants>[1] & { kind: 'ready' }) =>
    renderTenants(outlet, registration);
  const base = {
    kind: 'ready' as const,
    view: VIEW,
    periods: PERIODS,
    apartmentId: 'a1',
    onPeriod: vi.fn(),
  };
  const box = () => outlet.querySelector<HTMLElement>('.tenants-registration');
  const rows = () => [...(box()?.querySelectorAll('li') ?? [])].map((li) => li.textContent);

  it('shows a row for each contract: registered, found, not found, no rent folder', () => {
    ready({
      ...base,
      registration: {
        lines: [
          {
            contractId: 'c1',
            months: 'ott 2025 – set 2026',
            registered: { code: CODE, date: '2026-10-29' as never },
          },
          {
            contractId: 'c2',
            months: 'ott 2026 – set 2027',
            found: { file: 'r.pdf', code: CODE, date: '2026-10-29' as never },
          },
          { contractId: 'c3', months: 'ott 2027 – set 2028' },
        ],
        save: vi.fn(),
        toast: vi.fn(),
        reload: vi.fn(),
      },
    });
    expect(box()?.querySelector('h2')?.textContent).toBe('Registrazione del contratto');
    expect(rows()).toEqual([
      `ott 2025 – set 2026Registrato il 29/10/2026 · codice ${CODE}`,
      `ott 2026 – set 2027Trovata la ricevuta r.pdf: codice ${CODE}, registrato il 29/10/2026.Salva nel contratto`,
      "ott 2027 – set 2028Registrazione: non ancora trovata. Metti la ricevuta dell'Agenzia delle Entrate nella cartella dell'anno, in Contratti.",
    ]);
    // Above the list.
    const table = outlet.querySelector('.table-wrap');
    expect(table === null ? 0 : box()?.compareDocumentPosition(table)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('saves the found receipt with one click: toast and reload, or the button back', async () => {
    const outcomes = [
      () => Promise.resolve({ ok: false, text: 'No.' }),
      () => Promise.reject(new Error('disk')),
      () => Promise.resolve({ ok: true, text: 'Registrazione salvata.' }),
    ];
    const save = vi.fn(() => (outcomes.shift() as () => Promise<{ ok: boolean; text: string }>)());
    const toast = vi.fn();
    const reload = vi.fn();
    ready({
      ...base,
      registration: {
        lines: [
          {
            contractId: 'c2',
            months: 'ott 2026 – set 2027',
            found: { file: 'r.pdf', code: CODE, date: '2026-10-29' as never },
          },
        ],
        save,
        toast,
        reload,
      },
    });
    const go = box()?.querySelector('button');
    if (go === null || go === undefined) throw new Error('no button');
    go.click();
    expect(go.disabled).toBe(true);
    expect(save).toHaveBeenCalledWith('c2', { code: CODE, date: '2026-10-29' });
    await vi.waitFor(() => expect(go.disabled).toBe(false));
    expect(toast).toHaveBeenLastCalledWith('No.');
    go.click();
    await vi.waitFor(() => expect(go.disabled).toBe(false));
    expect(toast).toHaveBeenLastCalledWith('Non è stato possibile salvare. Riprova tra poco.');
    expect(reload).not.toHaveBeenCalled();
    go.click();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(toast).toHaveBeenLastCalledWith('Registrazione salvata.');
  });

  it('the box arriving late goes above the list and leaves the focus where it was', () => {
    ready(base);
    const link = outlet.querySelector<HTMLElement>('.table-wrap a');
    if (link === null) throw new Error('no link');
    link.focus();
    const reg = {
      lines: [{ contractId: 'c3', months: 'ott 2027 – set 2028' }],
      save: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
    };
    addRegistration(outlet, reg);
    addRegistration(outlet, reg);
    expect(outlet.querySelectorAll('.tenants-registration')).toHaveLength(1);
    expect(document.activeElement).toBe(link);
    expect(outlet.querySelector('.table-wrap a')).toBe(link);
    expect(box()?.nextElementSibling?.classList.contains('table-wrap')).toBe(true);
    // A page no longer shown is left alone.
    outlet.remove();
    renderTenants(outlet, { kind: 'missing' });
    addRegistration(outlet, reg);
    expect(box()).toBeNull();
  });

  it('the box arriving late on an empty period goes above Robin (review A1)', () => {
    ready({ ...base, view: { ...VIEW, rows: [] } });
    document.body.append(outlet);
    addRegistration(outlet, {
      lines: [{ contractId: 'c3', months: 'ott 2027 – set 2028' }],
      save: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
    });
    expect(box()?.nextElementSibling?.classList.contains('empty-state')).toBe(true);
  });

  it('has no box without contracts in the period, nor before the lines arrive', () => {
    ready({
      ...base,
      registration: { lines: [], save: vi.fn(), toast: vi.fn(), reload: vi.fn() },
    });
    expect(box()).toBeNull();
    ready(base);
    expect(box()).toBeNull();
  });
});

describe('the table of «Inquilini» at 1280 (VISUAL-10)', () => {
  it('wraps a long name and a long column title; amounts and dates keep their line', () => {
    expect(tenantsCss).toMatch(/\n\.shell \.tenants-table td \{\s*white-space: nowrap;/);
    expect(tenantsCss).not.toMatch(/\.tenants-table th,\s*\.shell \.tenants-table td \{/);
    expect(tenantsCss).toMatch(/\.shell \.tenants-table thead \.num \{\s*white-space: normal;/);
  });

  it('has the tight cells of «Storico» at the smallest window', () => {
    expect(tenantsCss).toMatch(
      /@media \(max-width: 1200px\) \{\s*\.shell \.tenants \.tenants-table :is\(th, td\) \{\s*padding-inline: var\(--spazio-4\);/,
    );
  });
});
