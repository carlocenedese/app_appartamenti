import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaxReason } from '@bollette/core';
import { discrepancyText, lineDetail, renderTaxes, signed } from '../src/taxes';
import type { TaxesState } from '../src/taxes';
import type { TaxLine, TaxpayerView } from '../src/taxes-data';

// Amounts as plain numbers: the brand is of the core.
const line = (over: Record<string, unknown>): TaxLine =>
  ({ voce: 'tari', state: 'in-linea', reasons: [], proposals: [], ...over }) as unknown as TaxLine;
const ELENA: TaxpayerView = {
  taxpayer: 'Elena',
  apartments: ['Corte degli Olmi 2', 'Via dei Tigli 4'],
  noEstimates: false,
  rows: [
    line({
      voce: 'cedolare',
      state: 'da-verificare',
      reasons: ['missing-estimate', 'no-expected-source'],
      paid: 0,
      proposals: [
        { apartment: 'Via dei Tigli 4', amount: 216000 },
        { apartment: 'Corte degli Olmi 2', amount: 144000 },
      ],
    }),
    line({ voce: 'imu', estimate: 160000, paid: 80000, expected: 80000, difference: 0 }),
    line({
      voce: 'registro',
      state: 'discrepanza',
      estimate: 6700,
      paid: 13400,
      expected: 0,
      difference: 6700,
    }),
    line({
      voce: 'tari',
      state: 'confermata',
      estimate: 20000,
      paid: 20208,
      expected: 0,
      difference: 208,
    }),
    line({
      voce: 'condominio',
      state: 'da-verificare',
      reasons: ['rule-undecided'],
      estimate: 56000,
      paid: 0,
      expected: 0,
    }),
  ],
};
const PAOLO: TaxpayerView = {
  taxpayer: 'Paolo',
  apartments: ['Vicolo del Pozzo 7'],
  noEstimates: true,
  rows: [
    line({
      voce: 'imu',
      state: 'discrepanza',
      estimate: 60000,
      paid: 29800,
      expected: 23900,
      difference: -6300,
      annualDifference: -300,
    }),
  ],
};
const ready = (over: Record<string, unknown> = {}): TaxesState =>
  ({
    kind: 'ready',
    year: '2026',
    thisYear: '2026',
    years: ['2026', '2025'],
    tables: [ELENA, PAOLO],
    onYear: vi.fn(),
    onTaxpayer: vi.fn(),
    ...over,
  }) as TaxesState;

let outlet: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  outlet = document.createElement('main');
  document.body.append(outlet);
});
const cells = () =>
  [...outlet.querySelectorAll('tbody tr')].map((tr) =>
    [...tr.children].map((td) =>
      td.classList.contains('state')
        ? (td.querySelector('[role=img]')?.getAttribute('aria-label') ?? '')
        : td.classList.contains('voce')
          ? (td.querySelector('.list-title-plain')?.textContent ?? '')
          : td.textContent,
    ),
  );
const notices = () => [...outlet.querySelectorAll('.taxes-notice')].map((n) => n.textContent);

describe('«Tasse e stime» (plan 49)', () => {
  it('writes a difference with its sign', () => {
    expect([signed(6700 as never), signed(-6300 as never), signed(0 as never)]).toEqual([
      '+ € 67,00',
      '- € 63,00',
      '€ 0,00',
    ]);
  });

  it('has a sentence for each reason of the core', () => {
    const reasons: TaxReason[] = [
      'missing-estimate',
      'imu-mixed-taxpayers',
      'imu-expected-missing',
      'imu-to-check',
      'imu-year-open',
      'assumed-payment',
      'stale-assignment',
      'unassigned-tax-movement',
      'no-expected-source',
      'expected-amount-missing',
      'payable-paid-outside',
      'payable-and-payment',
      'rule-undecided',
    ];
    const said = reasons.map((r) => lineDetail(line({ reasons: [r] }))[0] ?? '');
    expect(new Set(said).size).toBe(reasons.length);
    expect(said.every((text) => text.length > 10 && !text.includes('undefined'))).toBe(true);
    // Several reasons on a row: all of them, in the order of the core.
    expect(lineDetail(ELENA.rows[0] as TaxLine)).toEqual([
      'manca la stima di inizio anno di almeno un appartamento; in Scadenze e pagamenti non c’è una voce per l’anno scelto, o ce n’è una senza anno',
      // What the contracts suggest: beside, never in the column of the estimate.
      'stima proposta dai contratti, da confermare: Via dei Tigli 4 € 2.160,00, Corte degli Olmi 2 € 1.440,00',
    ]);
    expect(lineDetail(PAOLO.rows[0] as TaxLine)).toEqual([
      'F24 dell’anno rispetto al totale annuo atteso: - € 3,00',
    ]);
    // What each of these says must be true in every case the core raises it for.
    expect(said[3]).toBe(
      'un F24 dell’IMU è da controllare: non ancora contabilizzato, diverso dall’atteso, o senza l’importo atteso della sua rata',
    );
    expect(said[11]).toBe(
      'una scadenza e un pagamento assegnato alla stessa voce potrebbero essere lo stesso denaro',
    );
  });

  it('says what a discrepancy is, above or under the estimate', () => {
    expect(discrepancyText(ELENA.rows[2] as TaxLine)).toBe(
      'Imposta di registro e proroghe: € 67,00 più della stima, tra pagato e ancora previsto. È solo un avviso: non blocca nulla.',
    );
    expect(discrepancyText(PAOLO.rows[0] as TaxLine)).toBe(
      'IMU: € 63,00 meno della stima, tra pagato e ancora previsto; gli F24 dell’anno sono € 3,00 meno del totale annuo atteso. È solo un avviso: non blocca nulla.',
    );
    // The state can come from the IMU annual check alone: a zero difference is not «meno».
    expect(
      discrepancyText(
        line({ voce: 'imu', state: 'discrepanza', difference: 0, annualDifference: 3000 }),
      ),
    ).toBe(
      'IMU: gli F24 dell’anno sono € 30,00 più del totale annuo atteso. È solo un avviso: non blocca nulla.',
    );
  });

  it('draws the five voci of the first taxpayer with the state of the core', () => {
    renderTaxes(outlet, ready());
    expect(outlet.querySelector('h1')?.textContent).toBe('Tasse e stime');
    expect(outlet.querySelector('caption')?.textContent).toBe('Tasse e stime di Elena, 2026');
    expect(
      [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent),
    ).toEqual([
      'Voce',
      'Stima di inizio anno',
      'Pagato finora',
      'Ancora previsto',
      'Differenza',
      'Stato',
    ]);
    expect(cells()).toEqual([
      // No estimate: to type; nothing expected is known, nor a difference.
      ['Cedolare secca', 'da inserire', '€ 0,00', '—', '—', 'Da verificare'],
      ['IMU', '€ 1.600,00', '€ 800,00', '€ 800,00', '€ 0,00', 'In linea'],
      [
        'Imposta di registro e proroghe',
        '€ 67,00',
        '€ 134,00',
        '€ 0,00',
        '+ € 67,00',
        'Discrepanza',
      ],
      ['TARI', '€ 200,00', '€ 202,08', '€ 0,00', '+ € 2,08', 'Differenza confermata'],
      ['Condominio, quota proprietario', '€ 560,00', '€ 0,00', '€ 0,00', '—', 'Da verificare'],
    ]);
    // One shape for each meaning: other than expected is the half circle, not the triangle.
    expect([...outlet.querySelectorAll('tbody .state [role=img]')].map((s) => s.className)).toEqual(
      [
        'sign sign-todo',
        'sign sign-ok',
        'sign sign-partial',
        'sign sign-ok-soft',
        'sign sign-todo',
      ],
    );
    expect(outlet.querySelector('.taxes-who .muted')?.textContent).toBe(
      'Corte degli Olmi 2 e Via dei Tigli 4',
    );
    // Only the discrepancy still open is a warning: the confirmed one is not.
    expect(notices()).toEqual([discrepancyText(ELENA.rows[2] as TaxLine)]);
    // Read only, and nothing the core does not give.
    expect(outlet.querySelector('tfoot')).toBeNull();
    // The voce is the header of its row.
    expect([...outlet.querySelectorAll('tbody th')].map((th) => th.getAttribute('scope'))).toEqual([
      'row',
      'row',
      'row',
      'row',
      'row',
    ]);
    expect(outlet.querySelector('.page-head button, tbody button')).toBeNull();
    expect(outlet.querySelector('.page-note')?.textContent).toBe(
      'Differenza = pagato + ancora previsto − stima. Il pagato viene dall’estratto conto e da quello che hai segnato come pagato a mano, l’ancora previsto da Scadenze e pagamenti.',
    );
  });

  it('changes taxpayer without reading again, and says a negative difference in red', () => {
    const onTaxpayer = vi.fn();
    renderTaxes(outlet, ready({ onTaxpayer }));
    const radios = [...outlet.querySelectorAll<HTMLInputElement>('input[name=taxes-taxpayer]')];
    expect(radios.map((r) => [r.value, r.checked])).toEqual([
      ['Elena', true],
      ['Paolo', false],
    ]);
    radios[1]?.click();
    expect(onTaxpayer).toHaveBeenCalledWith('Paolo');
    expect(outlet.querySelector('caption')?.textContent).toBe('Tasse e stime di Paolo, 2026');
    expect(cells()).toEqual([
      ['IMU', '€ 600,00', '€ 298,00', '€ 239,00', '- € 63,00', 'Discrepanza'],
    ]);
    expect(outlet.querySelector('tbody .amount.negative')?.textContent).toBe('- € 63,00');
    expect(notices()).toEqual([
      'Per il 2026 non c’è ancora nessuna stima di inizio anno per Vicolo del Pozzo 7: senza stime Robin non può confrontare.',
      discrepancyText(PAOLO.rows[0] as TaxLine),
    ]);
  });

  it('opens on the taxpayer kept by the frame, and on the first when it is gone', () => {
    renderTaxes(outlet, ready({ taxpayer: 'Paolo' }));
    expect(outlet.querySelector('caption')?.textContent).toBe('Tasse e stime di Paolo, 2026');
    renderTaxes(outlet, ready({ taxpayer: 'Nessuno' }));
    expect(outlet.querySelector('caption')?.textContent).toBe('Tasse e stime di Elena, 2026');
  });

  it('the start-of-year warning is about the year of today only', () => {
    renderTaxes(outlet, ready({ year: '2025', taxpayer: 'Paolo' }));
    expect(notices()).toEqual([discrepancyText(PAOLO.rows[0] as TaxLine)]);
  });

  it('with one taxpayer there is nothing to choose', () => {
    renderTaxes(outlet, ready({ tables: [ELENA] }));
    expect(outlet.querySelector('.segmented')).toBeNull();
    expect(outlet.querySelector('.taxes-who strong')?.textContent).toBe('Elena');
  });

  it('asks the frame for another year, and takes the focus back on the choice', () => {
    const onYear = vi.fn();
    renderTaxes(outlet, ready({ focusYear: true, onYear }));
    const year = outlet.querySelector<HTMLSelectElement>('.page-head select');
    expect([year?.getAttribute('aria-label'), year?.value, document.activeElement]).toEqual([
      'Anno',
      '2026',
      year,
    ]);
    expect([...(year?.options ?? [])].map((o) => o.value)).toEqual(['2026', '2025']);
    if (year === null) throw new Error('no year');
    year.value = '2025';
    year.dispatchEvent(new Event('change'));
    expect(onYear).toHaveBeenCalledExactlyOnceWith('2025');
  });

  it('says when the group has no apartment, and shows loading and the error with Riprova', () => {
    renderTaxes(outlet, ready({ tables: [] }));
    expect(outlet.textContent).toContain('Nessun appartamento nel gruppo.');
    expect(outlet.querySelector('table')).toBeNull();
    renderTaxes(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    const onRetry = vi.fn();
    renderTaxes(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.getAttribute('aria-busy')).toBeNull();
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
