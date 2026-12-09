import { describe, expect, it } from 'vitest';
import {
  ExtractionResultSchema,
  annualitaFolder,
  annualitaFolders,
  billFilingDate,
  isoDate,
  typeFolderFor,
  yearFolderFor,
} from '../src/index';
import type { ExtractionResult } from '../src/index';

const Y = '2025-2026';
const field = (value: unknown) => ({
  value,
  confidence: 'high',
  source: { page: 1, box: [10, 20, 110, 40], text: 'testo' },
});

function result(overrides: Record<string, unknown> = {}, fields: Record<string, unknown> = {}) {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash: 'a'.repeat(64),
    fileName: 'bolletta.pdf',
    pages: 2,
    pageRange: [1, 2],
    status: 'riconosciuta',
    profileId: 'prof-1',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'elettricita',
    fields: {
      supplier: field('Fornitore Luce'),
      number: field('2026/0042'),
      issueDate: field('2026-11-05'),
      dueDate: field('2026-11-25'),
      periodStart: field('2026-09-01'),
      periodEnd: field('2026-10-31'),
      amount: field(9846),
      ...fields,
    },
    parts: [],
    identifiers: [],
    checks: [{ code: 'total-matches-items', ok: true, message: 'Il totale torna.' }],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...overrides,
  }) as ExtractionResult;
}

describe('yearFolderFor', () => {
  it.each([
    [['01.2025-2026', '99.Old'], '01.2025-2026'],
    [['2025 - 2026'], '2025 - 2026'],
    [['03.Bollette 25-26', 'Bollette vecchie'], '03.Bollette 25-26'],
    [['04_2025_2026'], '04_2025_2026'],
    [['2024 - 2027'], '2024 - 2027'],
    [['24-27'], '24-27'],
    [['02.2025-26'], '02.2025-26'],
    [['25.Bollette 25-26'], '25.Bollette 25-26'],
    [['2025', '01.2025', '99.Old', 'Bollette vecchie'], Y],
    [['Foto 2025-11-03'], Y],
    [['01.2024-2025', '02.2026-2027'], Y],
    [['01.2025-2026', '2024 - 2027'], Y],
    [['2025-2026', '03.Bollette 25-26'], '2025-2026'],
    [['04_2025_2026', '05_2026_2027'], '04_2025_2026'],
    [[], Y],
    [['Foto 2025-11-27'], Y],
    [['Scan 03-11-26'], Y],
    [['2025-12-30'], Y],
    [['2025-2026-2027'], '2025-2026-2027'],
    [['01-2025-2026'], '01-2025-2026'],
  ])('%j -> %s', (names, expected) => {
    expect(yearFolderFor(names, Y)).toBe(expected);
  });
});

describe('typeFolderFor', () => {
  it.each([
    [['01.Elettricità', '02.Gas', '99.Old'], 'elettricita', '01.Elettricità'],
    [['01.ELETTRICITA'], 'elettricita', '01.ELETTRICITA'],
    [['03. Luce'], 'elettricita', '03. Luce'],
    [['02. Gas', '03. Enel'], 'elettricita', undefined],
    [['02. Gas'], 'gas', '02. Gas'],
    [['06.Fibra'], 'internet', '06.Fibra'],
    [['05.Servizio idrico'], 'acqua', '05.Servizio idrico'],
    [['04.Tari'], 'tari', '04.Tari'],
    [['Rifiuti'], 'tari', 'Rifiuti'],
    [['Riservato_proprietari'], 'tari', undefined],
    [['Luce', 'Energia'], 'elettricita', undefined],
    [['Altro'], 'altro', undefined],
    [['02.Gas'], 'condominio', undefined],
  ])('%j %s -> %s', (names, category, expected) => {
    expect(typeFolderFor(names, category)).toBe(expected);
  });
});

describe('annualitaFolder', () => {
  it('names the lease year with four digits', () => {
    expect(annualitaFolder(isoDate('2026-09-30'), { month: 10, day: 1 })).toBe('2025-2026');
    expect(annualitaFolder(isoDate('2026-10-01'), { month: 10, day: 1 })).toBe('2026-2027');
    expect(annualitaFolder(isoDate('2026-10-10'), { month: 10, day: 15 })).toBe('2025-2026');
  });
});

describe('annualitaFolders (plan 88)', () => {
  const october = { month: 10, day: 1 } as const;
  it('gives the lease year of a bill inside one, and each year of a bill a cavallo', () => {
    expect(annualitaFolders(isoDate('2026-10-01'), isoDate('2026-10-31'), october)).toEqual([
      '2026-2027',
    ]);
    expect(annualitaFolders(isoDate('2026-09-01'), isoDate('2026-10-31'), october)).toEqual([
      '2025-2026',
      '2026-2027',
    ]);
    expect(annualitaFolders(isoDate('2024-09-30'), isoDate('2026-10-01'), october)).toEqual([
      '2023-2024',
      '2024-2025',
      '2025-2026',
      '2026-2027',
    ]);
  });
  it('reads the day the year starts on, not only the month', () => {
    const mid = { month: 10, day: 15 } as const;
    expect(annualitaFolders(isoDate('2026-10-01'), isoDate('2026-10-14'), mid)).toEqual([
      '2025-2026',
    ]);
    expect(annualitaFolders(isoDate('2026-10-01'), isoDate('2026-10-31'), mid)).toEqual([
      '2025-2026',
      '2026-2027',
    ]);
  });
});

describe('billFilingDate', () => {
  it('uses the issue date, else the period end, with the consumption period (plan 88)', () => {
    expect(billFilingDate(result())).toEqual({
      date: '2026-11-05',
      category: 'elettricita',
      period: { start: '2026-09-01', end: '2026-10-31' },
    });
    const noIssue = result({}, { issueDate: undefined });
    expect(billFilingDate(noIssue)?.date).toBe('2026-10-31');
    // No start, or a period backwards: no period, the date alone.
    expect(billFilingDate(result({}, { periodStart: undefined }))).toEqual({
      date: '2026-11-05',
      category: 'elettricita',
    });
    expect(
      billFilingDate(result(), { periodStart: isoDate('2026-12-01') })?.period,
    ).toBeUndefined();
  });
  it('gives nothing for a TARI notice', () => {
    expect(
      billFilingDate(result({ kind: 'tari', documentKind: 'tari', category: null })),
    ).toBeUndefined();
  });
  it('reads the corrections', () => {
    expect(billFilingDate(result(), { issueDate: isoDate('2026-09-20') })?.date).toBe('2026-09-20');
  });
  it('gives nothing without category or dates', () => {
    expect(billFilingDate(result({ category: null }))).toBeUndefined();
    const none = result({}, { issueDate: undefined, periodEnd: undefined });
    expect(billFilingDate(none)).toBeUndefined();
  });
});
