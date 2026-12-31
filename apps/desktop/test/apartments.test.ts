import { beforeEach, describe, expect, it, vi } from 'vitest';
import { periodCell, periodText, renderApartments, subtitle } from '../src/apartments';
import type { ApartmentsInput } from '../src/apartments';
import type { ApartmentFacts } from '../src/home-data';
import type { HomeModel } from '../src/home-model';
import type { Cents, YearMonth } from '@bollette/core';
import apartmentsCss from '../src/apartments.css?raw';
import { infoText } from './helpers/info';

const ym = (month: string) => month as YearMonth;

const facts = (over: Partial<ApartmentFacts> = {}): ApartmentFacts => ({
  id: 'a1',
  locatore: 'Utente Uno',
  posti: 5,
  tenants: 4,
  contractTypes: ['1+1', '1+1'],
  periods: [{ label: '2026-27', settlement: 'annuale', from: ym('2026-10'), to: ym('2027-09') }],
  ...over,
});
const model = (): HomeModel => ({
  rows: [],
  reviewCount: 0,
  cards: [
    {
      apartmentId: 'a1',
      name: 'Appartamento Uno',
      level: 'todo',
      label: '2 cose da fare',
      href: '#/appartamenti/a1/affitti',
    },
    {
      apartmentId: 'a2',
      name: 'Appartamento Due',
      level: 'ok',
      label: 'Tutto a posto',
      href: '#/appartamenti/a2/affitti',
    },
  ],
});

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
function render(over: Partial<ApartmentsInput> = {}) {
  renderApartments(outlet, {
    state: { kind: 'ready', model: model() },
    facts: [facts()],
    view: 'card',
    onView: () => undefined,
    ...over,
  });
}
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((node) => node.textContent);

describe('the words of an apartment', () => {
  it('says the contracts in course; the beds are in «Inquilini» (audit A24)', () => {
    expect(subtitle(facts())).toBe('contratti 1+1');
    expect(subtitle(facts({ posti: 1, contractTypes: ['3+2'] }))).toBe('contratto 3+2');
    expect(subtitle(facts({ contractTypes: ['1+1', '4+4', 'altro'] }))).toBe(
      'contratti 1+1, 4+4 e di altro tipo',
    );
    expect(subtitle(facts({ contractTypes: [] }))).toBe('');
  });

  it('says the period in course, by lease year or for the whole contract', () => {
    expect(periodText(facts().periods)).toBe('2026-27 · ottobre – settembre');
    const whole: ApartmentFacts['periods'] = [
      { label: '2024-29', settlement: 'intero-contratto', from: ym('2024-04'), to: ym('2029-03') },
    ];
    expect(periodText(whole)).toBe('2024-29 · aprile 2024 – marzo 2029');
    expect(periodCell(facts().periods)).toEqual([
      ['Annualità 2026-27', '1 ottobre – 30 settembre'],
    ]);
    // A short period: the last day of its own month, the same in every time zone.
    expect(
      periodCell([
        { label: '2027-28', settlement: 'annuale', from: ym('2027-10'), to: ym('2028-02') },
      ]),
    ).toEqual([['Annualità 2027-28', '1 ottobre – 29 febbraio']]);
    expect(periodCell(whole)).toEqual([['Contratto 2024-29', 'aprile 2024 – marzo 2029']]);
    // R515: a quarter or a half says it in its label.
    const quarter: ApartmentFacts['periods'] = [
      {
        label: '2026-27, 1° trimestre',
        settlement: 'trimestrale',
        from: ym('2026-10'),
        to: ym('2026-12'),
      },
    ];
    expect(periodCell(quarter)).toEqual([
      ['2026-27, 1° trimestre', 'ottobre 2026 – dicembre 2026'],
    ]);
    expect(periodText(quarter)).toBe('2026-27, 1° trimestre · ottobre 2026 – dicembre 2026');
    expect(periodText([{ label: '2026-27' }])).toBe('2026-27');
    expect(periodText([])).toBe('Nessun periodo in corso');
    expect(periodCell([])).toEqual([['Nessun periodo in corso', '']]);
  });
});

describe('renderApartments', () => {
  it('shows one card for each apartment, the whole card a link', () => {
    render();
    expect(texts('h1')).toEqual(['Appartamenti']);
    // The description and the note of the page are in the «i» beside the title (R542).
    expect(
      infoText(outlet.querySelector('.title-info') ?? outlet, 'Informazioni su Appartamenti'),
    ).toBe(
      'Ogni appartamento ha il suo conto, le sue regole e il suo periodo di conguaglio.\nPer correggere un appartamento aprilo e premi «Modifica»; gli inquilini si aggiungono da «Inquilini».\nSaldo di cassa: entrate meno uscite riconciliate del conto, da sempre.',
    );
    // Not in a `title` the keyboard never reaches (audit A6).
    expect(
      outlet.querySelector('[title="Entrate meno uscite riconciliate del conto, da sempre"]'),
    ).toBeNull();
    expect(outlet.querySelector('.page-note, .page-head p')).toBeNull();
    const cards = [...outlet.querySelectorAll<HTMLAnchorElement>('a.apartment-card')];
    expect(cards.map((a) => a.getAttribute('href'))).toEqual([
      '#/appartamenti/a1/affitti',
      '#/appartamenti/a2/affitti',
    ]);
    const [first, second] = cards;
    expect(first?.querySelector('.card-name')?.textContent).toBe('Appartamento Uno');
    expect(first?.querySelector('.card-note')?.textContent).toBe('contratti 1+1');
    expect(first?.querySelector('.status')?.textContent).toBe('2 cose da fare');
    expect([...(first?.querySelectorAll('dt') ?? [])].map((n) => n.textContent)).toEqual([
      'Periodo in corso',
      'Inquilini',
      'Locatore',
      'Saldo di cassa',
    ]);
    expect([...(first?.querySelectorAll('dd') ?? [])].map((n) => n.textContent)).toEqual([
      '2026-27 · ottobre – settembre',
      '4/5',
      'Utente Uno',
      '—',
    ]);
    // No facts for it: the name and the state only, nothing invented.
    expect(second?.querySelector('dl')).toBeNull();
  });

  it('shows the table, one link for each row and the state as a sign with its legend', () => {
    render({ view: 'tabella' });
    expect(outlet.querySelector('a.apartment-card')).toBeNull();
    // The «Stato» header holds its legend too: only its own words here.
    expect(
      [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent),
    ).toEqual([
      'Appartamento',
      'Periodo in corso',
      'Inquilini',
      'Locatore',
      'Saldo di cassa',
      'Stato',
      'Apri',
    ]);
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    const first = rows[0];
    const links = [...(first?.querySelectorAll('a') ?? [])];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#/appartamenti/a1/affitti']);
    expect(links[0]?.textContent).toBe('Appartamento Uno');
    expect(first?.textContent).toContain('Annualità 2026-27');
    expect(first?.textContent).toContain('1 ottobre – 30 settembre');
    expect(first?.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('2 cose da fare');
    // The legend of the signs opens from a button, on hover and on focus.
    const info = outlet.querySelector<HTMLButtonElement>('thead button');
    const legend = document.getElementById(info?.getAttribute('aria-describedby') ?? '');
    expect(legend?.getAttribute('role')).toBe('tooltip');
    expect(legend?.textContent).toContain('In regola');
    const shapes = [...(legend?.querySelectorAll('.legend-item > *:first-child') ?? [])].map(
      (s) => s.className,
    );
    expect(shapes).toEqual(['sign sign-ok', 'sign sign-todo', 'sign sign-late']);
    expect(legend?.textContent).toContain('Da fare');
    expect(legend?.textContent).toContain('In ritardo');
    // Escape closes it until the focus leaves.
    info?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(info?.parentElement?.classList.contains('legend-closed')).toBe(true);
    info?.dispatchEvent(new Event('blur'));
    expect(info?.parentElement?.classList.contains('legend-closed')).toBe(false);
    // It opens beside the «i», out of the scrolling box of the table, and follows a scroll
    // while it is open.
    const host = info?.parentElement;
    if (!host || !(legend instanceof HTMLElement)) throw new Error('no legend');
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
    const rect = vi.spyOn(host, 'getBoundingClientRect');
    rect.mockReturnValue(new DOMRect(500, 120, 24, 24));
    host.dispatchEvent(new MouseEvent('mouseenter'));
    expect([legend.style.top, legend.style.right]).toEqual(['120px', '528px']);
    rect.mockReturnValue(new DOMRect(400, 80, 24, 24));
    document.dispatchEvent(new Event('scroll'));
    expect([legend.style.top, legend.style.right]).toEqual(['80px', '628px']);
    // Closed, it stops following.
    host.dispatchEvent(new MouseEvent('mouseleave'));
    rect.mockReturnValue(new DOMRect(300, 40, 24, 24));
    document.dispatchEvent(new Event('scroll'));
    expect(legend.style.top).toBe('80px');
    vi.restoreAllMocks();
  });

  it('changes view from the choice, keeping the focus on it', () => {
    const onView = vi.fn();
    render({ onView });
    const table = outlet.querySelector<HTMLInputElement>('input[value="tabella"]');
    if (table === null) throw new Error('no choice');
    table.focus();
    table.checked = true;
    table.dispatchEvent(new Event('change'));
    expect(onView).toHaveBeenCalledWith('tabella');
    expect(outlet.querySelector('table')).not.toBeNull();
    expect(document.activeElement).toBe(table);
  });

  it('says so when the group has no apartments', () => {
    render({ state: { kind: 'ready', model: { ...model(), cards: [] } }, facts: [] });
    expect(outlet.textContent).toContain('Non ci sono ancora appartamenti nel gruppo.');
    // An empty page has Robin (audit A23).
    expect(outlet.querySelector('.empty-state .robin-sleep')).not.toBeNull();
    expect(outlet.querySelector('fieldset')).toBeNull();
  });

  it('shows the loading blocks and the error of the folder, as the Home', () => {
    render({ state: { kind: 'loading' } });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    expect(outlet.querySelectorAll('.placeholder-card')).toHaveLength(3);
    const onRetry = vi.fn();
    render({ state: { kind: 'error', reason: 'failed', onRetry } });
    expect(outlet.hasAttribute('aria-busy')).toBe(false);
    expect(outlet.querySelector('[role="alert"]')?.textContent).toContain(
      'Robin non è riuscito a preparare la pagina.',
    );
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('the cash balance (#35)', () => {
  const withCash = (): HomeModel => {
    const m = model();
    return {
      ...m,
      cards: m.cards.map((c, i) => (i === 0 ? { ...c, cash: -6300 as Cents } : c)),
    };
  };
  it('is on the card, in red when negative, «—» without movements', () => {
    render({ state: { kind: 'ready', model: withCash() }, facts: [facts(), facts({ id: 'a2' })] });
    expect(texts('.apartment-facts dt')).toContain('Saldo di cassa');
    expect(texts('.card-cash')).toEqual(['- € 63,00', '—']);
    expect(outlet.querySelectorAll('.card-cash .amount.negative')).toHaveLength(1);
  });
  it('is a column of the table', () => {
    render({
      state: { kind: 'ready', model: withCash() },
      facts: [facts(), facts({ id: 'a2' })],
      view: 'tabella',
    });
    expect(texts('thead th')).toContain('Saldo di cassa');
    expect(texts('td.num')).toEqual(['- € 63,00', '—']);
    expect(outlet.querySelector('th.num')?.getAttribute('title')).toBeNull();
  });
});

describe('what there is to do, on hover (R570)', () => {
  const withTodo = (): HomeModel => {
    const base = model();
    const [first, ...rest] = base.cards;
    if (first === undefined) throw new Error('no card');
    return { ...base, cards: [{ ...first, todo: ['Scadenze: 1 da pagare'] }, ...rest] };
  };

  it('puts the lines on the label of the card, and as hidden text for screen readers', () => {
    render({ state: { kind: 'ready', model: withTodo() } });
    const label = outlet.querySelector('a.apartment-card .status') as HTMLElement;
    expect(label.title).toBe('Scadenze: 1 da pagare');
    expect(label.querySelector('.visually-hidden')?.textContent).toBe(': Scadenze: 1 da pagare.');
    const other = outlet.querySelectorAll('a.apartment-card .status')[1] as HTMLElement;
    expect(other.title).toBe('');
  });

  it('adds them to the sign of the table', () => {
    render({ state: { kind: 'ready', model: withTodo() }, view: 'tabella' });
    const sign = outlet.querySelector('td.state [title]') as HTMLElement;
    expect(sign.title).toBe('2 cose da fare: Scadenze: 1 da pagare');
  });
});

describe('the tables of «Appartamenti» and «Storico» at 1280 (VISUAL-10)', () => {
  it('wrap their words instead of scrolling sideways; only amounts keep their line', () => {
    // The period of an apartment and the details of a period of «Storico» kept one line each.
    expect(apartmentsCss).not.toMatch(
      /\.apartments-table \.list-(detail|title-plain)[^{]*\{\s*white-space: nowrap;/,
    );
    // A long title of a column of amounts («Flat-rate contribution») takes two lines.
    expect(apartmentsCss).toMatch(/\.shell \.history-table thead \.num \{\s*white-space: normal;/);
  });
});
