/**
 * The forms of section 26 (plan 12, R231): which fields the app fills from its records, which ones
 * each form asks the user for, the starter template and where a generated document goes. No text,
 * clause or amount of the real forms is here: the owners write those in their own templates.
 */
import { apartmentFolder } from './accounts';
import { docxPlaceholders, fillDocx } from './docx';
import type { DocxRefusal, InflateRaw } from './docx';
import { formatEuro, cents } from './money';
import { MODULE_KIND_VALUES } from './model';
import type { Apartment, Contract, Tenancy, Tenant, TenantCard } from './model';
import { rentForMonth } from './contract';
import { annualitaOf, isoDate } from './period';
import { assertSafeRelPath } from './store/store';
import type { ISODate, YearMonth } from './period';
import { escapeXml } from './xlsx-write';
import { zipStored } from './zip';

export const MODULE_KINDS = MODULE_KIND_VALUES;
export type ModuleKind = (typeof MODULE_KINDS)[number];

/** The names of section 26. */
export const MODULE_TITLES: Record<ModuleKind, string> = {
  promessa: 'Cauzione e impegno (promessa di contratto)',
  subentro: 'Subentro e cauzione',
  'conferma-cauzione': 'Cauzione o conferma',
  'impegno-canone': 'Impegno canone',
  'aumento-prezzi': 'Comunicazione aumento prezzi',
  'conferma-disdetta': 'Conferma disdetta',
  restituzione: 'Restituzione cauzione e consegna chiavi',
  contratto: 'Contratto di locazione per studenti',
};

/** The fields the app fills from its records, with their label. */
export const APP_FIELDS = {
  data_documento: 'Data del documento',
  appartamento: 'Appartamento',
  locatore: 'Locatore',
  indirizzo: 'Indirizzo',
  posti: 'Posti',
  dati_catastali: 'Dati catastali',
  iban: 'IBAN',
  inquilino: 'Inquilino',
  posto: 'Posto',
  ingresso: 'Ingresso',
  uscita_prevista: 'Uscita prevista',
  affitto_mensile: 'Affitto mensile',
  forfait_mensile: 'Forfait mensile',
  canone_camera: 'Canone mensile della camera',
  tipo_contratto: 'Tipo di contratto',
  inizio_contratto: 'Inizio del contratto',
  fine_contratto: 'Fine del contratto',
  durata_contratto_mesi: 'Durata del contratto (mesi)',
  firmato_il: 'Firmato il',
  codice_registrazione: 'Codice di registrazione',
  registrato_il: 'Registrato il',
  regime_fiscale: 'Regime fiscale',
  durata_residua_mesi: 'Durata residua (mesi)',
  importo_caparra: 'Importo della caparra',
  acconto_spese_mensile: 'Acconto spese mensile',
} as const;
export type AppField = keyof typeof APP_FIELDS;

const PROMISE_FIELDS = [
  'codice_fiscale',
  'documento_numero',
  'documento_ente',
  'documento_rilascio',
  'documento_scadenza',
  'firma_entro',
  'decorrenza',
  'tipo_promessa',
  'inquilino_uscente',
  'scadenza_versamento',
] as const;

/** The fields each form asks for (section 26, «Dati richiesti»): free text, never checked. */
export const ASKED_FIELDS: Record<ModuleKind, readonly string[]> = {
  promessa: PROMISE_FIELDS,
  subentro: [...PROMISE_FIELDS, 'codice_contratto_cessione'],
  'conferma-cauzione': ['nuovo_canone', 'durata_mesi', 'decorrenza', 'caparra_versata'],
  'impegno-canone': ['canone_massimo', 'periodo'],
  'aumento-prezzi': ['nuovo_canone'],
  'conferma-disdetta': ['data_recesso', 'mezzo_disdetta', 'data_disdetta', 'fine_anticipata'],
  restituzione: [
    'data_consegna_chiavi',
    'stato_locali',
    'caparra',
    'interessi_legali',
    'quota_bollette',
    'quota_adempimento',
    'quota_pulizia',
    'saldo',
  ],
  contratto: [
    'codice_fiscale',
    'luogo_nascita',
    'data_nascita',
    'residenza',
    'corso_studi',
    'deposito',
    'classe_energetica',
    'superficie',
    'caratteristiche_alloggio',
    'accordo_territoriale',
  ],
};

/**
 * The asked fields the tenant's card fills when it has them (plan 17, R311): the card wins, as an
 * app field, so a value typed for them is refused (`field-from-app`).
 */
export const CARD_FIELDS = [
  'codice_fiscale',
  'luogo_nascita',
  'data_nascita',
  'residenza',
  'documento_numero',
  'documento_ente',
  'documento_rilascio',
  'documento_scadenza',
] as const;

/**
 * The note that must go with an advance typed by hand instead of the contract's (plan 17, R312);
 * any form may print it.
 */
export const ADVANCE_NOTE = 'nota_acconto';

/** What the store gives for one tenancy (`loadModuleData`). */
export interface ModuleData {
  apartment: Apartment;
  tenant: Tenant;
  /** The reserved card of the tenant (R311), if any. */
  card?: TenantCard;
  tenancy: Tenancy;
  /** The live contract that links the tenancy, if any. */
  contract?: Contract;
  /** The distinct IBANs of the live accounts of the apartment. */
  ibans: readonly string[];
  /** The folder Robin made for the stay (R494), if any, inside the apartment folder (plan 94). */
  folder?: string;
}

const day = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
const month = (ym: string) => `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));

/** The app fields the records give, as text; a field with no data is left out. */
export function moduleValues(
  data: ModuleData,
  today: ISODate,
): Partial<Record<AppField | (typeof CARD_FIELDS)[number], string>> {
  const { apartment, tenant, tenancy, contract } = data;
  const { card } = data;
  const values: Partial<Record<AppField | (typeof CARD_FIELDS)[number], string>> = {
    data_documento: day(today),
    appartamento: apartment.name,
    locatore: apartment.locatore,
    indirizzo: apartment.address,
    posti: String(apartment.posti),
    dati_catastali: apartment.cadastre
      ?.map((c) => `foglio ${c.sheet}, particella ${c.parcel}, sub ${c.sub}`)
      .join('; '),
    iban: data.ibans.length === 1 ? data.ibans[0] : undefined,
    inquilino: tenant.name,
    posto: tenancy.room,
    ingresso: month(tenancy.from),
    uscita_prevista: tenancy.to === undefined ? undefined : month(tenancy.to),
    affitto_mensile: formatEuro(tenancy.monthlyRent),
    forfait_mensile: formatEuro(tenancy.monthlyForfait),
    // Section 26: the price of the room includes the flat charge.
    canone_camera: formatEuro(cents(tenancy.monthlyRent + tenancy.monthlyForfait)),
    // The deposit user1 typed for this tenancy (plan 11, R220): data only, never computed.
    importo_caparra:
      tenancy.expectedDeposit === undefined ? undefined : formatEuro(tenancy.expectedDeposit),
    codice_fiscale: card?.taxCode,
    luogo_nascita: card?.birthPlace,
    data_nascita: card?.birthDate === undefined ? undefined : day(card.birthDate),
    residenza: card?.residence,
    documento_numero: card?.idDocument?.number,
    documento_ente: card?.idDocument?.issuer,
    documento_rilascio:
      card?.idDocument?.issuedOn === undefined ? undefined : day(card.idDocument.issuedOn),
    documento_scadenza:
      card?.idDocument?.expiresOn === undefined ? undefined : day(card.idDocument.expiresOn),
  };
  if (contract !== undefined) {
    // Answer of user1 (17 November 2026, R312): from the later of the entry and the start of the
    // contract to its end month, both included.
    const from = tenancy.from > contract.start ? tenancy.from : contract.start;
    const remaining = monthIndex(contract.end) - monthIndex(from) + 1;
    // The advance of the contract in the month of the document (R312).
    const advance = rentForMonth(contract, today.slice(0, 7) as YearMonth)?.monthlyAdvance;
    Object.assign(values, {
      tipo_contratto: contract.type,
      inizio_contratto: month(contract.start),
      fine_contratto: month(contract.end),
      durata_contratto_mesi: contract.durationMonths?.toString(),
      firmato_il: contract.signedOn === undefined ? undefined : day(contract.signedOn),
      codice_registrazione: contract.registration?.code,
      registrato_il:
        contract.registration?.date === undefined ? undefined : day(contract.registration.date),
      regime_fiscale: contract.taxRegime,
      durata_residua_mesi: remaining > 0 ? String(remaining) : undefined,
      acconto_spese_mensile: advance === undefined ? undefined : formatEuro(advance),
    });
  }
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

export type GenerateModuleResult =
  | {
      status: 'ok';
      bytes: Uint8Array;
      /** Placeholders filled: all, from the records, from the supplied values. */
      fields: number;
      appFields: number;
      askedFields: number;
    }
  | DocxRefusal
  | { status: 'refused'; reason: 'unknown-fields' | 'field-from-app'; fields: string[] }
  /** An advance typed instead of the contract's without a note (R312). */
  | { status: 'refused'; reason: 'advance-without-note' }
  /** Keys of the values file the form does not know: only their count, a key could be a value. */
  | { status: 'refused'; reason: 'unknown-values'; count: number };

/**
 * The document of `kind` from the owners' `template`: app fields from `data`, the others from
 * `supplied`. Refused: supplied keys the form does not know (`unknown-values`, their count only),
 * placeholders the form does not know (`unknown-fields`, names sorted), a supplied value for a
 * field the records already fill
 * (`field-from-app`: the data come from the records), and every refusal of `fillDocx`.
 */
export function generateModule(input: {
  kind: ModuleKind;
  template: Uint8Array;
  data: ModuleData;
  supplied: Readonly<Record<string, string>>;
  today: ISODate;
  inflateRaw: InflateRaw;
}): GenerateModuleResult {
  const known = new Set<string>([
    ...Object.keys(APP_FIELDS),
    ...ASKED_FIELDS[input.kind],
    ADVANCE_NOTE,
  ]);
  const placeholders = docxPlaceholders(input.template, input.inflateRaw);
  if (placeholders.status !== 'ok') return placeholders;
  const strangers = Object.keys(input.supplied).filter((f) => !known.has(f)).length;
  if (strangers > 0) return { status: 'refused', reason: 'unknown-values', count: strangers };
  const unknown = placeholders.fields.filter((f) => !known.has(f));
  if (unknown.length > 0) return { status: 'refused', reason: 'unknown-fields', fields: unknown };
  const app: Record<string, string> = moduleValues(input.data, input.today);
  // The contract's advance may be changed by hand, with a note (answer of user1, R312).
  const note = input.supplied[ADVANCE_NOTE];
  if (Object.hasOwn(input.supplied, 'acconto_spese_mensile')) {
    // The note must reach the document: a template without {{nota_acconto}} would lose it.
    if (note === undefined || note.trim() === '' || !placeholders.fields.includes(ADVANCE_NOTE)) {
      return { status: 'refused', reason: 'advance-without-note' };
    }
    delete app.acconto_spese_mensile;
  }
  const clash = Object.keys(input.supplied)
    .filter((f) => Object.hasOwn(app, f))
    .sort();
  if (clash.length > 0) return { status: 'refused', reason: 'field-from-app', fields: clash };
  const filled = fillDocx(input.template, { ...input.supplied, ...app }, input.inflateRaw);
  if (filled.status !== 'ok') return filled;
  const fromApp = placeholders.fields.filter((f) => Object.hasOwn(app, f)).length;
  return {
    status: 'ok',
    bytes: filled.bytes,
    fields: placeholders.fields.length,
    appFields: fromApp,
    askedFields: placeholders.fields.length - fromApp,
  };
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOC_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/**
 * A starter template of `kind`: the title, one line of text that says it is invented, and every
 * field of the form as `Label: {{campo}}`. No clause and no legal text (section 26: the owners
 * write the texts). The same bytes every time; no `docProps`.
 */
export function starterDocx(kind: ModuleKind): Uint8Array {
  const paragraph = (text: string) =>
    `<w:p><w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
  const lines = [
    `${MODULE_TITLES[kind]} (modello di prova)`,
    'Testo inventato: i proprietari sostituiscono questo modello con il testo del modulo.',
    'Dati dalla scheda:',
    ...Object.entries(APP_FIELDS).map(([field, label]) => `${label}: {{${field}}}`),
    'Dati da inserire:',
    ...ASKED_FIELDS[kind].map((field) => `${field.replaceAll('_', ' ')}: {{${field}}}`),
  ];
  const encoder = new TextEncoder();
  const part = (path: string, xml: string) => ({ path, data: encoder.encode(XML_HEAD + xml) });
  return zipStored([
    part(
      '[Content_Types].xml',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    ),
    part(
      '_rels/.rels',
      `<Relationships xmlns="${PKG_REL}"><Relationship Id="rId1" Type="${DOC_REL}" Target="word/document.xml"/></Relationships>`,
    ),
    part(
      'word/document.xml',
      `<w:document xmlns:w="${W}"><w:body>${lines.map(paragraph).join('')}</w:body></w:document>`,
    ),
  ]);
}

/**
 * The name of a person's folder or file part (plan 74): their name as written, in NFC, with what
 * Windows forbids turned into spaces and no dot or space at the end; `''` with no letter or digit.
 */
export function personFolder(name: string): string {
  const word = name
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Cut by characters, never inside a surrogate pair.
  const cut = Array.from(word)
    .slice(0, 60)
    .join('')
    .replace(/[. ]+$/, '');
  if (!/[\p{L}\p{N}]/u.test(cut)) return '';
  try {
    assertSafeRelPath(cut);
    return cut;
  } catch {
    // A name Windows reserves (CON, NUL, …).
    return `${cut}_`;
  }
}

/** `2026-2027`: the lease year of the month `from`, as the owners name its folder (plan 74). */
export function leaseYearFolder(
  apartment: Pick<Apartment, 'annualitaStart'>,
  from: YearMonth,
): string {
  const first = Number(annualitaOf(`${from}-01` as ISODate, apartment.annualitaStart).slice(0, 4));
  return `${String(first)}-${String(first + 1)}`;
}

/**
 * `<Appartamento>/Contratti/<AAAA-AAAA>` of the month `from`: where the contract and the tenants'
 * folders of a lease year are, always in Robin's own folder of the apartment (plan 94).
 */
export function leaseYearPath(
  apartment: Pick<Apartment, 'name' | 'annualitaStart'>,
  from: YearMonth,
): string {
  return `${apartmentFolder(apartment.name)}/Contratti/${leaseYearFolder(apartment, from)}`;
}

/**
 * The folder of a stay (R494, plan 74, plan 94): `<Appartamento>/Contratti/<AAAA-AAAA>/Inquilini/
 * <Nome>`, of the lease year of its first month. `undefined` when the name has no letter or digit.
 * It holds the tenant's name: never in a log or an output.
 */
export function tenantFolderPath(
  apartment: Pick<Apartment, 'name' | 'annualitaStart'>,
  tenancy: Pick<Tenancy, 'from'>,
  tenant: Pick<Tenant, 'name'>,
): string | undefined {
  const person = personFolder(tenant.name);
  if (person === '') return undefined;
  return `${leaseYearPath(apartment, tenancy.from)}/Inquilini/${person}`;
}

/** The word of each kind in a file name, as the owners write it (plan 74). */
const FILE_WORDS: Record<ModuleKind, string> = Object.fromEntries(
  MODULE_KINDS.map((kind) => [
    kind,
    kind === 'conferma-cauzione' ? 'cauzione_conferma' : kind.replaceAll('-', '_'),
  ]),
) as Record<ModuleKind, string>;
const KIND_OF_WORD = new Map(MODULE_KINDS.map((kind) => [FILE_WORDS[kind], kind] as const));

/**
 * The day and the kind of a form from its file name: `<AAAAMMGG>_<Nome>__<modulo>.docx|pdf`
 * (plan 74), also with ` (2)` before the extension, or `<AAAA-MM-GG>_<modulo>.docx` (before it).
 * `undefined` for any other file.
 */
export function moduleFileOf(
  name: string,
): { on: ISODate; kind: ModuleKind; signed: boolean } | undefined {
  const old = /^(\d{4}-\d{2}-\d{2})_([a-z-]+)\.docx$/.exec(name);
  if (old !== null) {
    const kind = MODULE_KINDS.find((k) => k === old[2]);
    try {
      return kind === undefined ? undefined : { on: isoDate(old[1] ?? ''), kind, signed: false };
    } catch {
      return undefined;
    }
  }
  // ` (2)`: a copy, as `freeName` makes when the name is taken (plan 76).
  const now =
    /^(\d{4})(\d{2})(\d{2})(?:_.*)?__([a-z_]+?)(_firmato)?(?: \(\d+\))?\.(docx|pdf)$/i.exec(name);
  const kind = now === null ? undefined : KIND_OF_WORD.get((now[4] ?? '').toLowerCase());
  if (now === null || kind === undefined) return undefined;
  const signed = now[5] !== undefined;
  if (signed && (now[6] ?? '').toLowerCase() !== 'pdf') return undefined;
  try {
    return { on: isoDate(`${now[1] ?? ''}-${now[2] ?? ''}-${now[3] ?? ''}`), kind, signed };
  } catch {
    return undefined;
  }
}

/** The forms that must come back signed (plan 76). */
export const SIGNED_KINDS: readonly ModuleKind[] = [
  'promessa',
  'subentro',
  'conferma-cauzione',
  'impegno-canone',
  'conferma-disdetta',
  'restituzione',
];

/**
 * The name of a form without ` (2)` and its extension, in the plan-74 schema: an old-style
 * `<AAAA-MM-GG>_<modulo>.docx` becomes `<AAAAMMGG>__<modulo>` (plan 76). `undefined` for a name
 * that is not a form.
 */
export function formStem(form: string): string | undefined {
  const parsed = moduleFileOf(form);
  if (parsed === undefined) return undefined;
  if (/^\d{4}-/.test(form)) return `${parsed.on.replaceAll('-', '')}__${FILE_WORDS[parsed.kind]}`;
  return form.replace(/(?:_firmato)?(?: \(\d+\))?\.(?:docx|pdf)$/i, '');
}

/** A file filed away by the user: the name, without extension, ends in `_archivio` (plan 77). */
export const isArchived = (name: string): boolean =>
  /_archivio(?: \(\d+\))?$/i.test(name.replace(/\.[^./]*$/, ''));

/** `<form>.docx|pdf` becomes `<form>_firmato.pdf` (plan 76), from its `formStem`. */
export function signedFileName(form: string): string {
  return `${formStem(form) ?? form.replace(/\.(?:docx|pdf)$/i, '')}_firmato.pdf`;
}

/** `name`, or else `base (2).ext`, `base (3).ext`, ... the first not in `taken`. */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const [base, ext] = dot <= 0 ? [name, ''] : [name.slice(0, dot), name.slice(dot)];
  for (let n = 2; ; n++) if (!taken.has(`${base} (${n})${ext}`)) return `${base} (${n})${ext}`;
}

/** Share of a form's words found in a file, from 0 to 1 (plan 76). */
export const MATCH_THRESHOLD = 0.6;

const wordsOf = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);

/** 0 when the form has fewer than 20 words: too short to tell it from any other file. */
export function textScore(file: string, form: string): number {
  const wanted = wordsOf(form);
  if (wanted.length < 20) return 0;
  const have = new Set(wordsOf(file));
  return wanted.filter((w) => have.has(w)).length / wanted.length;
}

/**
 * Where a generated document goes (plan 74): `<cartella>/<AAAAMMGG>_<Nome>__<modulo>.docx`. The
 * contract, one for all the tenants of a lease year, in `<Appartamento>/Contratti/<AAAA-AAAA>/
 * Contratto` (plan 94); any other form in the folder Robin made for the stay (R494) or else in the
 * one `tenantFolderPath` gives. `undefined` without a folder name.
 */
export function moduleFilePath(
  data: Pick<ModuleData, 'apartment' | 'tenancy' | 'tenant' | 'folder'>,
  kind: ModuleKind,
  today: ISODate,
): string | undefined {
  const person = personFolder(data.tenant.name);
  if (person === '') return undefined;
  const folder =
    kind === 'contratto'
      ? `${leaseYearPath(data.apartment, data.tenancy.from)}/Contratto`
      : (data.folder ?? tenantFolderPath(data.apartment, data.tenancy, data.tenant));
  return folder === undefined
    ? undefined
    : `${folder}/${today.replaceAll('-', '')}_${person}__${FILE_WORDS[kind]}.docx`;
}
