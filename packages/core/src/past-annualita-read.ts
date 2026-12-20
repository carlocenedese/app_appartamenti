/**
 * Plan 95 (request of user1, 10 Dec 2026): the owners' old Excel «Lista bollette e conguagli» read
 * from its neutral table (`python -I -m bollette_pdf table`, the reader of the bank statements).
 * The register of the bills is the sheet whose header row has «Tipo bolletta» and «Importo»; the
 * settlements, the sheet whose header row has «Inquilini» and a «Conguaglio …» column. Columns
 * are found by their name (case, accents and spaces aside), never by position, so the block on
 * the right («Menù tendina», totals) and «Link» are never read. Nothing is invented: a value that
 * cannot be read is left out, and its field is listed in `unread`.
 */
import type {
  PastBill,
  PastBillField,
  PastCategory,
  PastSettlement,
  PastSettlementField,
} from './model';
import { cents, parseEuro, type Cents } from './money';
import { addDays, isoDate, italianDate, yearMonth, type ISODate, type YearMonth } from './period';
import type { StatementCell, StatementTable } from './statement-table';
import { foldText } from './text';

export interface PastSheetRead {
  name: string;
  used: 'register' | 'settlements' | 'ignored';
  /** The header row, as Excel numbers it. */
  headerRow?: number;
}

export interface PastWorkbookRead {
  sheets: PastSheetRead[];
  bills: PastBill[];
  settlements: PastSettlement[];
  /** The fields that have a column in the file, in the order of `PastBillField`/`PastSettlementField`. */
  columns: { register: PastBillField[]; settlements: PastSettlementField[] };
  /** The months of the bills read, first to last, and a label of their years; none without. */
  proposal?: { label: string; from: YearMonth; to: YearMonth };
}

/** Lowercase, no accents, one space: «Commissione Banca» and «commissione  banca» are one name. */
const fold = (text: string): string =>
  foldText(text).normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

type Matcher = (name: string) => boolean;
const is =
  (...names: string[]): Matcher =>
  (name) =>
    names.includes(name);
const starts =
  (prefix: string): Matcher =>
  (name) =>
    name.startsWith(prefix);

const REGISTER: [PastBillField, Matcher][] = [
  ['code', (name) => name === 'bolletta' || name.startsWith('codice bolletta')],
  ['type', is('tipo bolletta')],
  ['amount', is('importo')],
  ['fee', is('commissione banca')],
  ['finalAmount', is('importo finale')],
  ['dueDate', is('data scad', 'data scad.', 'data scadenza')],
  ['issueDate', is('data emissione')],
  ['period', is('periodo di riferimento', 'periodo bolletta')],
  ['note', is('note')],
];

const SETTLEMENTS: [PastSettlementField, Matcher][] = [
  ['tenant', is('inquilini', 'inquilino')],
  ['room', is('camera')],
  ['costs', is('spese di pertinenza')],
  ['condoCosts', starts('spese condominiali')],
  ['period', is('periodo di pertinenza')],
  ['months', is('mesi di pertinenza')],
  ['forfait', starts('quota forfettaria versata')],
  ['paid', is('conguaglio versato')],
  ['due', is('conguaglio da versare')],
];

/** Column of each field found in `row` (the first column with that name). */
function columnsOf<F extends string>(
  row: readonly StatementCell[],
  fields: readonly [F, Matcher][],
): Map<F, number> {
  const found = new Map<F, number>();
  row.forEach((cell, column) => {
    if (cell?.t !== 's') return;
    const name = fold(cell.v);
    const field = fields.find(([f, match]) => !found.has(f) && match(name))?.[0];
    if (field !== undefined) found.set(field, column);
  });
  return found;
}

/** The first row that has every field of `needs` and one of `oneOf` (when given). */
function headerOf<F extends string>(
  rows: readonly StatementCell[][],
  fields: readonly [F, Matcher][],
  needs: readonly F[],
  oneOf: readonly F[] = [],
): { at: number; columns: Map<F, number> } | undefined {
  for (let at = 0; at < rows.length; at += 1) {
    const columns = columnsOf(rows[at] ?? [], fields);
    if (
      needs.every((f) => columns.has(f)) &&
      (oneOf.length === 0 || oneOf.some((f) => columns.has(f)))
    ) {
      return { at, columns };
    }
  }
  return undefined;
}

/** A number of Excel as decimal text («12.5», «48.230000000000004») to cents, half away from zero. */
function decimalCents(text: string): Cents | undefined {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (m === null) return undefined;
  const [, sign = '', whole = '0', fraction = ''] = m;
  const digits = `${fraction}000`;
  const value = Number(whole) * 100 + Number(digits.slice(0, 2)) + (Number(digits[2]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(value)) return undefined;
  return cents(sign === '-' && value !== 0 ? -value : value);
}

type Read<T> = { value: T } | 'empty' | 'unread';

const textOf = (cell: StatementCell | undefined): string | undefined =>
  cell === null || cell === undefined ? undefined : cell.v.trim() || undefined;

/** A number cell without a fraction loses its «.0»: «10.0» is «10». */
function readText(cell: StatementCell | undefined): Read<string> {
  const text = textOf(cell);
  if (text === undefined) return 'empty';
  return { value: cell?.t === 'n' ? text.replace(/\.0+$/, '') : text };
}

function readAmount(cell: StatementCell | undefined): Read<Cents> {
  if (textOf(cell) === undefined) return 'empty';
  if (cell?.t === 'n') {
    const value = decimalCents(cell.v);
    return value === undefined ? 'unread' : { value };
  }
  if (cell?.t !== 's') return 'unread';
  try {
    return { value: parseEuro(cell.v.trim()) };
  } catch {
    return 'unread';
  }
}

/** Excel serials of 2000-01-01 and 2099-12-31: a number in a date column without its style. */
const SERIAL_MIN = 36526;
const SERIAL_MAX = 73050;

function readDate(cell: StatementCell | undefined): Read<ISODate> {
  if (textOf(cell) === undefined) return 'empty';
  if (cell?.t === 'd') return { value: isoDate(cell.v) };
  if (cell?.t === 'n') {
    const serial = Math.floor(Number(cell.v));
    return serial >= SERIAL_MIN && serial <= SERIAL_MAX
      ? { value: addDays(isoDate('1899-12-30'), serial) }
      : 'unread';
  }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cell?.v.trim() ?? '');
  if (m === null) {
    const named = italianDate(cell?.v ?? '');
    return named === undefined ? 'unread' : { value: named };
  }
  try {
    return {
      value: isoDate(`${m[3]}-${(m[2] ?? '').padStart(2, '0')}-${(m[1] ?? '').padStart(2, '0')}`),
    };
  } catch {
    return 'unread';
  }
}

const MONTHS = [
  ['gennaio', 'january'],
  ['febbraio', 'february'],
  ['marzo', 'march'],
  ['aprile', 'april'],
  ['maggio', 'may'],
  ['giugno', 'june'],
  ['luglio', 'july'],
  ['agosto', 'august'],
  ['settembre', 'september'],
  ['ottobre', 'october'],
  ['novembre', 'november'],
  ['dicembre', 'december'],
];

/** Italian words that start a month name but are numbers or verbs («otto mesi»). */
const NOT_MONTHS = new Set(['otto', 'sette', 'nove', 'dice']);

/** 1..12 for a word that starts a month name (at least three letters: «sett», «Dec.»), else 0. */
const monthOf = (word: string): number =>
  word.length < 3 || NOT_MONTHS.has(word)
    ? 0
    : MONTHS.findIndex((names) => names.some((m) => m.startsWith(word))) + 1;

/** A span longer than this is no bill's period: no proposal. */
const MAX_SPAN_MONTHS = 36;

const toMonth = (year: number, month: number): YearMonth =>
  yearMonth(`${String(year)}-${String(month).padStart(2, '0')}`);

/**
 * The months a free-text period of the old Excel names («Ott - Nov 2023», «dic feb 2022»,
 * «14/10/2021 - 13/11/2021», «Lug 21-Gen 22», «Novembre-24»): its first and last month. A year
 * comes only from the text: a month without one takes the year of the month after it (one less
 * when it would come after it) or, failing that, of the month before it. `undefined` when the
 * text names no month, a month has no year, or the span is backwards or longer than three years.
 * Text in brackets is a comment and is left out.
 */
export function parsePeriodText(
  text: string,
): { from: YearMonth; to: YearMonth; start?: ISODate; end?: ISODate } | undefined {
  const plain = fold(text).replace(/\([^)]*\)?|\[[^\]]*\]?/g, ' ');
  type Point = { month: number; year?: number; day?: number };
  // Dates are read only when there are at least two and all have the year («dal 15/01 al
  // 14/02/2023» would lose January): no months is better than wrong ones.
  const dates = plain.match(/(?<!\d)\d{1,2}\/\d{1,2}(?:\/\d+)?/g) ?? [];
  let points: Point[] = [...plain.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map((m) => ({
    day: Number(m[1]),
    month: Number(m[2]),
    year: Number(m[3]),
  }));
  if (dates.length > 0 && (points.length < 2 || points.length !== dates.length)) return undefined;
  if (points.length === 0) {
    const tokens = plain.match(/[a-z]+|\d+|-/g) ?? [];
    tokens.forEach((token, i) => {
      const month = monthOf(token);
      if (month > 0) {
        points.push({ month });
        return;
      }
      if (!/^\d+$/.test(token)) return;
      const last = points.at(-1);
      const before = tokens[i - 1];
      const next = tokens[i + 1];
      // A number right after a month is its year, unless a month follows it at once (a day);
      // «Novembre-24» too, at the end of the text.
      const isYear =
        token.length === 4 ||
        (token.length === 2 && (next === undefined || next === '-' || monthOf(next) === 0));
      const afterMonth =
        monthOf(before ?? '') > 0 ||
        (before === '-' && next === undefined && monthOf(tokens[i - 2] ?? '') > 0);
      if (last !== undefined && afterMonth && isYear) {
        last.year = token.length === 2 ? 2000 + Number(token) : Number(token);
      }
    });
  }
  if (points.length === 0 || points.some((p) => p.month < 1 || p.month > 12)) return undefined;
  points = [points[0] as Point, points.at(-1) as Point];
  const [first, last] = points as [Point, Point];
  if (first.year === undefined && last.year !== undefined) {
    first.year = first.month > last.month ? last.year - 1 : last.year;
  }
  if (last.year === undefined && first.year !== undefined) {
    last.year = last.month < first.month ? first.year + 1 : first.year;
  }
  if (first.year === undefined || last.year === undefined) return undefined;
  if ([first.year, last.year].some((y) => y < 1990 || y > 2099)) return undefined;
  const span = (last.year - first.year) * 12 + last.month - first.month + 1;
  if (span < 1 || span > MAX_SPAN_MONTHS) return undefined;
  const months = { from: toMonth(first.year, first.month), to: toMonth(last.year, last.month) };
  if (first.day === undefined || last.day === undefined) return months;
  // Two dates: the exact days too (answer of user1, 10 Dec 2026), or nothing if one does not exist.
  const day = (p: Point) => `${toMonth(p.year ?? 0, p.month)}-${String(p.day).padStart(2, '0')}`;
  try {
    const [start, end] = [isoDate(day(first)), isoDate(day(last))];
    return start <= end ? { ...months, start, end } : undefined;
  } catch {
    return undefined;
  }
}

/** A «Periodo» cell: text and its months, or a date Excel made of «Gen 2023» (day 1 only). */
function readPeriod(cell: StatementCell | undefined): Read<{
  periodText?: string;
  from?: YearMonth;
  to?: YearMonth;
  startDate?: ISODate;
  endDate?: ISODate;
}> {
  const text = textOf(cell);
  if (text === undefined) return 'empty';
  if (cell?.t === 'd') {
    if (!cell.v.endsWith('-01')) return 'unread';
    const month = yearMonth(cell.v.slice(0, 7));
    return { value: { from: month, to: month } };
  }
  if (cell?.t !== 's') return 'unread';
  const span = parsePeriodText(text);
  if (span === undefined) return { value: { periodText: text } };
  const { from, to, start, end } = span;
  const days = start === undefined || end === undefined ? {} : { startDate: start, endDate: end };
  return { value: { periodText: text, from, to, ...days } };
}

function categoryOf(type: string): PastCategory | undefined {
  const name = fold(type);
  if (name === 'enel' || name.startsWith('elettric') || name === 'luce') return 'elettricita';
  if (name === 'gas' || name === 'acqua' || name === 'internet' || name === 'rifiuti') return name;
  if (name === 'tari') return 'rifiuti';
  if (name.startsWith('condomin') || name.startsWith('spese cond')) return 'condominio';
  return undefined;
}

/** Reads the cells of a row into `target`, listing in `unread` what has content but no value. */
function readRow<F extends string>(
  cells: readonly StatementCell[],
  columns: Map<F, number>,
  readers: { [K in F]?: (cell: StatementCell | undefined) => Read<unknown> },
  assign: (field: F, value: unknown) => void,
): F[] {
  const unread: F[] = [];
  for (const [field, column] of columns) {
    const read = readers[field]?.(cells[column]);
    if (read === undefined || read === 'empty') continue;
    if (read === 'unread') unread.push(field);
    else assign(field, read.value);
  }
  return unread;
}

function readBills(
  rows: readonly StatementCell[][],
  at: number,
  columns: Map<PastBillField, number>,
): PastBill[] {
  const bills: PastBill[] = [];
  const has = (cells: readonly StatementCell[], field: PastBillField) => {
    const column = columns.get(field);
    return column !== undefined && textOf(cells[column]) !== undefined;
  };
  for (let r = at + 1; r < rows.length; r += 1) {
    const cells = rows[r] ?? [];
    // A row of the template (only computed columns: «Importo finale» 0, a fee) is no bill.
    if (!(['code', 'type', 'amount'] as const).some((f) => has(cells, f))) continue;
    const bill: Record<string, unknown> = { row: r + 1 };
    const unread = readRow(
      cells,
      columns,
      {
        code: readText,
        type: readText,
        amount: readAmount,
        fee: readAmount,
        finalAmount: readAmount,
        dueDate: readDate,
        issueDate: readDate,
        period: readPeriod,
        note: readText,
      },
      (field, value) => {
        if (field === 'period') Object.assign(bill, value);
        else bill[field] = value;
        if (field === 'type') {
          const category = categoryOf(value as string);
          if (category !== undefined) bill.category = category;
        }
      },
    );
    bills.push(ordered(bill, BILL_ORDER, unread) as PastBill);
  }
  return bills;
}

const BILL_ORDER = [
  'row',
  'code',
  'type',
  'category',
  'amount',
  'fee',
  'finalAmount',
  'dueDate',
  'issueDate',
  'periodText',
  'from',
  'to',
  'startDate',
  'endDate',
  'note',
];
const SETTLEMENT_ORDER = [
  'row',
  'tenant',
  'room',
  'costs',
  'condoCosts',
  'periodText',
  'months',
  'forfait',
  'paid',
  'due',
];

/** The fields in a fixed order (the same JSON for the same row), `unread` last when any. */
function ordered(
  value: Record<string, unknown>,
  order: readonly string[],
  unread: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of order) if (value[key] !== undefined) out[key] = value[key];
  if (unread.length > 0) out.unread = [...unread];
  return out;
}

function readSettlements(
  rows: readonly StatementCell[][],
  at: number,
  columns: Map<PastSettlementField, number>,
): PastSettlement[] {
  const out: PastSettlement[] = [];
  for (let r = at + 1; r < rows.length; r += 1) {
    const cells = rows[r] ?? [];
    if (![...columns.values()].some((c) => textOf(cells[c]) !== undefined)) continue;
    const row: Record<string, unknown> = { row: r + 1 };
    const unread = readRow(
      cells,
      columns,
      {
        tenant: readText,
        room: readText,
        costs: readAmount,
        condoCosts: readAmount,
        period: readText,
        months: readText,
        forfait: readAmount,
        paid: readAmount,
        due: readAmount,
      },
      (field, value) => {
        row[field === 'period' ? 'periodText' : field] = value;
      },
    );
    out.push(ordered(row, SETTLEMENT_ORDER, unread) as PastSettlement);
  }
  return out;
}

function inOrder<F extends string>(
  columns: Map<F, number> | undefined,
  all: readonly [F, Matcher][],
): F[] {
  return columns === undefined ? [] : all.map(([f]) => f).filter((f) => columns.has(f));
}

/**
 * Reads the register of the bills and the sheet «Conguagli» of an owners' old Excel (plan 95).
 * The first sheet with each header is read; every other sheet is `ignored`.
 */
export function readPastWorkbook(table: StatementTable): PastWorkbookRead {
  const sheets: PastSheetRead[] = [];
  let bills: PastBill[] = [];
  let settlements: PastSettlement[] = [];
  let registerColumns: Map<PastBillField, number> | undefined;
  let settlementColumns: Map<PastSettlementField, number> | undefined;
  for (const sheet of table.sheets) {
    const register =
      registerColumns === undefined
        ? headerOf(sheet.rows, REGISTER, ['type', 'amount'])
        : undefined;
    if (register !== undefined) {
      registerColumns = register.columns;
      bills = readBills(sheet.rows, register.at, register.columns);
      sheets.push({ name: sheet.name, used: 'register', headerRow: register.at + 1 });
      continue;
    }
    const settlement =
      settlementColumns === undefined
        ? headerOf(sheet.rows, SETTLEMENTS, ['tenant'], ['paid', 'due'])
        : undefined;
    if (settlement !== undefined) {
      settlementColumns = settlement.columns;
      settlements = readSettlements(sheet.rows, settlement.at, settlement.columns);
      sheets.push({ name: sheet.name, used: 'settlements', headerRow: settlement.at + 1 });
      continue;
    }
    sheets.push({ name: sheet.name, used: 'ignored' });
  }
  const spans = bills.flatMap((b) =>
    b.from === undefined || b.to === undefined ? [] : [{ from: b.from, to: b.to }],
  );
  const read: PastWorkbookRead = {
    sheets,
    bills,
    settlements,
    columns: {
      register: inOrder(registerColumns, REGISTER),
      settlements: inOrder(settlementColumns, SETTLEMENTS),
    },
  };
  if (spans.length === 0) return read;
  const from = spans.map((s) => s.from).sort()[0] as YearMonth;
  const to = spans
    .map((s) => s.to)
    .sort()
    .at(-1) as YearMonth;
  return { ...read, proposal: { label: yearsLabel(from, to), from, to } };
}

/** «2024» for one year, «2024-25» for two or more (the last two digits of the last). */
export function yearsLabel(from: YearMonth, to: YearMonth): string {
  const [first, last] = [from.slice(0, 4), to.slice(0, 4)];
  return first === last ? first : `${first}-${last.slice(2)}`;
}
