// Plan 95 (request of user1, 10 Dec 2026): reading the owners' old Excel «Lista bollette e
// conguagli». Every workbook here is invented, with the shapes of the real ones only.
import { describe, expect, it } from 'vitest';
import { parsePeriodText, readPastWorkbook } from '../src/index';
import type { StatementCell, StatementTable } from '../src/index';

const s = (v: string): StatementCell => ({ t: 's', v });
const n = (v: string): StatementCell => ({ t: 'n', v });
const d = (v: string): StatementCell => ({ t: 'd', v }) as StatementCell;
const _ = null;
const table = (...sheets: { name: string; rows: StatementCell[][] }[]): StatementTable => ({
  v: 1,
  sheets,
});

const HEADER_2021 = [
  s('Codice bolletta (#)'),
  s('Tipo bolletta'),
  s('Importo'),
  s('Pro Quota'),
  s('Importo finale'),
  s('Data scad'),
  s('Data emissione'),
  s('Periodo di riferimento'),
  s('Note'),
  s('Link'),
];

describe('readPastWorkbook: the register of the bills', () => {
  it('reads a text date with an Italian month name (R582)', () => {
    const row = (due: string) => [
      s('FINTO-002'),
      s('Elettricità'),
      n('10'),
      n('1.0'),
      n('10'),
      s(due),
      s('20/02/2021'),
      s('Febbraio 2021'),
    ];
    const name = 'RegistroBollette2020-2021';
    const read = readPastWorkbook(table({ name, rows: [HEADER_2021, row('17 Mar 2021')] }));
    expect(read.bills[0]).toMatchObject({ dueDate: '2021-03-17', issueDate: '2021-02-20' });
  });

  it('reads a row by the names of the columns, header on the first row', () => {
    const read = readPastWorkbook(
      table({
        name: 'RegistroBollette2020-2021',
        rows: [
          HEADER_2021,
          [
            s('FINTO-001'),
            s('Elettricità'),
            n('84.5'),
            n('1.0'),
            n('84.5'),
            d('2021-03-17'),
            d('2021-02-20'),
            s('Febbraio Marzo 2021'),
            s('rata unica'),
            s('C:\\cartella\\finta.pdf'),
          ],
        ],
      }),
    );
    expect(read.bills).toEqual([
      {
        row: 2,
        code: 'FINTO-001',
        type: 'Elettricità',
        category: 'elettricita',
        amount: 8450,
        finalAmount: 8450,
        dueDate: '2021-03-17',
        issueDate: '2021-02-20',
        periodText: 'Febbraio Marzo 2021',
        from: '2021-02',
        to: '2021-03',
        note: 'rata unica',
      },
    ]);
    expect(read.sheets).toEqual([
      { name: 'RegistroBollette2020-2021', used: 'register', headerRow: 1 },
    ]);
    expect(read.columns.register).toEqual([
      'code',
      'type',
      'amount',
      'finalAmount',
      'dueDate',
      'issueDate',
      'period',
      'note',
    ]);
    expect(JSON.stringify(read)).not.toContain('finta.pdf');
  });

  it('finds the header below a «last update» row, columns reordered, no «Data scad»', () => {
    const read = readPastWorkbook(
      table({
        name: 'RegistroBollette_dal_04.2024',
        rows: [
          [_, s('Ultimo aggiornamento'), d('2025-01-31')],
          [
            _,
            s('Bolletta'),
            s('Tipo bolletta'),
            s('Importo'),
            s('Commissione Banca'),
            s('Pro Quota'),
            s('Importo finale'),
            s('Data emissione'),
            s('Periodo bolletta'),
            s('No cond'),
            s('Note'),
            s('Link'),
            _,
            _,
            _,
            s('Menù tendina (non toccare)'),
          ],
          [
            _,
            s('M000111'),
            s('Gas'),
            n('40'),
            n('0.8'),
            n('1.0'),
            n('40.8'),
            d('2024-05-02'),
            s('Mar 24 - Apr 24'),
            n('40.8'),
            s(' '),
            s('https://esempio.invalid/x'),
            _,
            _,
            _,
            s('Gas'),
          ],
        ],
      }),
    );
    expect(read.bills).toEqual([
      {
        row: 3,
        code: 'M000111',
        type: 'Gas',
        category: 'gas',
        amount: 4000,
        fee: 80,
        finalAmount: 4080,
        issueDate: '2024-05-02',
        periodText: 'Mar 24 - Apr 24',
        from: '2024-03',
        to: '2024-04',
      },
    ]);
    expect(read.sheets[0]?.headerRow).toBe(2);
    expect(read.columns.register).not.toContain('dueDate');
    expect(read.columns.register).toContain('fee');
  });

  it('skips empty and template rows, keeps a row with an amount and no type', () => {
    const read = readPastWorkbook(
      table({
        name: 'RegistroBollette 2023-2024',
        rows: [
          [
            s('Bolletta'),
            s('Tipo bolletta'),
            s('Importo'),
            s('Commissione banca'),
            s('Importo finale'),
            _,
            _,
            _,
            s('Menù tendina'),
          ],
          [_, _, n('12'), _, n('12'), _, _, _, s('Internet')],
          [],
          [_, _, _, n('0.0'), n('0.0'), _, _, _, s('Gas')],
          [_, _, _, _, n('0.0')],
          [_, _, _, _, _, _, _, _, s('Acqua')],
        ],
      }),
    );
    expect(read.bills).toEqual([{ row: 2, amount: 1200, finalAmount: 1200 }]);
  });

  it('keeps what it cannot read as unread, never invented', () => {
    const read = readPastWorkbook(
      table({
        name: 'RegistroBollette22.23',
        rows: [
          [
            s('Tipo bolletta'),
            s('Importo'),
            s('Data scad'),
            s('Data emissione'),
            s('Periodo di riferimento'),
          ],
          [s('Condominiali'), s('n.a.'), s('da vedere'), s('Rendiconto annuo'), s('Tutto l’anno')],
          [s('Rifiuti'), s('€ 12,50'), n('44927'), s('05/02/2023'), d('2023-01-01')],
          [s('Acqua'), n('3'), n('12'), _, d('2023-01-15')],
        ],
      }),
    );
    expect(read.bills).toEqual([
      {
        row: 2,
        type: 'Condominiali',
        category: 'condominio',
        periodText: 'Tutto l’anno',
        unread: ['amount', 'dueDate', 'issueDate'],
      },
      {
        row: 3,
        type: 'Rifiuti',
        category: 'rifiuti',
        amount: 1250,
        dueDate: '2023-01-01',
        issueDate: '2023-02-05',
        from: '2023-01',
        to: '2023-01',
      },
      { row: 4, type: 'Acqua', category: 'acqua', amount: 300, unread: ['dueDate', 'period'] },
    ]);
  });

  it('rounds the float noise of Excel to the nearest cent, half away from zero', () => {
    const read = readPastWorkbook(
      table({
        name: 'Registro',
        rows: [
          [s('Tipo bolletta'), s('Importo'), s('Commissione banca'), s('Importo finale')],
          [s('Gas'), n('48.230000000000004'), n('0.7000000000000001'), n('31.27583333333333')],
          [s('Gas'), n('-12.345'), n('3.3000000000000003'), n('7')],
        ],
      }),
    );
    expect(read.bills.map((b) => [b.amount, b.fee, b.finalAmount])).toEqual([
      [4823, 70, 3128],
      [-1235, 330, 700],
    ]);
  });

  it('maps the kinds of the list sheet, and keeps an unknown kind as text', () => {
    const kinds = ['Enel', 'ELETTRICITÀ', 'Spese condo', 'Internet', 'Consorzio di bonifica'];
    const read = readPastWorkbook(
      table({
        name: 'Registro',
        rows: [[s('Tipo bolletta'), s('Importo')], ...kinds.map((k) => [s(k), n('1')])],
      }),
    );
    expect(read.bills.map((b) => [b.type, b.category])).toEqual([
      ['Enel', 'elettricita'],
      ['ELETTRICITÀ', 'elettricita'],
      ['Spese condo', 'condominio'],
      ['Internet', 'internet'],
      ['Consorzio di bonifica', undefined],
    ]);
  });

  it('reads a number as a code, and proposes the months of the whole file', () => {
    const read = readPastWorkbook(
      table({
        name: 'RegistroBollette2021-2022',
        rows: [
          HEADER_2021,
          [n('123456.0'), s('Internet'), n('25'), _, _, _, _, s('Ott. 2021')],
          [_, s('Gas'), n('30'), _, _, _, _, s('dic feb 2022')],
          [_, s('Gas'), n('30'), _, _, _, _, s('Giugno')],
          [_, s('Gas'), n('30'), _, _, _, _, s('Ago 22-Set 22')],
        ],
      }),
    );
    expect(read.bills[0]?.code).toBe('123456');
    expect(read.bills[2]?.from).toBeUndefined();
    expect(read.proposal).toEqual({ label: '2021-22', from: '2021-10', to: '2022-09' });
  });

  it('proposes nothing without a month read, and one year as its label', () => {
    const none = readPastWorkbook(
      table({
        name: 'R',
        rows: [
          [s('Tipo bolletta'), s('Importo')],
          [s('Gas'), n('1')],
        ],
      }),
    );
    expect(none.proposal).toBeUndefined();
    const one = readPastWorkbook(
      table({
        name: 'R',
        rows: [
          [s('Tipo bolletta'), s('Importo'), s('Periodo bolletta')],
          [s('Gas'), _, s('Gen - Mar 2024')],
        ],
      }),
    );
    expect(one.proposal).toEqual({ label: '2024', from: '2024-01', to: '2024-03' });
  });

  it('reads nothing from a workbook without the register', () => {
    const read = readPastWorkbook(table({ name: 'Foglio1', rows: [[s('Nome'), s('Importo')]] }));
    expect(read).toEqual({
      sheets: [{ name: 'Foglio1', used: 'ignored' }],
      bills: [],
      settlements: [],
      columns: { register: [], settlements: [] },
    });
  });
});

describe('readPastWorkbook: the sheet «Conguagli»', () => {
  const CONGUAGLI = [
    _,
    s('Inquilini'),
    s('Camera'),
    s('Spese di pertinenza'),
    s('Spese condominiali di pertinenza'),
    s('Periodo di pertinenza'),
    s('Mesi di pertinenza'),
    s('Quota forfettaria versata tot.'),
    s('Conguaglio versato'),
    s('Conguaglio da versare'),
  ];

  it('reads the rows of the tenants, as written, and leaves the other sheets', () => {
    const read = readPastWorkbook(
      table(
        { name: 'RegistroBollette', rows: [[s('Tipo bolletta'), s('Importo')]] },
        {
          name: 'Conguagli',
          rows: [
            [],
            [_, s('CONTEGGIO CONGUAGLIO')],
            [],
            CONGUAGLI,
            [],
            [
              _,
              s('Mario Prova'),
              s('Singola'),
              n('310.4'),
              n('55'),
              s('Ott - Lug'),
              n('10.0'),
              n('300'),
              n('65.4'),
              _,
            ],
            [_, _, _, _, _, _, n('2.0'), n('60'), _, n('-4.5')],
            [_, s('Lucia Esempio'), s('Doppia'), s('?'), _, _, s('dieci'), _, _, n('12')],
          ],
        },
        { name: 'Affitti Versati', rows: [[_, _, s('Inquilini'), s('Camera'), s('Quota')]] },
      ),
    );
    expect(read.settlements).toEqual([
      {
        row: 6,
        tenant: 'Mario Prova',
        room: 'Singola',
        costs: 31040,
        condoCosts: 5500,
        periodText: 'Ott - Lug',
        months: '10',
        forfait: 30000,
        paid: 6540,
      },
      { row: 7, months: '2', forfait: 6000, due: -450 },
      {
        row: 8,
        tenant: 'Lucia Esempio',
        room: 'Doppia',
        months: 'dieci',
        due: 1200,
        unread: ['costs'],
      },
    ]);
    expect(read.sheets).toEqual([
      { name: 'RegistroBollette', used: 'register', headerRow: 1 },
      { name: 'Conguagli', used: 'settlements', headerRow: 4 },
      { name: 'Affitti Versati', used: 'ignored' },
    ]);
    expect(read.columns.settlements).toHaveLength(9);
  });
});

describe('parsePeriodText', () => {
  it.each([
    ['Ott - Nov 2023', '2023-10', '2023-11'],
    ['Febbraio Marzo 2021', '2021-02', '2021-03'],
    ['Aprile - Maggio 2021', '2021-04', '2021-05'],
    ['Novembre-24', '2024-11', '2024-11'],
    ['dic feb 2022', '2021-12', '2022-02'],
    ['Set. Ott. 2021', '2021-09', '2021-10'],
    ['sett-nov 2021', '2021-09', '2021-11'],
    ['Set-Dec. 2022', '2022-09', '2022-12'],
    ['Nov. 2022', '2022-11', '2022-11'],
    ['ott 24', '2024-10', '2024-10'],
    ['3 Ott 2020 - 3 Feb 2021', '2020-10', '2021-02'],
    ['Lug 21-Gen 22', '2021-07', '2022-01'],
    ['Set--Ott 2022', '2022-09', '2022-10'],
    ['Dic 2022 - Gen 2023', '2022-12', '2023-01'],
    ['Settembre 2024 - Ottobre 2025', '2024-09', '2025-10'],
    ['Gennaio - Dicembre 2024 [ottobre - dicembre di competenza]', '2024-01', '2024-12'],
    ['Gennaio - Aprile 2024 (conteggio a parte', '2024-01', '2024-04'],
    ['Apr 24 - Feb 26', '2024-04', '2026-02'],
    ['Gennaio 2021 - Marzo', '2021-01', '2021-03'],
    // A year written «2023/24» is no date.
    ['Gen-Dic 2023/24', '2023-01', '2023-12'],
  ])('%s', (text, from, to) => {
    expect(parsePeriodText(text)).toEqual({ from, to });
  });

  it('keeps the exact days of a period written with two dates', () => {
    expect(parsePeriodText('14/10/2021 - 13/11/2021')).toEqual({
      from: '2021-10',
      to: '2021-11',
      start: '2021-10-14',
      end: '2021-11-13',
    });
    const read = readPastWorkbook(
      table({
        name: 'R',
        rows: [
          [s('Tipo bolletta'), s('Importo'), s('Periodo bolletta')],
          [s('Internet'), n('25'), s('14/10/2021 - 13/11/2021')],
        ],
      }),
    );
    expect(read.bills[0]).toMatchObject({
      from: '2021-10',
      to: '2021-11',
      startDate: '2021-10-14',
      endDate: '2021-11-13',
    });
  });

  it.each([
    'gennaio aprile',
    'saldo 2022',
    'Tutto l’anno',
    'n.a.',
    'Maggio ',
    '14 Feb. 3 Apr. ',
    'Anno 2021/2022',
    'Dic 2023 - Gen 2023',
    'Gen 1980',
    'Gen 2020 - Dic 2025',
    // One full date and one without the year: the first month would be lost.
    'dal 15/01 al 14/02/2023',
    '31/02/2023 - 13/03/2023',
    '14/11/2023 - 13/10/2023',
    '14/02/2023',
    // Numerals are not months.
    'otto 2023',
    'sette - nove 2023',
    '',
  ])('proposes no months for «%s»', (text) => {
    expect(parsePeriodText(text)).toBeUndefined();
  });
});
