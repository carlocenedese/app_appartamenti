/**
 * Picking the owners' year and type folders by name (plan 78): pure, the names are arguments.
 */
import { correctedReading } from './corrections';
import type { BillCorrections } from './corrections';
import type { ExtractionResult } from './extraction';
import { annualitaOf, type AnnualitaStart, type ISODate } from './period';

/** `AAAA-AAAA` of the lease year containing `date` (from `annualitaOf`). */
export function annualitaFolder(date: ISODate, start: AnnualitaStart): string {
  const [from, to] = annualitaOf(date, start).split('-');
  return `${from}-20${to}`;
}

// A two-digit pair next to another number is part of a date, not a range.
// Pairs are looked for at every position (also overlapping, as in `04_2025_2026`).
const PAIR =
  /(?<!\d)(?=(\d{4})\s*[-_]\s*(\d{4}|\d{2})(?!\d)|(?<!\d\s*[-_]\s*)(\d{2})\s*[-_]\s*(\d{2})(?!\d)(?!\s*[-_]\s*\d))/g;

function coversYear(name: string, y1: number, y2: number): boolean {
  for (const m of name.matchAll(PAIR)) {
    const year = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));
    const a = year(m[1] ?? m[3] ?? '');
    const b = year(m[2] ?? m[4] ?? '');
    if (a < b && a <= y1 && b >= y2) return true;
  }
  return false;
}

/** The only folder whose name holds a year range covering `annualita` (`AAAA-AAAA`), else `annualita`. */
export function yearFolderFor(names: readonly string[], annualita: string): string {
  const [y1, y2] = annualita.split('-').map(Number) as [number, number];
  const found = names.filter((n) => coversYear(n, y1, y2));
  return found.length === 1 ? (found[0] ?? annualita) : annualita;
}

const TYPE_WORDS: Record<string, readonly string[]> = {
  elettricita: ['elettric', 'luce', 'energia'],
  gas: ['gas'],
  internet: ['internet', 'fibra'],
  acqua: ['acqua', 'idric'],
  tari: ['rifiuti', 'tari'],
};

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The only subfolder named after the bill type, else `undefined`. */
export function typeFolderFor(names: readonly string[], category: string): string | undefined {
  const words = TYPE_WORDS[category];
  if (!words) return undefined;
  const re = new RegExp(`(?<!\\p{L})(?:${words.join('|')})`, 'u');
  const found = names.filter((n) => re.test(fold(n)));
  return found.length === 1 ? found[0] : undefined;
}

/**
 * The date that opens the file name of a bill, and its category; `undefined` for a TARI notice.
 * Plan 88: with `period`, its consumption period, which picks the year folders (answer 2 of user1).
 */
export function billFilingDate(
  result: ExtractionResult,
  corrections?: BillCorrections,
): { date: ISODate; category: string; period?: { start: ISODate; end: ISODate } } | undefined {
  const r = corrections ? correctedReading(result, corrections) : result;
  if (r.kind === 'tari' || !r.category) return undefined;
  const date = r.fields.issueDate?.value ?? r.fields.periodEnd?.value;
  const start = r.fields.periodStart?.value;
  const end = r.fields.periodEnd?.value;
  if (!date) return undefined;
  return {
    date,
    category: r.category,
    ...(start && end && start <= end ? { period: { start, end } } : {}),
  };
}

/**
 * Plan 88 (answer 2 of user1, 9 Dec 2026): the lease years (`AAAA-AAAA`) the days `start..end`
 * fall in, oldest first: one for a bill inside a year, two or more for a bill a cavallo.
 */
export function annualitaFolders(start: ISODate, end: ISODate, from: AnnualitaStart): string[] {
  const first = Number(annualitaFolder(start, from).slice(0, 4));
  const last = Number(annualitaFolder(end, from).slice(0, 4));
  const years: string[] = [];
  for (let y = first; y <= Math.max(first, last); y += 1)
    years.push(`${String(y)}-${String(y + 1)}`);
  return years;
}
