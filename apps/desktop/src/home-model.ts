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

const count = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

// What a count means in words. Keys are codes, or the prefix for the codes told as one.
const PHRASES: Record<string, (n: number) => string> = {
  'scadenza-controllo': (n) => `${String(n)} da controllare`,
  'conguaglio:da-inviare': (n) => (n === 1 ? 'da inviare' : `${String(n)} da inviare`),
  'conguaglio:da-saldare': (n) => count(n, 'inquilino da saldare', 'inquilini da saldare'),
  'conguaglio:differenza-da-saldare': (n) =>
    count(n, 'differenza da saldare', 'differenze da saldare'),
  'conguaglio:supplementare': (n) =>
    count(n, 'conguaglio supplementare da fare', 'conguagli supplementari da fare').replace(
      /^1 /,
      '',
    ),
  'conguaglio:dati-cambiati': (n) =>
    n === 1
      ? 'dati cambiati dopo la chiusura'
      : `dati cambiati dopo la chiusura in ${String(n)} periodi`,
  'conguaglio:non-calcolabile': (n) =>
    n === 1 ? 'non calcolabile' : `${String(n)} periodi non calcolabili`,
  'conguaglio:forfait-da-verificare': (n) => `${String(n)} forfait da verificare`,
  'conguaglio:canone-non-incassato': (n) =>
    count(n, 'canone non incassato', 'canoni non incassati'),
  contratto: (n) => count(n, 'contratto da controllare', 'contratti da controllare'),
  'caparra:mancante': (n) => count(n, 'caparra mancante', 'caparre mancanti'),
  'caparra:diversa': (n) => count(n, 'caparra di importo diverso', 'caparre di importo diverso'),
  'caparra:non-impostata': (n) => count(n, 'caparra da impostare', 'caparre da impostare'),
  'modulo:firmato-mancante': (n) => count(n, 'modulo firmato mancante', 'moduli firmati mancanti'),
  'modulo:file-da-sistemare': (n) => count(n, 'file da sistemare', 'file da sistemare'),
  'presenza:oltre-il-contratto': (n) =>
    count(n, 'presenza oltre il contratto', 'presenze oltre il contratto'),
  'condominio:recupero-oltre-spesa': (n) =>
    count(n, 'rata con recupero oltre la spesa', 'rate con recupero oltre la spesa'),
  'condominio:senza-addebito': (n) =>
    count(n, 'rata scaduta senza addebito', 'rate scadute senza addebito'),
  'condominio:importo-diverso': (n) =>
    count(n, 'rata di importo diverso', 'rate di importo diverso'),
  'condominio:duplicato': (n) => count(n, 'rata addebitata due volte', 'rate addebitate due volte'),
  'tasse:discrepanza': (n) => count(n, 'discrepanza', 'discrepanze'),
  'tasse:stima-mancante': (n) => (n === 1 ? 'stima mancante' : `${String(n)} stime mancanti`),
  'consumi:giallo': (n) => count(n, 'consumo sopra la media', 'consumi sopra la media'),
  'consumi:rosso': (n) => count(n, 'consumo molto sopra la media', 'consumi molto sopra la media'),
};
// For the states shared by deadlines, condominium and taxes.
const STATE_PHRASES: Record<string, (n: number) => string> = {
  'in-ritardo': (n) => `${String(n)} in ritardo`,
  'in-scadenza': (n) => `${String(n)} in scadenza`,
  'da-verificare': (n) => `${String(n)} da verificare`,
};
const MERGED = ['scadenza-controllo', 'contratto'];

interface Family {
  prefixes: readonly string[];
  icon: HomeRow['icon'];
  title: (apartment: string, period: string) => string;
  action: string;
  /** The tab of the apartment the row opens, or a page of the side bar. */
  target: ApartmentTab | 'scadenze' | 'tasse';
}

const FAMILIES: readonly Family[] = [
  {
    prefixes: ['scadenza', 'scadenza-controllo'],
    icon: 'deadlines',
    title: (a) => `Scadenze di ${a}`,
    action: 'Apri le scadenze',
    target: 'scadenze',
  },
  {
    prefixes: ['conguaglio'],
    icon: 'apartments',
    title: (a, period) => `Conguaglio${period} di ${a}`,
    action: 'Apri il conguaglio',
    target: 'conguaglio',
  },
  {
    prefixes: ['caparra', 'contratto', 'presenza', 'modulo'],
    icon: 'apartments',
    title: (a) => `Inquilini e contratti di ${a}`,
    action: 'Apri gli inquilini',
    target: 'inquilini',
  },
  {
    prefixes: ['condominio'],
    icon: 'apartments',
    title: (a) => `Condominio di ${a}`,
    action: 'Apri il condominio',
    target: 'condominio',
  },
  {
    prefixes: ['tasse'],
    icon: 'taxes',
    title: (a) => `Tasse e stime di ${a}`,
    action: 'Apri le tasse',
    target: 'tasse',
  },
  {
    prefixes: ['consumi'],
    icon: 'apartments',
    title: (a) => `Consumi di ${a}`,
    action: 'Apri le bollette',
    target: 'bollette',
  },
];
// A code of a family this version does not know is shown, never dropped.
const OTHER: Family = {
  prefixes: [],
  icon: 'apartments',
  title: (a) => `Da controllare in ${a}`,
  action: "Apri l'appartamento",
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
      const phrase = PHRASES[key] ?? STATE_PHRASES[key.slice(key.indexOf(':') + 1)];
      return phrase === undefined ? `${String(n)} da controllare` : phrase(n);
    });
  const { target } = family;
  return {
    level: [...sums.values()].some((sum) => sum.late) ? 'late' : 'todo',
    icon: family.icon,
    title: family.title(apartment.name, period),
    detail: phrases.join(' · '),
    action: family.action,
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
      own.push(
        familyRow(
          family,
          apartment,
          codes,
          periods.length === 1 && only !== undefined ? ` ${only.periodLabel}` : '',
        ),
      );
    }
    const ownDocuments = counts.find(([code]) => code === DOCUMENT)?.[1] ?? 0;
    const ownMovements = counts.find(([code]) => code === MOVEMENT)?.[1] ?? 0;
    documents += ownDocuments;
    movements += ownMovements;
    rows.push(...own);

    const things = own.length + (ownDocuments + ownMovements > 0 ? 1 : 0);
    const late = own.some((row) => row.level === 'late');
    const todo = count(things, 'cosa da fare', 'cose da fare');
    // R570: the lines of the hover hint, without the apartment's name the card already shows.
    const lines = own.map(
      (row) => `${row.title.replace(` di ${apartment.name}`, '')}: ${row.detail}`,
    );
    if (ownDocuments + ownMovements > 0) {
      const parts = [
        ...(ownDocuments > 0 ? [count(ownDocuments, 'documento', 'documenti')] : []),
        ...(ownMovements > 0 ? [count(ownMovements, 'movimento', 'movimenti')] : []),
      ];
      lines.push(`Da rivedere: ${parts.join(' e ')}`);
    }
    cards.push({
      apartmentId: apartment.id,
      name: apartment.name,
      level: things === 0 ? 'ok' : late ? 'late' : 'todo',
      label: things === 0 ? 'Tutto a posto' : late ? `In ritardo · ${todo}` : todo,
      ...(lines.length === 0 ? {} : { todo: lines }),
      href: routeHash({ page: 'appartamento', apartmentId: apartment.id, tab: 'affitti' }),
      ...(input.cash?.[apartment.id] === undefined ? {} : { cash: input.cash[apartment.id] }),
    });
  }

  const reviewCount = documents + movements;
  if (reviewCount > 0) {
    const parts = [
      ...(documents > 0 ? [count(documents, 'documento', 'documenti')] : []),
      ...(movements > 0 ? [count(movements, 'movimento', 'movimenti')] : []),
    ];
    rows.unshift({
      level: 'todo',
      icon: 'review',
      title: `${count(reviewCount, 'voce', 'voci')} da rivedere: ${parts.join(' e ')}`,
      detail: '',
      action: 'Rivedi',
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
    ...(rents === undefined || rents.of === 0
      ? {}
      : {
          rents: {
            text: `Affitti: ${String(rents.n)} su ${String(rents.of)} in regola`,
            href: routeHash(
              input.apartments.length === 1 && only !== undefined
                ? { page: 'appartamento', apartmentId: only.id, tab: 'affitti' }
                : { page: 'appartamenti' },
            ),
          },
        }),
  };
}
