import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaxReason } from '@bollette/core';
import {
  assignedText,
  discrepancyText,
  lineDetail,
  renderTaxes,
  signed,
  stateReasons,
} from '../src/taxes';
import type { TaxActions, TaxesState } from '../src/taxes';
import type { TaxDebit, TaxLine, TaxpayerView } from '../src/taxes-data';
import { infoText } from './helpers/info';

// Amounts as plain numbers: the brand is of the core.
const line = (over: Record<string, unknown>): TaxLine =>
  ({
    voce: 'tari',
    state: 'in-linea',
    reasons: [],
    proposals: [],
    estimates: {},
    ...over,
  }) as unknown as TaxLine;
const ELENA: TaxpayerView = {
  taxpayer: 'Elena',
  apartments: [
    { id: 'demo-2', name: 'Corte degli Olmi 2' },
    { id: 'demo-1', name: 'Via dei Tigli 4' },
  ],
  noEstimates: false,
  canCopy: false,
  copyFrom: false,
  debits: [],
  rows: [
    line({
      voce: 'cedolare',
      state: 'da-verificare',
      reasons: ['missing-estimate', 'no-expected-source'],
      paid: 0,
      proposals: [
        { apartmentId: 'demo-1', apartment: 'Via dei Tigli 4', amount: 216000 },
        { apartmentId: 'demo-2', apartment: 'Corte degli Olmi 2', amount: 144000 },
      ],
    }),
    line({
      voce: 'imu',
      estimate: 160000,
      paid: 80000,
      expected: 80000,
      difference: 0,
      estimates: { 'demo-1': 100000, 'demo-2': 60000 },
    }),
    line({
      voce: 'registro',
      state: 'discrepanza',
      estimate: 6700,
      paid: 13400,
      expected: 0,
      difference: 6700,
      causes: ['estimate'],
    }),
    line({
      voce: 'tari',
      state: 'confermata',
      estimate: 20000,
      paid: 20104,
      expected: 0,
      difference: 104,
      causes: ['estimate'],
      note: 'Arrotondamento della TARI',
    }),
    line({
      voce: 'condominio',
      state: 'da-verificare',
      reasons: ['owner-share-to-check'],
      estimate: 56000,
      paid: 0,
      expected: 0,
    }),
  ],
};
const PAOLO: TaxpayerView = {
  taxpayer: 'Paolo',
  apartments: [{ id: 'demo-3', name: 'Vicolo del Pozzo 7' }],
  noEstimates: true,
  canCopy: true,
  copyFrom: true,
  debits: [],
  rows: [
    line({
      voce: 'imu',
      state: 'discrepanza',
      estimate: 60000,
      paid: 29800,
      expected: 23900,
      difference: -6300,
      annualDifference: -300,
      causes: ['estimate', 'annual-total'],
    }),
  ],
};
const done = { ok: true, text: 'Fatto.' };
const actions = (over: Partial<TaxActions> = {}): TaxActions => ({
  estimate: vi.fn(() => Promise.resolve(done)),
  copy: vi.fn(() => Promise.resolve(done)),
  confirm: vi.fn(() => Promise.resolve(done)),
  assign: vi.fn(() => Promise.resolve(done)),
  unassign: vi.fn(() => Promise.resolve(done)),
  exportFile: vi.fn(() => Promise.resolve(done)),
  toast: vi.fn(),
  reload: vi.fn(),
  ...over,
});
const ready = (over: Record<string, unknown> = {}): TaxesState =>
  ({
    actions: actions(),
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
        ? (td.querySelector('[role=img], button')?.getAttribute('aria-label') ?? '')
        : td.classList.contains('voce')
          ? (td.querySelector('.list-title-plain')?.textContent ?? '')
          : td.querySelector('.row-menu') !== null
            ? // Choice 8: the actions of a voce are in its «⋯».
              [...td.querySelectorAll('.row-menu-item')].map((b) => b.textContent).join(' · ')
            : td.textContent,
    ),
  );
/** An item of the «⋯» of a voce (choice 8). */
const item = (voce: string, label: string) =>
  [
    ...(outlet
      .querySelector(`button[aria-label="Azioni: ${voce}"]`)
      ?.closest('.row-menu')
      ?.querySelectorAll<HTMLButtonElement>('.row-menu-item') ?? []),
  ].find((b) => b.textContent === label);
const notices = () => [...outlet.querySelectorAll('.taxes-notice p')].map((n) => n.textContent);
const button = (text: string) =>
  [...outlet.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text);
const type = (id: string, value: string) => {
  const input = outlet.querySelector<HTMLInputElement>(`#${id}`);
  if (input === null) throw new Error(`no ${id}`);
  input.value = value;
};
const submit = () =>
  outlet.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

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
      'owner-share-to-check',
    ];
    const said = reasons.map((r) => stateReasons(line({ reasons: [r] }))[0] ?? '');
    // R543: the reasons are no longer under the name of the voce.
    expect(reasons.every((r) => lineDetail(line({ reasons: [r] })).length === 0)).toBe(true);
    expect(new Set(said).size).toBe(reasons.length);
    expect(said.every((text) => text.length > 10 && !text.includes('undefined'))).toBe(true);
    // Several reasons on a row: all of them, one per line, in the order of the core.
    expect(stateReasons(ELENA.rows[0] as TaxLine)).toEqual([
      'manca la stima di inizio anno di almeno un appartamento',
      'nessuna scadenza con questo anno in Scadenze e pagamenti',
    ]);
    expect(lineDetail(ELENA.rows[0] as TaxLine)).toEqual([
      // What the contracts suggest: beside, never in the column of the estimate.
      'stima proposta dai contratti, da confermare: Via dei Tigli 4 € 2.160,00 e Corte degli Olmi 2 € 1.440,00',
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
    // Section 42, 4 December 2026: decided, never «not decided yet».
    expect(said[12]).toBe('l’importo della quota del proprietario resta sempre da verificare');
    // A confirmed difference shows its note under the name (plan 84, #55; «Nota: …» since R543).
    expect(stateReasons(ELENA.rows[3] as TaxLine)).toEqual([]);
    expect(lineDetail(ELENA.rows[3] as TaxLine)).toEqual(['Nota: Arrotondamento della TARI']);
  });

  it('says what a discrepancy is, above or under the estimate', () => {
    expect(discrepancyText(ELENA.rows[2] as TaxLine)).toBe(
      'Imposta di registro e proroghe: stima € 67,00, pagato € 134,00: € 67,00 più della stima. Va bene così, o c’è da cambiare qualcosa?',
    );
    expect(discrepancyText(PAOLO.rows[0] as TaxLine)).toBe(
      'IMU: stima € 600,00, pagato € 298,00, ancora previsto € 239,00: € 63,00 meno della stima; gli F24 dell’anno sono € 3,00 meno del totale annuo atteso. Va bene così, o c’è da cambiare qualcosa?',
    );
    // The state can come from the IMU annual check alone: only the comparisons the core says are
    // above the threshold are said, a small difference under it is not (plan 84, #53).
    expect(
      discrepancyText(
        line({
          voce: 'imu',
          state: 'discrepanza',
          difference: 5,
          annualDifference: 3000,
          causes: ['annual-total'],
        }),
      ),
    ).toBe(
      'IMU: gli F24 dell’anno sono € 30,00 più del totale annuo atteso. Va bene così, o c’è da cambiare qualcosa?',
    );
  });

  it('draws the «Totale» row with the missing amounts, only when the view has totals', () => {
    const t = (amount: number, missing: number) => ({ amount, missing });
    const totals = {
      estimate: t(130000, 1),
      paid: t(70000, 1),
      expected: t(60000, 1),
      difference: t(-20000, 1),
    };
    renderTaxes(outlet, ready({ tables: [{ ...ELENA, totals }] }));
    const cells = [...outlet.querySelectorAll('tfoot td, tfoot th')].map((c) => c.textContent);
    expect(cells[0]).toBe('Totale');
    expect(cells.slice(1, 5)).toEqual([
      '€ 1.300,00manca 1 importo',
      '€ 700,00manca 1 importo',
      '€ 600,00manca 1 importo',
      '- € 200,00manca 1 importo',
    ]);
    expect(outlet.querySelector('tfoot .negative')).not.toBeNull();
    const none = { amount: 0, missing: 5 };
    renderTaxes(outlet, ready({ tables: [{ ...ELENA, totals: { ...totals, estimate: none } }] }));
    expect(outlet.querySelector('tfoot td:nth-child(2)')?.textContent).toBe('—mancano 5 importi');
    renderTaxes(outlet, ready());
    expect(outlet.querySelector('tfoot')).toBeNull();
  });

  it('says under the estimate where it comes from, and nothing without estimate (#52)', () => {
    const label = (source: string, over: Record<string, unknown> = {}) => {
      renderTaxes(
        outlet,
        ready({
          tables: [{ ...ELENA, rows: [line({ voce: 'tari', estimate: 100, source, ...over })] }],
        }),
      );
      return outlet.querySelector('tbody td.num .list-detail')?.textContent;
    };
    expect(label('typed')).toBe('stima tua');
    expect(label('copied')).toBe('copiata dal 2025');
    expect(label('mixed')).toBe('in parte copiata dal 2025');
    expect(label('copied', { estimate: undefined })).toBeUndefined();
    expect(label('x', { source: undefined })).toBeUndefined();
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
      'Azione',
    ]);
    expect(cells()).toEqual([
      // No estimate: to type; nothing expected is known, nor a difference.
      ['Cedolare secca', 'da inserire', '€ 0,00', '—', '—', 'Da verificare', 'Stima'],
      ['IMU', '€ 1.600,00', '€ 800,00', '€ 800,00', '€ 0,00', 'In linea', 'Stima'],
      [
        'Imposta di registro e proroghe',
        '€ 67,00',
        '€ 134,00',
        '€ 0,00',
        '+ € 67,00',
        'Discrepanza',
        'Stima',
      ],
      [
        'TARI',
        '€ 200,00',
        '€ 201,04',
        '€ 0,00',
        '+ € 1,04',
        'Differenza confermata',
        'Stima · Cambia la nota',
      ],
      [
        'Condominio, quota proprietario',
        '€ 560,00',
        '€ 0,00',
        '€ 0,00',
        '—',
        'Da verificare',
        'Stima',
      ],
    ]);
    // One shape for each meaning: other than expected is the half circle, not the triangle.
    expect([...outlet.querySelectorAll('tbody .state .sign')].map((s) => s.className)).toEqual([
      'sign sign-todo',
      'sign sign-ok',
      'sign sign-partial',
      'sign sign-ok-soft',
      'sign sign-todo',
    ]);
    expect(outlet.querySelector('.taxes-who .muted')?.textContent).toBe(
      'Corte degli Olmi 2 e Via dei Tigli 4',
    );
    // R543: why a voce is to verify is told by its state sign, a button named by the state,
    // on hover and on focus; under the name stay only amounts and actions.
    const first = outlet.querySelector<HTMLElement>('tbody tr') ?? outlet;
    const why = first.querySelector<HTMLButtonElement>('.state button.info-button');
    expect(why?.getAttribute('aria-label')).toBe('Da verificare');
    expect(why?.querySelector('.sign-todo')?.getAttribute('aria-hidden')).toBe('true');
    expect(why?.querySelector('.sign-todo')?.getAttribute('title')).toBeNull();
    expect(infoText(first, 'Da verificare')).toBe(
      'manca la stima di inizio anno di almeno un appartamento\nnessuna scadenza con questo anno in Scadenze e pagamenti',
    );
    expect([...first.querySelectorAll('.voce .list-detail')].map((d) => d.textContent)).toEqual([
      'stima proposta dai contratti, da confermare: Via dei Tigli 4 € 2.160,00 e Corte degli Olmi 2 € 1.440,00',
    ]);
    // A state with nothing to explain stays a plain sign.
    expect(outlet.querySelectorAll('tbody tr')[1]?.querySelector('.state button')).toBeNull();
    // A confirmed difference keeps its plain sign: its note is in sight under the name.
    const confirmed = outlet.querySelectorAll('tbody tr')[3];
    expect(confirmed?.querySelector('.state button')).toBeNull();
    expect(confirmed?.querySelector('.voce .list-detail')?.textContent).toBe(
      'Nota: Arrotondamento della TARI',
    );
    // Only the discrepancy still open is a warning: the confirmed one is not.
    expect(notices()).toEqual([discrepancyText(ELENA.rows[2] as TaxLine)]);
    // Nothing the core does not give.
    expect(outlet.querySelector('tfoot')).toBeNull();
    // The voce is the header of its row.
    expect([...outlet.querySelectorAll('tbody th')].map((th) => th.getAttribute('scope'))).toEqual([
      'row',
      'row',
      'row',
      'row',
      'row',
    ]);
    // How the difference is made is in the «i» of its column (R542).
    expect(outlet.querySelector('.page-note')).toBeNull();
    const difference = [...outlet.querySelectorAll('thead th')].find((th) =>
      th.textContent?.startsWith('Differenza'),
    );
    expect(
      difference === undefined ? undefined : infoText(difference, 'Informazioni su Differenza'),
    ).toBe(
      'Differenza = pagato + ancora previsto − stima. Il pagato viene dall’estratto conto e da quello che hai segnato come pagato a mano, l’ancora previsto da Scadenze e pagamenti.',
    );
    expect(infoText(outlet, 'Informazioni su Tasse e stime')).toBe(
      'La stima di inizio anno contro quanto hai pagato e quanto è ancora previsto, per contribuente.',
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
      ['IMU', '€ 600,00', '€ 298,00', '€ 239,00', '- € 63,00', 'Discrepanza', 'Stima'],
    ]);
    expect(outlet.querySelector('tbody .amount.negative')?.textContent).toBe('- € 63,00');
    expect(notices()).toEqual([
      'Per il 2026 non c’è ancora nessuna stima di inizio anno per Vicolo del Pozzo 7: senza stime Robin non può confrontare.',
      discrepancyText(PAOLO.rows[0] as TaxLine),
    ]);
    // R518: the IMU annual total is changed where it is written, in «Scadenze e pagamenti».
    const imu = [...outlet.querySelectorAll<HTMLAnchorElement>('.taxes-notice a')];
    expect(imu.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Cambia l’IMU dell’anno', '#/scadenze'],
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

  // --- The writes (plan 50) -----------------------------------------------------------------------
  it('«Stima»: a field for each apartment, and only what changes is written', async () => {
    const act = actions();
    renderTaxes(outlet, ready({ actions: act }));
    const imu = item('IMU', 'Stima');
    imu?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe(
      'Stima di inizio anno: IMU, 2026',
    );
    expect(
      infoText(
        outlet.querySelector('[role=dialog]') ?? outlet,
        'Informazioni su Stima di inizio anno: IMU, 2026',
      ),
    ).toBe(
      'Quanto pensi di pagare nell’anno per questa voce, appartamento per appartamento: Robin lo confronta con quanto hai pagato e quanto è ancora previsto. Per confrontare la voce serve la stima di ogni appartamento; zero è una stima.',
    );
    expect(document.activeElement).toBe(outlet.querySelector('[role=dialog] h2'));
    // The estimate each apartment has.
    expect(
      [...outlet.querySelectorAll<HTMLInputElement>('[role=dialog] input')].map((i) => [
        outlet.querySelector(`label[for=${i.id}]`)?.textContent,
        i.value,
      ]),
    ).toEqual([
      ['Corte degli Olmi 2', '600,00'],
      ['Via dei Tigli 4', '1.000,00'],
    ]);
    // Emptied: taken away (plan 63).
    type('stima-0', '');
    submit();
    expect(act.estimate).toHaveBeenCalledExactlyOnceWith('imu', [
      { apartmentId: 'demo-2', apartment: 'Corte degli Olmi 2' },
    ]);
    await settled();
    vi.mocked(act.estimate).mockClear();
    vi.mocked(act.reload).mockClear();
    // Zero is an estimate; the other field is as it was: not written.
    type('stima-0', '0');
    submit();
    expect(act.estimate).toHaveBeenCalledExactlyOnceWith('imu', [
      { apartmentId: 'demo-2', apartment: 'Corte degli Olmi 2', amount: 0 },
    ]);
    await settled();
    expect(act.toast).toHaveBeenCalledWith('Fatto.');
    expect(act.reload).toHaveBeenCalledOnce();
  });

  it('«Stima» without estimates: empty stays without, and the contracts only suggest', () => {
    const act = actions();
    renderTaxes(outlet, ready({ actions: act }));
    item('Cedolare secca', 'Stima')?.click();
    expect(
      [...outlet.querySelectorAll<HTMLInputElement>('[role=dialog] input')].map((i) => i.value),
    ).toEqual(['', '']);
    expect(outlet.querySelector('#stima-1-aiuto')?.textContent).toBe(
      'Vuoto: nessuna stima per questo appartamento. I contratti propongono € 2.160,00: scrivilo tu, se ti torna.',
    );
    // No required field: no line about «*».
    expect(outlet.querySelector('[role=dialog]')?.textContent).not.toContain('obbligatorio');
    type('stima-1', '2.160,00');
    submit();
    expect(act.estimate).toHaveBeenCalledExactlyOnceWith('cedolare', [
      { apartmentId: 'demo-1', apartment: 'Via dei Tigli 4', amount: 216000 },
    ]);
    // Not while the write runs (audit M14).
    const dialog = outlet.querySelector('[role=dialog]');
    dialog?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(outlet.querySelector('[role=dialog]')).toBe(dialog);
    // Otherwise Esc closes, and the keyboard goes back to the button of the row.
    renderTaxes(outlet, ready({ actions: act }));
    item('Cedolare secca', 'Stima')?.click();
    outlet
      .querySelector('[role=dialog]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(outlet.querySelector('[role=dialog]')).toBeNull();
    // The «⋯» of the row.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Azioni: Cedolare secca');
  });

  it('«Va bene così» asks for a note, on the open discrepancy only', () => {
    const act = actions();
    renderTaxes(outlet, ready({ actions: act }));
    // One discrepancy for Elena: «Va bene così» or «Cambia la stima»; the confirmed row has none.
    expect(
      [...outlet.querySelectorAll('.taxes-notice button')].map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Va bene così: Imposta di registro e proroghe',
      'Cambia la stima: Imposta di registro e proroghe',
    ]);
    button('Cambia la stima')?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toContain(
      'Imposta di registro e proroghe',
    );
    button('Va bene così')?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe(
      'Conferma la differenza: Imposta di registro e proroghe, 2026',
    );
    // A warning's panel opens above the table, by its button (audit M4).
    const table = outlet.querySelector('.taxes-table');
    expect(
      (outlet.querySelector('[role=dialog]')?.compareDocumentPosition(table as Node) ?? 0) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // What confirming does stays in sight; the rest is in the «i» (R542).
    const confirm = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(confirm.querySelector(':scope > .field-help')?.textContent).toBe(
      'Dici che questa differenza la conosci: la riga diventa «Differenza confermata» e l’avviso sparisce.',
    );
    expect(
      infoText(
        confirm,
        'Informazioni su Conferma la differenza: Imposta di registro e proroghe, 2026',
      ),
    ).toBe('Se la differenza cambia, Robin avvisa di nuovo.');
    submit();
    expect(act.confirm).not.toHaveBeenCalled();
    expect(outlet.querySelector('#conferma-nota-errore')?.textContent).toBe('Scrivi una nota.');
    type('conferma-nota', '  Due registrazioni nell’anno.  ');
    submit();
    expect(act.confirm).toHaveBeenCalledExactlyOnceWith(
      'demo-2',
      'registro',
      'Due registrazioni nell’anno.',
    );
    // «Cambia la nota» of the confirmed row: the same write, from the note there is (#55).
    renderTaxes(outlet, ready({ actions: act }));
    // Choice 8: in the «⋯» of the row, no link under the name (R604).
    expect(outlet.querySelectorAll('tbody th button')).toHaveLength(0);
    // The pencil only on «Stima», the value that is edited (R604).
    expect(item('TARI', 'Stima')?.querySelector('.icon-pencil')).not.toBeNull();
    expect(item('TARI', 'Cambia la nota')?.querySelector('.icon')).toBeNull();
    item('TARI', 'Cambia la nota')?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe(
      'Cambia la nota: TARI, 2026',
    );
    expect(
      infoText(
        outlet.querySelector('[role=dialog]') ?? outlet,
        'Informazioni su Cambia la nota: TARI, 2026',
      ),
    ).toBe('La nota resta con la conferma della differenza.');
    expect(outlet.querySelector<HTMLInputElement>('#conferma-nota')?.value).toBe(
      'Arrotondamento della TARI',
    );
    type('conferma-nota', 'Commissione della banca.');
    submit();
    expect(act.confirm).toHaveBeenLastCalledWith(
      'demo-2',
      'tari',
      'Commissione della banca.',
      true,
    );
    // Another taxpayer: the panel of the first one is gone.
    outlet.querySelectorAll<HTMLInputElement>('input[name=taxes-taxpayer]')[1]?.click();
    expect(outlet.querySelector('[role=dialog]')).toBeNull();
  });

  it('«Copia le stime» only when the core says the year before has some', async () => {
    const act = actions({ copy: vi.fn(() => Promise.resolve({ ok: false, text: 'No.' })) });
    renderTaxes(outlet, ready({ actions: act, taxpayer: 'Paolo' }));
    const copy = button('Copia le stime del 2025');
    copy?.click();
    expect(copy?.disabled).toBe(true);
    expect(act.copy).toHaveBeenCalledExactlyOnceWith(PAOLO.apartments);
    await settled();
    // Refused: said, nothing read again, the button is back.
    expect(copy?.disabled).toBe(false);
    expect(act.toast).toHaveBeenCalledWith('No.');
    expect(act.reload).not.toHaveBeenCalled();
    // Copied: said, and the page is read again.
    const fine = actions();
    renderTaxes(outlet, ready({ actions: fine, taxpayer: 'Paolo' }));
    button('Copia le stime del 2025')?.click();
    await settled();
    expect(fine.reload).toHaveBeenCalledOnce();
    renderTaxes(
      outlet,
      ready({ taxpayer: 'Paolo', tables: [ELENA, { ...PAOLO, canCopy: false }] }),
    );
    expect(button('Copia le stime del 2025')).toBeUndefined();
    expect(notices()[0]).toContain('nessuna stima di inizio anno');
  });

  it('copies the year before also over estimates there, after a «yes» naming them (R518)', async () => {
    const asks = { ok: false, text: 'x', replaces: ['Corte degli Olmi 2'] };
    const act = actions({
      copy: vi.fn((_a: unknown, replace?: boolean) =>
        Promise.resolve(replace === true ? done : asks),
      ),
    });
    renderTaxes(outlet, ready({ actions: act, tables: [{ ...ELENA, copyFrom: true }, PAOLO] }));
    // Not a warning: a plain button, the estimates of the year are there.
    expect(notices().some((n) => n?.includes('nessuna stima') === true)).toBe(false);
    button('Copia le stime del 2025')?.click();
    await settled();
    expect(act.toast).not.toHaveBeenCalled();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe('Copia le stime del 2025');
    expect(outlet.querySelector('[role=dialog] p')?.textContent).toContain(
      'Corte degli Olmi 2 ha già delle stime nel 2026: le stime del 2025 prendono il loro posto.',
    );
    button('Copia e sostituisci')?.click();
    await settled();
    expect(act.copy).toHaveBeenLastCalledWith(ELENA.apartments, true);
    expect(act.toast).toHaveBeenCalledWith('Fatto.');
    expect(act.reload).toHaveBeenCalledOnce();
    // Nothing in the year before: no button.
    renderTaxes(outlet, ready());
    expect(button('Copia le stime del 2025')).toBeUndefined();
  });

  it('«Esporta per il commercialista» says where the file went, or that it failed', async () => {
    const act = actions({ exportFile: vi.fn(() => Promise.reject(new Error('disk'))) });
    renderTaxes(outlet, ready({ actions: act }));
    const go = button('Esporta per il commercialista');
    expect(go?.className).toBe('btn btn-primary');
    go?.click();
    await settled();
    expect(act.toast).toHaveBeenCalledWith('Non è stato possibile: riprova.');
    expect(go?.disabled).toBe(false);
    // A file is no data: written, the page is not read again and an open panel stays.
    const fine = actions();
    renderTaxes(outlet, ready({ actions: fine }));
    item('IMU', 'Stima')?.click();
    button('Esporta per il commercialista')?.click();
    await settled();
    expect(fine.toast).toHaveBeenCalledWith('Fatto.');
    expect(fine.reload).not.toHaveBeenCalled();
    expect(outlet.querySelector('[role=dialog]')).not.toBeNull();
  });

  it('after a write the keyboard goes back to the title', () => {
    renderTaxes(outlet, ready({ focusTitle: true }));
    expect(document.activeElement).toBe(outlet.querySelector('h1'));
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

  // --- The «Tasse» debits (plan 53) ---------------------------------------------------------------
  const debit = (over: Record<string, unknown> = {}): TaxDebit =>
    ({
      transactionId: 'tx-1',
      date: '2026-06-16',
      amount: 30000,
      apartment: 'Via dei Tigli 4',
      description: 'DELEGA F24',
      imu: false,
      f24: false,
      parts: [],
      shares: [],
      stale: false,
      gone: false,
      ...over,
    }) as unknown as TaxDebit;
  const withDebits = (debits: TaxDebit[], act = actions()) =>
    renderTaxes(outlet, ready({ actions: act, tables: [{ ...ELENA, debits }, PAOLO] }));
  const debitCells = () =>
    [...outlet.querySelectorAll('.taxes-debits-table tbody tr')].map((tr) =>
      [...tr.querySelectorAll('td')].map((td) => td.textContent),
    );

  it('says what a debit is assigned to', () => {
    const part = { voce: 'cedolare', year: '2025', amount: 20000 };
    expect(
      [
        debit(),
        debit({ imu: true }),
        debit({ parts: [part, { voce: 'registro', year: '2026', amount: 10000 }] }),
        debit({ imu: true, parts: [part] }),
        debit({ parts: [part], stale: true }),
        debit({ other: 'bollo' }),
      ].map(assignedText),
    ).toEqual([
      'da assegnare',
      'rata IMU',
      'Cedolare secca 2025 € 200,00, Imposta di registro e proroghe 2026 € 100,00',
      'rata IMU, Cedolare secca 2025 € 200,00',
      'Cedolare secca 2025 € 200,00 (non più valida)',
      'altro: bollo',
    ]);
  });

  it('lists the «Tasse» debits of the taxpayer under the table, and nothing without any', () => {
    renderTaxes(outlet, ready());
    expect(outlet.querySelector('.taxes-debits')).toBeNull();
    withDebits([
      debit(),
      debit({
        transactionId: 'tx-2',
        description: '',
        parts: [{ voce: 'cedolare', year: '2026', amount: 30000 }],
      }),
      debit({
        transactionId: 'tx-3',
        gone: true,
        stale: true,
        parts: [{ voce: 'registro', year: '2026', amount: 30000 }],
      }),
    ]);
    expect(outlet.querySelector('.taxes-debits h2')?.textContent).toBe('Uscite «Tasse» del 2026');
    expect(debitCells()).toEqual([
      ['16/06/2026', 'DELEGA F24Via dei Tigli 4', '€ 300,00', 'da assegnare', 'Assegna'],
      ['16/06/2026', 'UscitaVia dei Tigli 4', '€ 300,00', 'Cedolare secca 2026 € 300,00', 'Cambia'],
      // Nothing can be written on it.
      [
        '16/06/2026',
        'DELEGA F24Via dei Tigli 4',
        '€ 300,00',
        'Imposta di registro e proroghe 2026 € 300,00 (non più valida)',
        'non si può più assegnare',
      ],
    ]);
    expect(button('Assegna')?.getAttribute('aria-label')).toBe(
      'Assegna: uscita del 16/06/2026, € 300,00, DELEGA F24, Via dei Tigli 4',
    );
    // The other taxpayer has none.
    outlet.querySelectorAll<HTMLInputElement>('input[name=taxes-taxpayer]')[1]?.click();
    expect(outlet.querySelector('.taxes-debits')).toBeNull();
  });

  describe('«Cambia appartamento» (#63, R540)', () => {
    const reassign = () => ({
      preview: vi.fn((_debit: TaxDebit, apartmentId: string) =>
        Promise.resolve({
          ok: true as const,
          lines:
            apartmentId === 'demo-3'
              ? [
                  'Saldo tra conti: Vicolo del Pozzo 7 deve € 300,00 a Via dei Tigli 4 (prima € 0,00).',
                ]
              : ['L’F24 passa nelle tasse di Corte degli Olmi 2.'],
        }),
      ),
      run: vi.fn(() => Promise.resolve({ ok: true, text: 'Passato.', undo: ['op-1'] })),
    });
    const own = { f24: true, apartmentId: 'demo-1' };

    it('is a second button only on an F24 with no rate and no parts', () => {
      const part = [{ voce: 'cedolare', year: '2026', amount: 30000 }];
      withDebits(
        [
          debit(own),
          debit({ ...own, transactionId: 'tx-2', imu: true, f24: false }),
          debit({ ...own, transactionId: 'tx-3', parts: part }),
          debit({ ...own, transactionId: 'tx-4', other: 'bollo' }),
          debit({ transactionId: 'tx-5' }),
          // Final review M3: an F24 already on an IMU rate.
          debit({ ...own, transactionId: 'tx-6', imu: true }),
        ],
        actions({ reassign: reassign() }),
      );
      expect(
        [...outlet.querySelectorAll('.taxes-debits-table tbody tr')].map((tr) =>
          [...tr.querySelectorAll('button')].map((b) => b.textContent),
        ),
      ).toEqual([
        // Two actions: in the «⋯» of the row (audit M5).
        ['⋯', 'Assegna', 'Cambia appartamento'],
        ['Dividi'],
        ['Cambia'],
        ['Cambia'],
        ['Assegna'],
        ['Dividi'],
      ]);
    });

    it('reads «Che cosa cambia» again at each choice, and sends the choice', async () => {
      const re = reassign();
      const act = actions({ reassign: re });
      const one = debit(own);
      withDebits([one], act);
      button('Cambia appartamento')?.click();
      const dialog = outlet.querySelector('[role=dialog]');
      expect(dialog?.querySelector('h2')?.textContent).toBe(
        'Cambia appartamento all’F24 del 16/06/2026, € 300,00',
      );
      // Where the F24 goes stays in sight; the rest is in the «i» (R542).
      expect(dialog?.querySelector(':scope > .field-help')?.textContent).toBe(
        'L’F24 passa nelle tasse dell’altro appartamento e il saldo tra conti si ricalcola.',
      );
      expect(
        infoText(
          dialog ?? outlet,
          'Informazioni su Cambia appartamento all’F24 del 16/06/2026, € 300,00',
        ),
      ).toBe('Robin lo dice qui sotto prima di scrivere.');
      const choice = outlet.querySelector<HTMLSelectElement>('#f24-appartamento');
      // The apartment it is of is no choice; the others of every taxpayer are.
      expect([...(choice?.options ?? [])].map((o) => o.value)).toEqual(['', 'demo-2', 'demo-3']);
      expect(dialog?.textContent).toContain('Che cosa cambia');
      // Nothing chosen: nothing sent.
      submit();
      expect(re.run).not.toHaveBeenCalled();
      expect(outlet.querySelector('#f24-appartamento-errore')?.textContent).toBe(
        'Scegli l’appartamento.',
      );
      const said = () => outlet.querySelector('.f24-changes')?.textContent;
      for (const [id, text] of [
        [
          'demo-3',
          'Saldo tra conti: Vicolo del Pozzo 7 deve € 300,00 a Via dei Tigli 4 (prima € 0,00).',
        ],
        ['demo-2', 'L’F24 passa nelle tasse di Corte degli Olmi 2.'],
      ] as const) {
        if (choice === null) throw new Error('no choice');
        choice.value = id;
        choice.dispatchEvent(new Event('change'));
        await settled();
        expect(said()).toBe(text);
      }
      expect(re.preview).toHaveBeenLastCalledWith(one, 'demo-2');
      submit();
      await settled();
      expect(re.run).toHaveBeenCalledExactlyOnceWith(one, 'demo-2');
      expect(act.toast).toHaveBeenCalledWith('Passato.', ['op-1']);
      expect(act.reload).toHaveBeenCalled();
    });

    it('says a refusal of the preview, and does not send what was refused', async () => {
      const re = reassign();
      re.preview.mockResolvedValue({
        ok: false as never,
        text: 'Tolto prima dalla rata.',
      } as never);
      withDebits([debit(own)], actions({ reassign: re }));
      button('Cambia appartamento')?.click();
      const choice = outlet.querySelector<HTMLSelectElement>('#f24-appartamento');
      if (choice === null) throw new Error('no choice');
      choice.value = 'demo-2';
      choice.dispatchEvent(new Event('change'));
      await settled();
      expect(outlet.querySelector('.f24-changes')?.textContent).toBe('Tolto prima dalla rata.');
    });
  });

  it('«Assegna» asks voce and year, proposes nothing, and sends the parts', () => {
    const act = actions();
    const one = debit();
    withDebits([one], act);
    button('Assegna')?.click();
    const dialog = outlet.querySelector('[role=dialog]');
    expect(dialog?.querySelector('h2')?.textContent).toBe(
      'Assegna l’uscita del 16/06/2026, € 300,00',
    );
    expect(dialog?.textContent).toContain('insieme devono fare € 300,00');
    expect(dialog?.textContent).not.toContain('Se questo F24 paga anche l’IMU');
    const value = (id: string) => outlet.querySelector<HTMLInputElement>(`#${id}`)?.value;
    // Nothing chosen for the person (R453, 19).
    expect([value('parte-1-voce'), value('parte-1-anno'), value('parte-1-importo')]).toEqual([
      '',
      '',
      '',
    ]);
    submit();
    expect(act.assign).not.toHaveBeenCalled();
    expect(outlet.querySelector('#parte-1-voce-errore')?.textContent).toBe('Scegli la voce.');
    expect(outlet.querySelector('#parte-1-anno-errore')?.textContent).toBe(
      'Scrivi l’anno, come 2026.',
    );
    type('parte-1-voce', 'cedolare');
    type('parte-1-anno', '2025');
    type('parte-1-importo', '200,00');
    // A second part, empty amount: nothing is split for the person.
    button('Aggiungi una parte')?.click();
    expect(value('parte-2-importo')).toBe('');
    expect(button('Togli l’ultima parte')?.disabled).toBe(false);
    submit();
    expect(act.assign).not.toHaveBeenCalled();
    type('parte-2-voce', 'registro');
    type('parte-2-anno', '2026');
    type('parte-2-importo', '100,00');
    // A third one added and taken away is not sent.
    button('Aggiungi una parte')?.click();
    button('Togli l’ultima parte')?.click();
    expect(outlet.querySelector('#parte-3-voce')).toBeNull();
    submit();
    expect(act.assign).toHaveBeenCalledExactlyOnceWith(
      one,
      [
        { voce: 'cedolare', year: '2025', amount: 20000 },
        { voce: 'registro', year: '2026', amount: 10000 },
      ],
      {},
    );
  });

  it('asks whose the non-IMU part of an F24 is, adding up to the parts', () => {
    const act = actions();
    const one = debit({ imu: true });
    withDebits([one], act);
    button('Dividi')?.click();
    type('parte-1-voce', 'registro');
    type('parte-1-anno', '2026');
    type('parte-1-importo', '100,00');
    type('quota-1', '60,00');
    submit();
    expect(act.assign).not.toHaveBeenCalled();
    expect(outlet.querySelector('.tax-parts-body > [role=alert]')?.textContent).toContain(
      '€ 100,00',
    );
    type('quota-2', '40,00');
    submit();
    expect(act.assign).toHaveBeenCalledExactlyOnceWith(
      one,
      [{ voce: 'registro', year: '2026', amount: 10000 }],
      {
        shares: ELENA.apartments.map((a, i) => ({ apartmentId: a.id, amount: [6000, 4000][i] })),
      },
    );
  });

  it('«Altro» asks what the debit pays, and sends no part', () => {
    const act = actions();
    const one = debit({ other: 'bollo' });
    withDebits([one, debit({ transactionId: 'tx-2', imu: true })], act);
    expect(outlet.querySelector('.taxes-debits')?.textContent).not.toContain('da assegnare');
    button('Cambia')?.click();
    expect(outlet.querySelector<HTMLElement>('.tax-parts-body')?.hidden).toBe(true);
    expect(button('Togli l’assegnazione')).toBeDefined();
    type('uscita-motivo', '  ');
    submit();
    expect(act.assign).not.toHaveBeenCalled();
    expect(outlet.querySelector('#uscita-motivo-errore')?.textContent).toBe(
      'Scrivi che cosa paga.',
    );
    type('uscita-motivo', ' diritti ');
    submit();
    expect(act.assign).toHaveBeenCalledExactlyOnceWith(one, [], { other: 'diritti' });
    // Not for an F24 that pays an IMU rate.
    button('Dividi')?.click();
    expect(outlet.querySelector('#uscita-paga')).toBeNull();
  });

  it('«Cambia» shows the parts written; an F24 on a rate starts from no amount', () => {
    const split = debit({
      parts: [
        { voce: 'cedolare', year: '2025', amount: 20000 },
        { voce: 'registro', year: '2026', amount: 10000 },
      ],
    });
    withDebits([split, debit({ transactionId: 'tx-2', imu: true }), debit({ f24: true })]);
    const value = (id: string) => outlet.querySelector<HTMLInputElement>(`#${id}`)?.value;
    button('Cambia')?.click();
    expect(
      ['parte-1-voce', 'parte-1-anno', 'parte-1-importo', 'parte-2-voce', 'parte-2-anno'].map(
        value,
      ),
    ).toEqual(['cedolare', '2025', '200,00', 'registro', '2026']);
    expect(outlet.querySelector('[role=dialog]')?.textContent).toContain(
      '«Salva» mette la scelta al posto di quella di prima.',
    );
    button('Dividi')?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe(
      'Dividi l’F24 del 16/06/2026, € 300,00',
    );
    expect(value('parte-1-importo')).toBe('');
    expect(outlet.querySelector('[role=dialog]')?.textContent).toContain(
      'insieme devono fare meno di € 300,00. Il resto è la rata: Robin lo confronta di nuovo con il suo importo atteso',
    );
    button('Assegna')?.click();
    expect(outlet.querySelector('[role=dialog]')?.textContent).toContain(
      'Se questo F24 paga anche l’IMU, assegnalo prima alla sua rata in «Scadenze e pagamenti»',
    );
    // One panel at a time: the one of a voce closes the one of a debit, and the other way.
    button('Stima')?.click();
    expect(
      [...outlet.querySelectorAll('[role=dialog] h2')].map((h) => h.textContent?.slice(0, 5)),
    ).toEqual(['Stima']);
    button('Assegna')?.click();
    expect(
      [...outlet.querySelectorAll('[role=dialog] h2')].map((h) => h.textContent?.slice(0, 7)),
    ).toEqual(['Assegna']);
    // Only a debit to assign keeps the voci to verify: said then, not for a rate or parts.
    const intro = () => outlet.querySelector('.taxes-debits > p.muted')?.textContent;
    expect(intro()).toContain('restano «da verificare»');
    withDebits([split, debit({ imu: true })]);
    expect(intro()).toBeUndefined();
    // What the list is, in the «i» of its title (audit M2).
    expect(infoText(outlet, 'Informazioni su Uscite «Tasse» del 2026')).toBe(
      'Le uscite «Tasse» di questi appartamenti, e quelle con parti assegnate.',
    );
    // An F24 with parts cannot go on a rate until they are taken back: said so.
    withDebits([debit({ f24: true, parts: split.parts })]);
    button('Cambia')?.click();
    const text = outlet.querySelector('[role=dialog]')?.textContent;
    expect(text).toContain('prima togli l’assegnazione');
    // The warning on the IMU stays in sight (R542); how a part is counted is in the «i» (H7).
    expect(outlet.querySelector('[role=dialog] > .field-help')?.textContent).toContain(
      'prima togli l’assegnazione',
    );
    // How a part is counted is in the «i», not under the title (audit H7).
    expect(outlet.querySelector('[role=dialog] > .field-help')?.textContent).not.toContain(
      'Pagato finora',
    );
    const take = button('Togli l’assegnazione');
    expect(take).toBeDefined();
    expect(text).not.toContain('assegnalo prima');
    // «Togli l'ultima parte»: the focus never stays on what is gone or turned off.
    document.body.append(outlet);
    const add = button('Aggiungi una parte');
    const remove = button('Togli l’ultima parte');
    add?.click();
    outlet.querySelector<HTMLElement>('#parte-3-importo')?.focus();
    remove?.click();
    expect(document.activeElement).toBe(add);
    // A focus in a part that stays is left there.
    const first = outlet.querySelector<HTMLElement>('#parte-1-importo');
    first?.focus();
    remove?.click();
    expect(document.activeElement).toBe(first);
    add?.click();
    remove?.focus();
    remove?.click();
    expect([remove?.disabled, document.activeElement === add]).toEqual([true, true]);
    outlet.remove();
  });
});
