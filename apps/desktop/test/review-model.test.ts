import { describe, expect, it } from 'vitest';
import { ExtractionResultSchema, FIELD_LABELS } from '@bollette/core';
import type { ExtractionResult, ProposalCheck, RegistrationReason } from '@bollette/core';
import {
  bannerLines,
  correctionsFrom,
  parseAmount,
  parseDate,
  reviewFields,
} from '../src/review-model';

const source = { page: 1, box: [10, 20, 110, 40] as [number, number, number, number], text: 't' };
const field = (value: unknown, confidence = 'high') => ({ value, confidence, source });

function reading(over: Partial<ExtractionResult> = {}): ExtractionResult {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash: 'a'.repeat(64),
    fileName: 'gas.pdf',
    pages: 2,
    pageRange: [1, 2],
    status: 'da-confermare',
    profileId: 'p',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'gas',
    fields: {
      supplier: field('Gasnova'),
      number: field(null, 'missing'),
      dueDate: field('2026-12-20', 'medium'),
      periodStart: field('2026-10-01'),
      periodEnd: field('2026-10-31'),
      amount: field(4620),
    },
    parts: [],
    identifiers: [],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...over,
  });
}

describe('reviewFields', () => {
  it('writes what was read for the screen, with how sure and where', () => {
    const fields = reviewFields(reading());
    expect(fields.map((f) => [f.name, f.text, f.confidence, f.required])).toEqual([
      ['category', 'gas', 'high', true],
      ['supplier', 'Gasnova', 'high', true],
      ['number', '', 'missing', false],
      ['issueDate', '', 'missing', false],
      ['dueDate', '20/12/2026', 'medium', false],
      ['periodStart', '01/10/2026', 'high', true],
      ['periodEnd', '31/10/2026', 'high', true],
      ['amount', '€ 46,20', 'high', true],
    ]);
    expect(fields.find((f) => f.name === 'dueDate')?.source).toEqual({
      page: 1,
      box: [10, 20, 110, 40],
    });
    expect(fields.find((f) => f.name === 'number')?.help).toBe(
      'Se manca, Robin usa un identificativo interno.',
    );
    // The asterisk marks the required fields: no hint says a field is optional (R543).
    expect(fields.find((f) => f.name === 'issueDate')?.help).toBeUndefined();
    expect(fields.find((f) => f.name === 'dueDate')?.help).toBeUndefined();
  });
});

describe('parseAmount and parseDate', () => {
  it('reads Italian amounts in cents', () => {
    expect(parseAmount('€ 1.234,56')).toBe(123456);
    expect(parseAmount('46,2')).toBe(4620);
    expect(parseAmount('- € 63,00')).toBe(-6300);
    expect(parseAmount('46.20')).toBeUndefined();
    expect(parseAmount('4,621')).toBeUndefined();
    expect(parseAmount('')).toBeUndefined();
    // Past the exact integers: not an amount, instead of an exception further on.
    expect(parseAmount('90071992547409,92')).toBeUndefined();
    expect(parseAmount('99999999999999')).toBeUndefined();
    expect(parseAmount('-90071992547409,92')).toBeUndefined();
    expect(parseAmount('90071992547409,91')).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('reads real days only', () => {
    expect(parseDate('20/12/2026')).toBe('2026-12-20');
    // A year before 1000 keeps its four digits: the core takes no other form.
    expect(parseDate('01/01/0999')).toBe('0999-01-01');
    expect(parseDate('1/2/2027')).toBe('2027-02-01');
    expect(parseDate('2O/12/2026')).toBeUndefined();
    expect(parseDate('01 Mag 2025')).toBe('2025-05-01'); // R582
    expect(parseDate('31 Apr 2025')).toBeUndefined();
    expect(parseDate('31/11/2026')).toBeUndefined();
    expect(parseDate('29/02/2028')).toBe('2028-02-29');
    expect(parseDate('20/12/26')).toBeUndefined();
  });
});

describe('correctionsFrom', () => {
  const fields = reviewFields(reading());

  it('gives only the fields that changed, in the form of the core', () => {
    expect(correctionsFrom(fields, {})).toEqual({ corrections: {}, errors: [] });
    expect(
      correctionsFrom(fields, { dueDate: '21/12/2026', amount: '€ 47,00', number: 'RF-1' }),
    ).toEqual({
      corrections: { dueDate: '2026-12-21', amount: 4700, number: 'RF-1' },
      errors: [],
    });
  });

  it('says what to fix, field by field', () => {
    const { corrections, errors } = correctionsFrom(fields, {
      dueDate: '2O/12/2026',
      amount: 'tanto',
      supplier: ' ',
    });
    expect(corrections).toEqual({});
    expect(errors).toEqual([
      { name: 'supplier', message: 'Scrivi il fornitore.' },
      { name: 'dueDate', message: 'Scrivi una data come 20/12/2026.' },
      { name: 'amount', message: 'Scrivi un importo come 46,20.' },
    ]);
  });

  it('asks for the required fields not read, and checks the order of the period', () => {
    const empty = reviewFields(reading({ category: null, kind: 'bill' }));
    expect(correctionsFrom(empty, {}).errors).toEqual([
      { name: 'category', message: 'Scegli il tipo.' },
    ]);
    expect(correctionsFrom(fields, { periodEnd: '30/09/2026' }).errors).toEqual([
      { name: 'periodEnd', message: 'Il periodo finisce prima di cominciare.' },
    ]);
  });

  it('does not count as a correction a value written another way', () => {
    expect(
      correctionsFrom(fields, { amount: '46,2', dueDate: '20/12/2026', periodStart: '1/10/2026' }),
    ).toEqual({ corrections: {}, errors: [] });
    expect(correctionsFrom(fields, { amount: '€46,20' }).corrections).toEqual({});
  });

  it('takes a credit note and thousands', () => {
    expect(correctionsFrom(fields, { amount: '- € 1.234,50' }).corrections).toEqual({
      amount: -123450,
    });
    expect(correctionsFrom(fields, { amount: '1,234' }).errors).toEqual([
      { name: 'amount', message: 'Scrivi un importo come 46,20.' },
    ]);
  });

  it('puts under its field, without throwing, what the schema of the core refuses', () => {
    expect(correctionsFrom(fields, { amount: '99999999999999' }).errors).toEqual([
      { name: 'amount', message: 'Scrivi un importo come 46,20.' },
    ]);
    expect(correctionsFrom(fields, { category: 'boh' })).toEqual({
      corrections: {},
      errors: [{ name: 'category', message: 'Valore non accettato.' }],
    });
  });
});

describe('bannerLines (R543)', () => {
  const STATUS = 'Lettura da confermare: fornitore nuovo o cambiato, o campi dubbi.';
  const RAW = 'La lettura è «da-confermare», non «riconosciuta».';
  const status: RegistrationReason = {
    kind: 'check',
    check: { code: 'status', severity: 'warn', message: STATUS, about: { what: 'to-confirm' } },
    message: STATUS,
  };
  const raw: RegistrationReason = { kind: 'reading-status', status: 'da-confermare', message: RAW };
  const unread = (field: 'number' | 'dueDate' | 'consumption'): RegistrationReason => ({
    kind: 'field',
    field,
    state: 'not-read',
    message: `Il campo «${FIELD_LABELS[field]}» non è stato letto.`,
  });
  const other = (message: string): RegistrationReason => ({ kind: 'ocr', message });

  it('says the status once, and the fields not read in one line', () => {
    expect(bannerLines([raw, unread('number'), status])).toEqual({
      shown: ['1 campo non letto: numero', STATUS],
      more: [],
    });
    // Without the line that says it in words, the status stays.
    expect(bannerLines([raw])).toEqual({ shown: [RAW], more: [] });
    expect(bannerLines([unread('number'), unread('dueDate'), unread('consumption')]).shown).toEqual(
      ['3 campi non letti: numero, scadenza e consumo'],
    );
  });

  it('past three lines shows the fields line, or the first, and keeps the others', () => {
    const others = ['Uno.', 'Due.', 'Tre.'];
    expect(bannerLines([...others.map(other), unread('number'), unread('dueDate')])).toEqual({
      shown: ['2 campi non letti: numero e scadenza'],
      more: others,
    });
    expect(bannerLines([...others, 'Quattro.'].map(other))).toEqual({
      shown: ['Uno.'],
      more: ['Due.', 'Tre.', 'Quattro.'],
    });
    expect(bannerLines(others.map(other))).toEqual({ shown: others, more: [] });
  });

  it('adds the checks no reason says, once (plan 106: by the check, not its sentence)', () => {
    const alarm: ProposalCheck = {
      code: 'consumption-alarm',
      severity: 'warn',
      message: 'Allarme.',
    };
    const ok: ProposalCheck = { code: 'apartment-codes', severity: 'ok', message: 'Codice ok.' };
    const said: RegistrationReason = { kind: 'check', check: alarm, message: 'Allarme.' };
    expect(bannerLines([other('Uno.')], [alarm, ok]).shown).toEqual(['Uno.', 'Allarme.']);
    expect(bannerLines([said], [alarm]).shown).toEqual(['Allarme.']);
    const failed: ProposalCheck = { code: 'kind', severity: 'fail', message: 'Tipo no.' };
    const nothing: RegistrationReason = {
      kind: 'nothing',
      failed: [failed],
      message: 'Nessun documento da registrare. Tipo no.',
    };
    expect(bannerLines([nothing], [failed]).shown).toEqual([
      'Nessun documento da registrare. Tipo no.',
    ]);
  });
});
