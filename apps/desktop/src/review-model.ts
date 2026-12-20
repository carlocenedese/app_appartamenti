/**
 * «Da rivedere · Documenti» (Figma 03), the pure part: the fields of a bill as the screen shows
 * them (what was read, how sure, where), and what the person typed back as corrections for the
 * core (plan 30, R418). Amounts in integer cents, dates `YYYY-MM-DD`; the screen writes
 * `€ 46,20` and `gg/mm/aaaa`, and reads them back here, never computing anything else.
 */
import { BillCorrectionsSchema, FIELD_LABELS, formatEuro, italianDate } from '@bollette/core';
import type {
  BillCorrections,
  ExtractionResult,
  ProposalCheck,
  RegistrationReason,
} from '@bollette/core';
import { list } from './view-util';

export type FieldName =
  | 'category'
  | 'supplier'
  | 'number'
  | 'issueDate'
  | 'dueDate'
  | 'periodStart'
  | 'periodEnd'
  | 'amount';

export interface ReviewField {
  name: FieldName;
  label: string;
  required: boolean;
  /** What the input shows: the value read, written for the screen; empty when none. */
  text: string;
  /** `high`: read with certainty; `medium` or `missing`: to check. */
  confidence: 'high' | 'medium' | 'missing';
  /** Where it was read (top-left points), to highlight it on the PDF. */
  source?: { page: number; box: [number, number, number, number] };
  help?: string;
}

export const CATEGORY_LABELS: Record<string, string> = {
  elettricita: 'Luce',
  gas: 'Gas',
  acqua: 'Acqua',
  internet: 'Internet',
  altro: 'Altro',
};

const LABELS: Record<FieldName, string> = {
  category: 'Tipo',
  supplier: 'Fornitore',
  number: 'Numero fattura',
  issueDate: 'Data di emissione',
  dueDate: 'Scadenza',
  periodStart: 'Inizio del periodo',
  periodEnd: 'Fine del periodo',
  amount: 'Importo',
};
const REQUIRED = new Set<FieldName>(['category', 'supplier', 'periodStart', 'periodEnd', 'amount']);
/** What a required field left empty says. */
const MISSING: Partial<Record<FieldName, string>> = {
  category: 'Scegli il tipo.',
  supplier: 'Scrivi il fornitore.',
  periodStart: "Scrivi l'inizio del periodo.",
  periodEnd: 'Scrivi la fine del periodo.',
  amount: "Scrivi l'importo.",
};
const DATES = new Set<FieldName>(['issueDate', 'dueDate', 'periodStart', 'periodEnd']);
const ORDER: readonly FieldName[] = [
  'category',
  'supplier',
  'number',
  'issueDate',
  'dueDate',
  'periodStart',
  'periodEnd',
  'amount',
];

/** A TARI notice: confirmed as read (R418), its fields are shown and not changed. */
export const isTari = (result: ExtractionResult): boolean =>
  result.kind === 'tari' || result.documentKind === 'tari';

/** `2026-12-20` → `20/12/2026`. */
export const screenDate = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** The fields of the reading, in the order of the screen. */
export function reviewFields(result: ExtractionResult): ReviewField[] {
  return ORDER.map((name): ReviewField => {
    if (name === 'category') {
      return {
        name,
        label: LABELS[name],
        required: true,
        text: result.category ?? '',
        confidence: result.category === null ? 'missing' : 'high',
      };
    }
    const field = result.fields[name];
    const value = field?.confidence === 'missing' ? null : (field?.value ?? null);
    const text =
      value === null
        ? ''
        : name === 'amount'
          ? formatEuro(value as never)
          : DATES.has(name)
            ? screenDate(String(value))
            : String(value);
    return {
      name,
      label: LABELS[name],
      required: REQUIRED.has(name),
      text,
      confidence: value === null ? 'missing' : (field?.confidence ?? 'missing'),
      ...(field?.source === undefined || field.source === null
        ? {}
        : { source: { page: field.source.page, box: field.source.box } }),
      // An empty number: what Robin does without it (the asterisk marks what is required, R543).
      ...(value === null && name === 'number'
        ? { help: 'Se manca, Robin usa un identificativo interno.' }
        : {}),
    };
  });
}

/**
 * The lines of «Da controllare prima di confermare» (R543), from the reasons of the core and the
 * checks no reason says already: the status by its name goes when «Lettura da confermare…» says it
 * in words; the fields not read are one line, where the first was. Past three lines only that
 * line (or the first) is `shown`, the others are `more`.
 */
export function bannerLines(
  reasons: readonly RegistrationReason[],
  checks: readonly ProposalCheck[] = [],
): { shown: string[]; more: string[] } {
  // A reason of a document with nothing to register already holds its failed checks.
  const said = new Set(
    reasons.flatMap((r) => (r.kind === 'check' ? [r.check] : r.kind === 'nothing' ? r.failed : [])),
  );
  const all: RegistrationReason[] = [
    ...reasons,
    ...checks
      .filter((c) => c.severity !== 'ok' && !said.has(c))
      .map((check): RegistrationReason => ({ kind: 'check', check, message: check.message })),
  ];
  const worded = all.some((r) => r.kind === 'check' && r.check.about?.what === 'to-confirm');
  const kept = all.filter((r) => !(worded && r.kind === 'reading-status'));
  const notRead = (r: RegistrationReason) => r.kind === 'field' && r.state === 'not-read';
  const unread = kept.flatMap((r) =>
    r.kind === 'field' && notRead(r) ? [FIELD_LABELS[r.field]] : [],
  );
  const fields =
    unread.length === 0
      ? ''
      : unread.length === 1
        ? `1 campo non letto: ${list(unread)}`
        : `${String(unread.length)} campi non letti: ${list(unread)}`;
  const first = kept.findIndex(notRead);
  const joined = [
    ...new Set(kept.flatMap((r, i) => (!notRead(r) ? [r.message] : i === first ? [fields] : []))),
  ];
  if (joined.length <= 3) return { shown: joined, more: [] };
  const top = unread.length > 0 ? fields : (joined[0] ?? '');
  return { shown: [top], more: joined.filter((l) => l !== top) };
}

/** `€ 1.234,56`, `1234,56`, `-63` → cents; `undefined` when it is not an amount. */
export function parseAmount(text: string): number | undefined {
  const t = text.replace(/€/g, '').replace(/\s+/g, '');
  // A dot only between groups of three digits (`1.234`): `46.20` is not an Italian amount.
  const match = /^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(t);
  if (match === null) return undefined;
  const units = Number((match[2] ?? '').replace(/\./g, ''));
  const cents = units * 100 + Number((match[3] ?? '').padEnd(2, '0'));
  // Past the exact integers of JavaScript it is no longer an amount in cents.
  if (!Number.isSafeInteger(cents)) return undefined;
  return match[1] === '-' ? -cents : cents;
}

/** `20/12/2026` (or `20/12/26` is refused) → `2026-12-20`; `undefined` when not a real day. */
export function parseDate(text: string): string | undefined {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (match === null) return italianDate(text); // `01 Mag 2025` (R582)
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export type FieldError = { name: FieldName; message: string };

/** The error of a period that ends before it starts: it is of the two dates together. */
export const PERIOD_ORDER = 'Il periodo finisce prima di cominciare.';

/**
 * What the person typed, compared with what was read: the corrections for the core (only the
 * fields that changed), or the errors to show under the fields. An empty optional field keeps
 * what was read (the core has no «clear»).
 */
export function correctionsFrom(
  fields: readonly ReviewField[],
  typed: Partial<Record<FieldName, string>>,
): { corrections: BillCorrections; errors: FieldError[] } {
  const out: Record<string, unknown> = {};
  const errors: FieldError[] = [];
  for (const field of fields) {
    const text = (typed[field.name] ?? field.text).trim();
    if (sameValue(field, text)) {
      if (field.required && text === '') {
        errors.push({ name: field.name, message: MISSING[field.name] ?? 'Campo obbligatorio.' });
      }
      continue;
    }
    if (text === '') {
      if (field.required)
        errors.push({ name: field.name, message: MISSING[field.name] ?? 'Campo obbligatorio.' });
      continue;
    }
    if (field.name === 'amount') {
      const amount = parseAmount(text);
      if (amount === undefined) {
        errors.push({ name: field.name, message: 'Scrivi un importo come 46,20.' });
      } else out.amount = amount;
    } else if (DATES.has(field.name)) {
      const iso = parseDate(text);
      if (iso === undefined) {
        errors.push({ name: field.name, message: 'Scrivi una data come 20/12/2026.' });
      } else out[field.name] = iso;
    } else {
      out[field.name] = text;
    }
  }
  const start = (out.periodStart as string | undefined) ?? isoOf(fields, 'periodStart');
  const end = (out.periodEnd as string | undefined) ?? isoOf(fields, 'periodEnd');
  // Only between two dates that read: a date with its own error keeps that one.
  const unread = errors.some((e) => e.name === 'periodStart' || e.name === 'periodEnd');
  if (!unread && start !== undefined && end !== undefined && end < start) {
    errors.push({ name: 'periodEnd', message: PERIOD_ORDER });
  }
  if (errors.length > 0) return { corrections: {}, errors };
  // Whatever the core's schema still refuses goes under its field, never as an exception.
  const parsed = BillCorrectionsSchema.safeParse(out);
  if (parsed.success) return { corrections: parsed.data, errors };
  const refused = fields
    .map((f) => f.name)
    .filter((name) => parsed.error.issues.some((issue) => issue.path[0] === name));
  // Never an empty list: no errors would let the form go on unchecked.
  const names: FieldName[] = refused.length > 0 ? refused : ['amount'];
  return {
    corrections: {},
    errors: names.map((name) => ({ name, message: 'Valore non accettato.' })),
  };
}

/** Whether `text` says what was read, however it is written (`46,2` is `€ 46,20`). */
function sameValue(field: ReviewField, text: string): boolean {
  const read = field.text.trim();
  if (text === read) return true;
  if (read === '' || text === '') return false;
  if (field.name === 'amount')
    return parseAmount(text) !== undefined && parseAmount(text) === parseAmount(read);
  if (DATES.has(field.name))
    return parseDate(text) !== undefined && parseDate(text) === parseDate(read);
  return false;
}

function isoOf(fields: readonly ReviewField[], name: FieldName): string | undefined {
  const text = fields.find((f) => f.name === name)?.text;
  return text === undefined || text === '' ? undefined : parseDate(text);
}
