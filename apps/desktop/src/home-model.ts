/**
 * From the counts of the core's dashboard to what the Home shows: the rows of «Cose da fare», the
 * level of each apartment and its card. The core gives counts by code and no severity (R204); the
 * levels here are the rule of spec §10 as confirmed by user1 (R415) and set on 4 December 2026
 * (variant A, R476): late only for what is past its date, to do for the rest, in order when there
 * is nothing.
 */
import type { ApartmentDashboard, Cents, SettlementStatusRow } from '@bollette/core';
import { routeHash } from './shell';
import type { ApartmentTab } from './shell';
import { TEXT } from './home-model.text';

export type Level = 'ok' | 'todo' | 'late';

export interface HomeRow {
  level: Exclude<Level, 'ok'>;
  icon: 'review' | 'deadlines' | 'apartments' | 'taxes';
  title: string;
  /** What there is to do, in words; empty when the title says it all. */
  detail: string;
  action: string;
  href: string;
}

export interface HomeCard {
  apartmentId: string;
  name: string;
  level: Level;
  label: string;
  /** R570: what there is to do, one line each, shown on hover over the label; absent when nothing. */
  todo?: string[];
  href: string;
  /** #35: the cash balance of the apartment's account; absent without an account. */
  cash?: Cents;
}

export interface HomeModel {
  /** Every row, the late ones first; the view shows the first few. */
  rows: HomeRow[];
  cards: HomeCard[];
  /** Documents and movements waiting in «Da rivedere», over all apartments. */
  reviewCount: number;
  /** The two parts of `reviewCount`, for the tabs of «Da rivedere» (R606 F). */
  review?: { documents: number; movements: number };
  /**
   * R518 (R510 d, user1: «Inquilini»): «Affitti: n su m in regola», as «Affitti» counts it,
   * summed; absent when nobody has a month up to today.
   */
  rents?: { text: string; href: string };
}

const DOCUMENT = 'documento-da-rivedere';
const MOVEMENT = 'movimento-senza-uso';
// Counts that ask for nothing now: what describes the period, and what is not due yet (the core
// counts every state that is not done). No row, no level.
const NO_ACTION = new Set([
  'conguaglio:voci-in-attesa',
  'conguaglio:mesi-senza-inquilini',
  'scadenza:da-pagare',
  // No statement covers the due date: true of every instalment still to come. A late one is
  // counted as late anyway (R436).
  'scadenza-controllo:periodo-senza-estratto',
  'condominio:in-programma',
  'condominio:in-attesa',
]);
// Past its date, besides `:in-ritardo`: an instalment past its due date with no debit, and a rent
// not collected. A movement not used and `consumi:rosso` are to do (R476).
const LATE = new Set(['condominio:senza-addebito', 'conguaglio:canone-non-incassato']);

/** The level a count above zero of `code` gives; `undefined` when it asks for no action. */
export function codeLevel(code: string): Exclude<Level, 'ok'> | undefined {
  if (NO_ACTION.has(code)) return undefined;
  return code.endsWith(':in-ritardo') || LATE.has(code) ? 'late' : 'todo';
}

const MERGED = ['scadenza-controllo', 'contratto'];

interface Family {
  prefixes: readonly string[];
  icon: HomeRow['icon'];
  /** Its title, the title without the apartment (R570) and its button. */
  words: (typeof TEXT.families)[keyof typeof TEXT.families];
  /** The tab of the apartment the row opens, or a page of the side bar. */
  target: ApartmentTab | 'scadenze' | 'tasse';
}

const FAMILIES: readonly Family[] = [
  {
    prefixes: ['scadenza', 'scadenza-controllo'],
    icon: 'deadlines',
    words: TEXT.families.deadlines,
    target: 'scadenze',
  },
  {
    prefixes: ['conguaglio'],
    icon: 'apartments',
    words: TEXT.families.settlement,
    target: 'conguaglio',
  },
  {
    prefixes: ['caparra', 'contratto', 'presenza', 'modulo'],
    icon: 'apartments',
    words: TEXT.families.tenants,
    target: 'inquilini',
  },
  {
    prefixes: ['condominio'],
    icon: 'apartments',
    words: TEXT.families.condo,
    target: 'condominio',
  },
  {
    prefixes: ['tasse'],
    icon: 'taxes',
    words: TEXT.families.taxes,
    target: 'tasse',
  },
  {
    prefixes: ['consumi'],
    icon: 'apartments',
    words: TEXT.families.consumption,
    target: 'bollette',
  },
];
// A code of a family this version does not know is shown, never dropped.
const OTHER: Family = {
  prefixes: [],
  icon: 'apartments',
  words: TEXT.families.other,
  target: 'affitti',
};

const prefixOf = (code: string): string => code.split(':', 1)[0] ?? code;

function familyRow(
  family: Family,
  apartment: { id: string; name: string },
  codes: [string, number][],
  period: string,
): HomeRow {
  // Codes told as one are summed; then the late ones first, each group in the order of the core.
  const sums = new Map<string, { n: number; late: boolean }>();
  for (const [code, n] of codes) {
    const key = MERGED.find((prefix) => code.startsWith(`${prefix}:`)) ?? code;
    const sum = sums.get(key) ?? { n: 0, late: false };
    sums.set(key, { n: sum.n + n, late: sum.late || codeLevel(code) === 'late' });
  }
  const phrases = [...sums]
    .sort(([, a], [, b]) => Number(b.late) - Number(a.late))
    .map(([key, { n }]) => {
      // The code comes from data: any string, so the typed tables are read as partial ones.
      const phrases: Partial<Record<string, (n: number) => string>> = TEXT.phrases;
      const states: Partial<Record<string, (n: number) => string>> = TEXT.states;
      const phrase = phrases[key] ?? states[key.slice(key.indexOf(':') + 1)];
      return phrase === undefined ? TEXT.toCheck(n) : phrase(n);
    });
  const { target } = family;
  return {
    level: [...sums.values()].some((sum) => sum.late) ? 'late' : 'todo',
    icon: family.icon,
    title: family.words.title(apartment.name, period),
    detail: phrases.join(' · '),
    action: family.words.action,
    href:
      target === 'scadenze' || target === 'tasse'
        ? routeHash({ page: target })
        : routeHash({
            page: 'appartamento',
            apartmentId: apartment.id,
            tab: target,
            // The row names one period: its link opens that one.
            ...(target === 'conguaglio' && period !== '' ? { period: period.trim() } : {}),
          }),
  };
}

export function homeModel(input: {
  apartments: readonly { id: string; name: string }[];
  dashboard: { apartments: ApartmentDashboard[]; settlements: SettlementStatusRow[] };
  rents?: { n: number; of: number };
  cash?: Readonly<Record<string, Cents>>;
}): HomeModel {
  const { dashboard } = input;
  const rows: HomeRow[] = [];
  const cards: HomeCard[] = [];
  let documents = 0;
  let movements = 0;

  for (const apartment of input.apartments) {
    const counts = Object.entries(
      dashboard.apartments.find((a) => a.apartmentId === apartment.id)?.counts ?? {},
    ).filter(([code, n]) => n > 0 && codeLevel(code) !== undefined);
    const own: HomeRow[] = [];
    // R570: the lines of the hover hint, each family's title without the apartment's name.
    const lines: string[] = [];
    for (const family of [...FAMILIES, OTHER]) {
      const codes = counts.filter(([code]) =>
        family === OTHER
          ? code !== DOCUMENT &&
            code !== MOVEMENT &&
            !FAMILIES.some((known) => known.prefixes.includes(prefixOf(code)))
          : family.prefixes.includes(prefixOf(code)),
      );
      if (codes.length === 0) continue;
      const periods = dashboard.settlements.filter((s) => s.apartmentId === apartment.id);
      const [only] = periods;
      const period = periods.length === 1 && only !== undefined ? ` ${only.periodLabel}` : '';
      const row = familyRow(family, apartment, codes, period);
      own.push(row);
      lines.push(`${family.words.line(period)}: ${row.detail}`);
    }
    const ownDocuments = counts.find(([code]) => code === DOCUMENT)?.[1] ?? 0;
    const ownMovements = counts.find(([code]) => code === MOVEMENT)?.[1] ?? 0;
    documents += ownDocuments;
    movements += ownMovements;
    rows.push(...own);

    const things = own.length + (ownDocuments + ownMovements > 0 ? 1 : 0);
    const late = own.some((row) => row.level === 'late');
    if (ownDocuments + ownMovements > 0) lines.push(TEXT.reviewLine(ownDocuments, ownMovements));
    cards.push({
      apartmentId: apartment.id,
      name: apartment.name,
      level: things === 0 ? 'ok' : late ? 'late' : 'todo',
      label: things === 0 ? TEXT.allInOrder : late ? TEXT.late(things) : TEXT.todo(things),
      ...(lines.length === 0 ? {} : { todo: lines }),
      href: routeHash({ page: 'appartamento', apartmentId: apartment.id, tab: 'affitti' }),
      ...(input.cash?.[apartment.id] === undefined ? {} : { cash: input.cash[apartment.id] }),
    });
  }

  const reviewCount = documents + movements;
  if (reviewCount > 0) {
    rows.unshift({
      level: 'todo',
      icon: 'review',
      title: TEXT.reviewTitle(documents, movements),
      detail: '',
      action: TEXT.review,
      href: routeHash({ page: 'da-rivedere' }),
    });
  }
  // Stable: within a level «Da rivedere» first, then the apartments and families in their order.
  rows.sort((a, b) => Number(b.level === 'late') - Number(a.level === 'late'));
  const { rents } = input;
  const [only] = input.apartments;
  return {
    rows,
    cards,
    reviewCount,
    review: { documents, movements },
    ...(rents === undefined || rents.of === 0
      ? {}
      : {
          rents: {
            text: TEXT.rents(rents.n, rents.of),
            href: routeHash(
              input.apartments.length === 1 && only !== undefined
                ? { page: 'appartamento', apartmentId: only.id, tab: 'affitti' }
                : { page: 'appartamenti' },
            ),
          },
        }),
  };
}
