import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const catalogues = import.meta.glob<{ TEXT: unknown }>('../src/*.text.ts', { eager: true });

/** Lower case, curly and straight apostrophes alike, no ending dots or colons. */
const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[+\s]+|[\s.:…]+$/g, '');

/** Every string of the catalogues in the language of this test project, and what functions say for sample arguments. */
function catalogueStrings(): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown, depth: number): void => {
    if (typeof v === 'string') out.add(v);
    else if (typeof v === 'function' && depth > 0) {
      for (const args of [[], [0], [1], [2], ['Aa'], ['Aa', 'Bb'], [['Aa', 'Bb']]]) {
        try {
          walk((v as (...a: unknown[]) => unknown)(...args), 0);
        } catch {
          /* not made for these arguments */
        }
      }
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, depth + 1);
  };
  for (const m of Object.values(catalogues)) walk(m.TEXT, 1);
  return out;
}

/** A label is on screen whole, or as the parts of «A · B» and «A › B», each on screen. */
const onScreen = (label: string, known: ReadonlySet<string>): boolean =>
  known.has(norm(label)) || label.split(/\s[·›]\s/).every((p) => known.has(norm(p)));

/**
 * What names a control right before a quote: «Premi «Salva»», «la scheda «Bollette»», "Open the
 * «Bills» tab", "press «Save»". Other quotes (examples, messages, placeholders) are not checked.
 */
const CONTROL =
  /\b(premi|apri|aprire|scheda|pulsante|scegli|scegliere|seleziona|vai in)\b[^.:;«»]*$/i;

/**
 * The «…» and **…** that follow a word for a control («Premi», «scheda»…) in the Italian pages of
 * `docs/wiki` and are not in an Italian catalogue. `allowed` are quotes that are not labels of a
 * screen. `checked` counts the quotes looked at. (The English pages have their own check, R597,
 * in `test/en/guide.test.ts`.)
 */
export function quotesNotOnScreen(
  allowed: ReadonlySet<string>,
  checked: { n: number } = { n: 0 },
): string[] {
  const wiki = join(fileURLToPath(import.meta.url), '../../../../docs/wiki');
  const known = new Set([...catalogueStrings()].map(norm));
  const missing = new Set<string>();
  for (const name of readdirSync(wiki).filter((n) => /^\d\d-[a-z0-9-]+\.md$/.test(n))) {
    const text = readFileSync(join(wiki, name), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of text.matchAll(/«([^»]+)»|\*\*([^*]+)\*\*/g)) {
      const quote = (m[1] ?? m[2] ?? '').trim();
      if (!CONTROL.test(text.slice(Math.max(0, m.index - 40), m.index))) continue;
      checked.n++;
      if (allowed.has(quote)) continue;
      if (!onScreen(quote, known)) missing.add(`${name}: ${quote}`);
    }
  }
  return [...missing].sort();
}

/**
 * Quotes after a word for a control that are not a whole label on screen: icons (drawn, not
 * written), names with a number or a name filled in (the guide writes N, A, 3, …), examples and
 * the nested quotes the pattern cuts short.
 */
export const NOT_LABELS: ReadonlySet<string> = new Set([
  ...['⋯', 'i', '€', '×'], // icons
  'Lista operazioni', // the bank's own name for the file, quoted inside a sentence
  ...['1+1', '3+2', '4+4'], // contract types
  ...['Registra le N', 'Registra le 3', 'Registra i N pagamenti', 'Annulla N'], // with a number
  ...['Copia le stime del 2025', 'Ultimo mese di', 'Resta in …', 'Sposta in …'], // with a name or date
  ...['Voci dal pareggio del …', 'Importa per Appartamento A', 'Annualità A', 'Bollette (4)'],
  'Apri «Nome del gruppo»', // an example message
  'Robin non raggiunge la cartella di «Nome del gruppo', // cut by a nested quote
]);
