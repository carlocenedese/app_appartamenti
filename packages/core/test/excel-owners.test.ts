import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  OWNERS_HEADERS,
  OWNERS_SHEET,
  OWNERS_TARI_SHEET,
  buildOwnersWorkbook,
  ownersFilePath,
  cents,
  isoDate,
  tariDebits,
  tariNote,
  writeXlsx,
  yearMonth,
} from '../src/index';
import type { ConguaglioInput, TariDebit, XlsxCell } from '../src/index';
import { mulberry32, shuffled } from './helpers/conguaglio-builders';
import { fixtureInput } from './helpers/excel-fixture';

type Instalment = ConguaglioInput['instalments'][number];
type Match = ConguaglioInput['matches'][number];
const plain = (cell: XlsxCell | null | undefined) => cell?.value ?? null;
const rowsOf = (input: ConguaglioInput) =>
  // Below the provisional line on top.
  (buildOwnersWorkbook(input).sheets[0]?.rows.slice(1) ?? []).map((r) => r.map(plain));
const top = (input: ConguaglioInput) => buildOwnersWorkbook(input).sheets[0]?.rows[0];

const base = fixtureInput();
const cond = base.instalments.find((i) => i.id === 'inst-cond-1') as Instalment;
const extra = (id: string, fields: Partial<Instalment>): Instalment => ({ ...cond, id, ...fields });
const match = (itemId: string, fields: Partial<Match>): Match => ({
  id: `m-${itemId}`,
  v: 1,
  rev: 1,
  itemType: 'instalment',
  itemId,
  transactionId: `tx-${itemId}`,
  transactionDate: isoDate('2027-02-03'),
  amount: cents(10000),
  part: 'amount',
  confirmed: true,
  by: 'auto',
  ...fields,
});

describe('buildOwnersWorkbook', () => {
  it('has the sheet of the condominium with the headers of OWNERS_HEADERS, then the TARI', () => {
    const book = buildOwnersWorkbook(fixtureInput());
    expect(book.sheets.map((s) => s.name)).toEqual([OWNERS_SHEET, OWNERS_TARI_SHEET]);
    expect(rowsOf(fixtureInput())[0]).toEqual([...OWNERS_HEADERS]);
  });

  it('writes the whole instalment with the owner share in its own column (R8)', () => {
    const rows = rowsOf(fixtureInput());
    expect(rows.slice(1)).toEqual([
      [
        '2026-27',
        'Rata 1 di 3',
        null,
        '2026-10-01',
        '2027-01-31',
        '2026-10-05',
        30000,
        6000,
        4000,
        36000,
        36000,
        0,
        '06/10/2026',
        'pagata',
      ],
      ['Totale', null, null, null, null, null, 30000, 6000, 4000, 36000, 36000, 0],
    ]);
  });

  it("with condoDifferenceTo owner, adds last year's settlement to the owner share (R193)", () => {
    const input = fixtureInput();
    input.apartment = { ...input.apartment, condoDifferenceTo: 'owner' };
    expect(rowsOf(input)[1]?.[8]).toBe(10000);
    expect(rowsOf(fixtureInput())[1]?.[8]).toBe(4000);
  });

  it('writes extraordinary, pending, assumed and settlement-only instalments', () => {
    const input = fixtureInput();
    input.instalments.push(
      extra('inst-str', {
        straordinaria: true,
        rata: cents(50000),
        conguaglioPrec: cents(0),
        rateIndex: 1,
        rateCount: 1,
        coversFrom: '2027-02' as Instalment['coversFrom'],
        coversTo: '2027-02' as Instalment['coversTo'],
      }),
      extra('inst-wait', {
        rateIndex: 2,
        conguaglioPrec: cents(0),
        coversFrom: '2027-02' as Instalment['coversFrom'],
        coversTo: '2027-05' as Instalment['coversTo'],
      }),
      extra('inst-ass', {
        rateIndex: 3,
        conguaglioPrec: cents(0),
        coversFrom: '2027-06' as Instalment['coversFrom'],
        coversTo: '2027-09' as Instalment['coversTo'],
      }),
      extra('inst-zero', { rata: cents(0), conguaglioPrec: cents(-2000) }),
    );
    input.matches.push(
      match('inst-str', { amount: cents(50000) }),
      match('inst-str', { id: 'm-c', part: 'commission', amount: cents(80) }),
      match('inst-ass', { amount: cents(30000), by: 'assumed' }),
    );
    const rows = rowsOf(input);
    expect(rows.map((r) => r[1])).toEqual([
      'Rata',
      'Rata 1 di 3',
      'Rata 1 di 3',
      'Rata 1 di 1',
      'Rata 2 di 3',
      'Rata 3 di 3',
      null,
    ]);
    const byStart = rows.slice(1, -1);
    const [first, zero, str, wait, ass] = byStart;
    expect(first?.[13]).toBe('pagata');
    expect(zero?.slice(6, 14)).toEqual([
      0,
      -2000,
      0,
      -2000,
      null,
      0,
      null,
      'in attesa di pagamento',
    ]);
    expect(str?.slice(2, 14)).toEqual([
      'sì',
      '2027-02-01',
      '2027-02-28',
      '2026-10-05',
      50000,
      0,
      50000,
      50000,
      50000,
      80,
      '03/02/2027',
      'pagata',
    ]);
    expect(wait?.slice(8, 14)).toEqual([4000, 30000, null, 0, null, 'in attesa di pagamento']);
    expect(ass?.slice(10, 14)).toEqual([null, 0, null, 'da verificare']);
    expect(rows.at(-1)?.slice(6)).toEqual([140000, 4000, 62000, 144000, 86000, 80]);
  });

  it('lowers the owner share of an extraordinary one by what is recovered (plan 17, R300)', () => {
    const input = fixtureInput();
    input.instalments.push(
      extra('inst-str', {
        straordinaria: true,
        rata: cents(50000),
        conguaglioPrec: cents(0),
        rateIndex: 1,
        rateCount: 1,
        coversFrom: '2027-02' as Instalment['coversFrom'],
        coversTo: '2027-02' as Instalment['coversTo'],
      }),
    );
    const tenantId = input.tenancies[0]?.tenantId ?? '';
    const rec = (
      id: string,
      amount: number,
      status: 'da-recuperare' | 'non-recuperabile' = 'da-recuperare',
    ) => ({
      id,
      v: 1 as const,
      rev: 1,
      apartmentId: input.apartment.id,
      instalmentId: 'inst-str',
      amount: cents(amount),
      shares: [{ tenantId, amount: cents(amount) }],
      status,
    });
    const share = () => rowsOf(input).find((r) => r[2] === 'sì')?.[8];
    expect(share()).toBe(50000);
    input.recoveries = [
      rec('r1', 20000),
      rec('r2', 5000, 'non-recuperabile'),
      { ...rec('r3', 1000), deleted: true },
    ];
    expect(share()).toBe(30000);
  });

  it('lists the recoveries of the period, a negative one as a credit, no tenant (R300)', () => {
    const input = fixtureInput();
    const tenantId = input.tenancies[0]?.tenantId ?? '';
    input.recoveries = [
      {
        id: 'rec-n',
        v: 1,
        rev: 1,
        apartmentId: input.apartment.id,
        amount: cents(-4000),
        shares: [{ tenantId, amount: cents(-4000) }],
        status: 'da-recuperare',
        date: isoDate(`${input.period.from}-10`),
      },
    ];
    const rows = rowsOf(input);
    const at = rows.findIndex((r) => r[0] === 'Recuperi dagli inquilini');
    expect(rows[at + 2]).toEqual([
      'rec-n',
      `${input.period.from}-10`,
      -4000,
      'credito dell’inquilino',
    ]);
  });

  it('says on top that it is provisional, with the instalments not paid (5b, D5)', () => {
    expect(top(fixtureInput())).toEqual([
      { kind: 'text', value: 'Conguaglio provvisorio: voci in attesa 0' },
    ]);
    const input = fixtureInput();
    input.matches = input.matches.filter((m) => m.itemId !== 'inst-cond-1');
    expect(top(input)?.[0]?.value).toBe('Conguaglio provvisorio: voci in attesa 1');
  });

  it('says «duplicato» for a free second charge, among the waiting (R195, R198)', () => {
    const input = fixtureInput();
    const second = {
      apartmentId: cond.apartmentId,
      date: cond.dueDate,
      amount: cents(-(cond.rata + cond.conguaglioPrec)),
    };
    expect(rowsOf({ ...input, freeDebits: [second] } as ConguaglioInput)[1]?.at(-1)).toBe(
      'duplicato',
    );
    expect(top({ ...input, freeDebits: [second] } as ConguaglioInput)?.[0]?.value).toBe(
      'Conguaglio provvisorio: voci in attesa 1',
    );
    const m = input.matches.find((x) => x.itemId === 'inst-cond-1') as Match;
    const halves = input.matches.filter((x) => x !== m);
    halves.push(
      { ...m, amount: cents(m.amount - 1000) },
      { ...m, id: `${m.id}-bis`, transactionId: `${m.transactionId}-bis`, amount: cents(1000) },
    );
    expect(rowsOf({ ...input, matches: halves })[1]?.at(-1)).toBe('pagata');
  });

  it('says «importo diverso» when the debit is not the expected one (5b, D1)', () => {
    const input = fixtureInput();
    const m = input.matches.find((x) => x.itemId === 'inst-cond-1') as Match;
    m.amount = cents(35000);
    const row = rowsOf(input)[1];
    expect(row?.slice(9, 14)).toEqual([36000, 35000, 0, '06/10/2026', 'importo diverso']);
    expect(top(input)?.[0]?.value).toBe('Conguaglio provvisorio: voci in attesa 1');
  });

  it('puts the file in Riservato_proprietari/Excel/ with a safe name (5b, D2)', () => {
    const period = { label: '2026-27' };
    expect(ownersFilePath({ name: 'Città: è Nord' }, period)).toBe(
      'Riservato_proprietari/Excel/Citta-e-Nord/2026-27/Proprietari_Citta-e-Nord_2026-27.xlsx',
    );
    expect(ownersFilePath({ name: 'nul' }, period)).toBe(
      'Riservato_proprietari/Excel/Appartamento_nul/2026-27/Proprietari_Appartamento_nul_2026-27.xlsx',
    );
  });

  it('leaves the total debited empty when nothing is debited', () => {
    const input = fixtureInput();
    input.matches = input.matches.filter((m) => m.itemId !== 'inst-cond-1');
    const totale = rowsOf(input).at(-1);
    expect(totale?.[0]).toBe('Totale');
    expect(totale?.[9]).toBe(36000);
    expect(totale?.[10]).toBeNull();
  });

  it('leaves out the TARI, other apartments and deleted instalments', () => {
    const input = fixtureInput();
    input.instalments.push(
      extra('inst-sud', { apartmentId: 'apt-sud' }),
      extra('inst-del', { deleted: true }),
      extra('inst-old', {
        conguaglioPrec: cents(0),
        coversFrom: '2025-10' as Instalment['coversFrom'],
        coversTo: '2026-01' as Instalment['coversTo'],
      }),
    );
    expect(rowsOf(input).map((r) => r[1])).toEqual(['Rata', 'Rata 1 di 3', null]);
  });

  it('holds nothing about the tenants', () => {
    const input = fixtureInput();
    const texts = rowsOf(input)
      .flat()
      .filter((v): v is string => typeof v === 'string');
    for (const tenant of input.tenants) expect(texts.join(' ')).not.toContain(tenant.name);
    // Tenancies that do not allow a settlement do not stop this file.
    input.tenancies.push({
      ...(input.tenancies[0] as ConguaglioInput['tenancies'][number]),
      id: 'dup',
    });
    expect(() => buildOwnersWorkbook(input)).not.toThrow();
  });
});

describe('the sheet «TARI» of the owners file (R609)', () => {
  const read = {
    noticeNumber: '2026/1/00000',
    issueDate: isoDate('2026-10-05'),
    declaredPeriod: { start: isoDate('2026-09-01'), end: isoDate('2026-12-31') },
  };
  const months = { coversFrom: yearMonth('2026-09'), coversTo: yearMonth('2026-12') };
  /** One notice of Nord and Sud paid by Nord, with a commission of 0,80 €. */
  const notice = (id: string, over: Partial<Instalment> = {}, date = '2026-11-16') => {
    const shared = (weight: number) => ({
      groupId: `g-${id}`,
      groupTotal: cents(18546),
      weight: cents(weight),
    });
    const common = {
      kind: 'tari' as const,
      esercizio: '2026',
      rateIndex: 3,
      conguaglioPrec: cents(0),
      quotaProprieta: cents(0),
      ...months,
      ...over,
    };
    const nord = extra(`${id}-n`, { ...common, rata: cents(10075), shared: shared(10075) });
    const sud = extra(`${id}-s`, {
      ...common,
      apartmentId: 'apt-sud',
      paidFromApartmentId: 'apt-nord',
      rata: cents(8471),
      shared: shared(8471),
    });
    const tx = (key: string, amount: number) => ({
      id: `tx-${id}-${key}`,
      v: 1 as const,
      rev: 1,
      apartmentId: 'apt-nord',
      date: isoDate(date),
      amount: cents(amount),
      description: 'PAGOPA TARI',
      statementHash: 'h',
    });
    const paid = (itemId: string, key: string, amount: number, part: Match['part']) =>
      match(itemId, {
        id: `m-${itemId}-${key}`,
        transactionId: `tx-${id}-${key}`,
        amount: cents(amount),
        part,
      });
    return {
      instalments: [nord, sud],
      transactions: [tx('d', -18600), tx('c', -80)],
      matches: [
        paid(nord.id, 'd', 10104, 'amount'),
        paid(sud.id, 'd', 8496, 'amount'),
        paid(nord.id, 'c', 43, 'commission'),
        paid(sud.id, 'c', 37, 'commission'),
      ],
    };
  };
  const withNotices = (...notices: ReturnType<typeof notice>[]) => {
    const input = fixtureInput();
    const instalments = notices.flatMap((n) => n.instalments);
    const matches = notices.flatMap((n) => n.matches);
    const tari = tariDebits({
      instalments,
      matches,
      transactions: notices.flatMap((n) => n.transactions),
      accounts: [],
      apartments: [
        { id: 'apt-nord', name: 'Nord' },
        { id: 'apt-sud', name: 'Sud' },
      ],
    });
    return {
      ...input,
      instalments: [...input.instalments, ...instalments],
      matches: [...input.matches, ...matches],
      tari,
    };
  };
  const sheetOf = (input: Parameters<typeof buildOwnersWorkbook>[0]) =>
    // Below the line of the state, as in rowsOf.
    (buildOwnersWorkbook(input).sheets[1]?.rows.slice(1) ?? []).map((r) => r.map(plain));

  it('R611: has the part of the utilities not in Robin in two columns, with their total', () => {
    const input = withNotices(notice('a', read));
    const tari = new Map(
      [...input.tari].map(([id, debit]) => [
        id,
        { ...debit, outside: { inNotice: cents(500), share: cents(501) } },
      ]),
    );
    const [head, row, sum] = sheetOf({ ...input, tari });
    expect(head?.slice(-3)).toEqual([
      "Non in Robin: nell'avviso",
      "Non in Robin: quota dell'addebito",
      'Nota',
    ]);
    expect(row?.slice(-3, -1)).toEqual([500, 501]);
    expect(sum?.slice(-2)).toEqual([500, 501]);
  });

  it('has one row for each notice, the parts of each apartment and the whole sentence', () => {
    const input = withNotices(notice('a', read));
    expect(sheetOf(input)).toEqual([
      [
        'Esercizio',
        'Rata',
        'Avviso',
        'Data avviso',
        'Periodo dal',
        'Periodo al',
        'Mesi dal',
        'Mesi al',
        'Addebito',
        'Commissione',
        'Data addebito',
        'Pagato dal conto di',
        "Nord: nell'avviso",
        "Nord: quota dell'addebito",
        "Sud: nell'avviso",
        "Sud: quota dell'addebito",
        'Nota',
      ],
      [
        '2026',
        'Rata 3 di 3',
        '2026/1/00000',
        '2026-10-05',
        '2026-09-01',
        '2026-12-31',
        '2026-09-01',
        '2026-12-31',
        18600,
        80,
        '2026-11-16',
        'Nord',
        10075,
        10104,
        8471,
        8496,
        'Avviso 2026/1/00000 del 05/10/2026, periodo settembre–dicembre 2026, ' +
          'mesi assegnati settembre–dicembre 2026. ' +
          'Addebito 186,00 € il 16/11/2026 sul conto di Nord. ' +
          "Utenze: Nord 100,75 €, Sud 84,71 €; riparto dell'addebito in proporzione: " +
          'Nord 101,04 €, Sud 84,96 €. ' +
          'Storno: Sud deve 85,33 € a Nord (di cui 0,37 € di commissione).',
      ],
      ['Totale', ...Array(7).fill(null), 18600, 80, null, null, 10075, 10104, 8471, 8496],
    ]);
    const sheet = buildOwnersWorkbook(input).sheets[1];
    expect([sheet?.header, sheet?.totals]).toEqual([1, [3]]);
    expect(sheet?.rows[0]).toEqual(top(input));
    // The sheet of the condominium does not change.
    expect(rowsOf(input)).toEqual(rowsOf(fixtureInput()));
  });

  it('leaves empty what a notice registered before does not have', () => {
    const row = sheetOf(withNotices(notice('a')))[1];
    expect(row?.slice(0, 8)).toEqual([
      '2026',
      'Rata 3 di 3',
      null,
      null,
      null,
      null,
      '2026-09-01',
      '2026-12-31',
    ]);
    expect(row?.at(-1)).toMatch(/^Avviso TARI, mesi assegnati settembre–dicembre 2026\. Addebito /);
  });

  it('takes the notices whose months touch the period, sorted, only with certain data', () => {
    const next = { coversFrom: yearMonth('2027-01'), coversTo: yearMonth('2027-04') };
    const later = { coversFrom: yearMonth('2027-10'), coversTo: yearMonth('2027-12') };
    const input = withNotices(
      notice('b', { ...next, noticeNumber: 'B' }, '2027-03-16'),
      notice('c', { ...later, noticeNumber: 'C' }, '2027-11-16'),
      notice('a', { noticeNumber: 'A' }),
    );
    const numbers = (of: typeof input) => sheetOf(of).map((r) => r[2]);
    expect(numbers(input)).toEqual(['Avviso', 'A', 'B', null]);
    const shuffledInput = { ...input, instalments: shuffled(input.instalments, mulberry32(3)) };
    expect(sheetOf(shuffledInput)).toEqual(sheetOf(input));
    // Without its debit a notice has no row; with none the sheet keeps its header and its total.
    expect(numbers({ ...input, tari: new Map() })).toEqual(['Avviso', null]);
    expect(sheetOf(fixtureInput())).toEqual([
      sheetOf(input)[0]?.filter((h) => !/^(Nord|Sud): /.test(String(h))),
      ['Totale', ...Array(7).fill(null), 0, 0],
    ]);
  });

  it('counts the stretches of an apartment in one row, with the months of the notice', () => {
    const { instalments, transactions, matches } = notice('a', read);
    const [nord, sud] = instalments as [Instalment, Instalment];
    const weight = (value: number) => ({ ...nord.shared, weight: cents(value) }) as never;
    const split = {
      transactions,
      instalments: [
        { ...nord, coversTo: yearMonth('2026-10'), shared: weight(5075) },
        { ...nord, id: 'a-n2', coversFrom: yearMonth('2026-11'), shared: weight(5000) },
        sud,
      ],
      matches: [
        ...matches.map((m) => (m.id === 'm-a-n-d' ? { ...m, amount: cents(5104) } : m)),
        match('a-n2', { transactionId: 'tx-a-d', amount: cents(5000) }),
      ],
    };
    const rows = sheetOf(withNotices(split));
    expect(rows).toHaveLength(3);
    expect(rows[1]?.slice(6, 16)).toEqual(sheetOf(withNotices(notice('a', read)))[1]?.slice(6, 16));
  });

  it('writes the note of the core as it is', () => {
    const input = withNotices(notice('a', read));
    expect(sheetOf(input)[1]?.at(-1)).toBe(tariNote(input.tari.get('a-n') as TariDebit));
  });
});

describe('the bytes of the owners file', () => {
  // R408: a fixed day for «Generato il».
  const GENERATED_ON = isoDate('2026-11-20');
  const bytes = writeXlsx(buildOwnersWorkbook(fixtureInput(), GENERATED_ON));

  it('do not depend on the order of the input', () => {
    const next = mulberry32(5);
    const input = fixtureInput();
    const mixed = {
      ...input,
      instalments: shuffled(input.instalments, next),
      matches: shuffled(input.matches, next),
    };
    expect(writeXlsx(buildOwnersWorkbook(mixed, GENERATED_ON))).toEqual(bytes);
  });

  it('mark the header and the total (R408)', () => {
    const sheet = buildOwnersWorkbook(fixtureInput()).sheets[0];
    expect(sheet?.header).toBe(1);
    expect(sheet?.totals?.map((r) => plain(sheet.rows[r]?.[0] ?? null))).toEqual(['Totale']);
  });

  it('are the same in every time zone', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(
      '22c6636a8cb95b8fd2c7b675fb6f809bd58c4736d174c5e9c3b4e0905d843e6b',
    );
  });
});
