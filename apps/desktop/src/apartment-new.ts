/**
 * The panel of «Aggiungi appartamento» (Figma 20, plan 57; since plan 93 four steps and a
 * summary, saved together at the end): nothing is proposed, every figure and rule is typed or
 * chosen. Also the panels to change an apartment and to add or change a tenant.
 */
import { addMonths, apartmentFolder, formatEuro, normaliseIban } from '@bollette/core';
import type { Contract, ISODate, YearMonth } from '@bollette/core';
import type {
  ApartmentEdit,
  CadastralUnit,
  EditChoices,
  NewApartment,
  NewApartmentChoices,
  NewRoom,
  PeriodChange,
  TenantCardFields,
  TenantEdit,
  TenantEditChoices,
} from './apartment-new-data';
import { amountField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import { parseDate } from './review-model';
import type { ActionOutcome } from './settlement-data';
import type { Toast } from './toast';
import { button, day, el, monthName, monthOnly } from './view-util';

export interface ApartmentNewActions {
  choices: () => Promise<NewApartmentChoices>;
  create: (input: NewApartment) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

const MONTHS = Array.from({ length: 12 }, (_, i): [string, string] => [
  String(i + 1),
  monthOnly(`2000-${String(i + 1).padStart(2, '0')}`),
]);
/** More rooms than this is a typing mistake, and would fill the page. */
const MOST_BEDS = 20;
// Never the id of a record.
const NEW = ':nuova';

/** A line of text; `undefined` when empty and not required. */
function lineField(
  id: string,
  label: string,
  more: { error?: string; help?: string; value?: string; check?: (text: string) => string } = {},
): Field<string | undefined> {
  const read = (): string | undefined | null => {
    const text = input.value.trim();
    if (text !== '') return say(more.check?.(text) ?? '') ? text : null;
    return say(more.error ?? '') ? undefined : null;
  };
  const input = textInput(more.value ?? '', read);
  const { wrap, say } = fieldOf(id, label, input, {
    required: more.error !== undefined,
    ...(more.help === undefined ? {} : { help: more.help }),
  });
  return { wrap, read };
}

/** A month written `10/2026`. */
export function monthField(id: string, label: string, value?: YearMonth): Field<YearMonth>;
export function monthField(
  id: string,
  label: string,
  value: YearMonth | undefined,
  optional: { help: string },
): Field<YearMonth | undefined>;
export function monthField(
  id: string,
  label: string,
  value?: YearMonth,
  optional?: { help: string },
): Field<YearMonth | undefined> {
  const read = (): YearMonth | null | undefined => {
    if (optional !== undefined && input.value.trim() === '') return say('') ? undefined : null;
    const match = /^(\d{1,2})\/(\d{4})$/.exec(input.value.trim());
    const month = Number(match?.[1]);
    const good = match !== null && month >= 1 && month <= 12 && Number(match[2]) >= 1900;
    return say(good ? '' : 'Scrivi un mese come 10/2026.')
      ? (`${match?.[2] ?? ''}-${String(month).padStart(2, '0')}` as YearMonth)
      : null;
  };
  const input = textInput(
    value === undefined ? '' : `${value.slice(5, 7)}/${value.slice(0, 4)}`,
    read,
  );
  input.placeholder = 'mm/aaaa';
  const { wrap, say } = fieldOf(
    id,
    label,
    input,
    optional === undefined ? { required: true } : { help: optional.help },
  );
  return { wrap, read };
}

function choiceField<T extends string>(
  id: string,
  label: string,
  options: readonly (readonly [T, string])[],
  more: { error?: string; help?: string; none?: string; value?: string } = {},
): Field<T | undefined> {
  const { wrap, node, say } = selectField(
    id,
    label,
    [['', more.none ?? 'Scegli'], ...options],
    more.value ?? '',
    {
      required: more.error !== undefined,
      ...(more.help === undefined ? {} : { help: more.help }),
    },
  );
  return {
    wrap,
    read: () =>
      node.value !== ''
        ? say('')
          ? (node.value as T)
          : null
        : say(more.error ?? '')
          ? undefined
          : null,
  };
}

function section(title: string, ...fields: HTMLElement[]): HTMLElement {
  const box = el('fieldset', 'new-section');
  box.append(el('legend', '', title), ...fields);
  return box;
}

interface TenantFields {
  who: HTMLElement;
  more: HTMLElement;
  /** `undefined`: «Nessuno», when it may be chosen. */
  read: () => NewRoom['tenant'] | null;
}

/** An optional day written `24/11/2026`. */
function dayField(id: string, label: string, value?: ISODate): Field<ISODate | undefined> {
  const field = lineField(id, label, {
    ...(value === undefined ? {} : { value: day(value) }),
    check: (text) => (parseDate(text) === undefined ? 'Scrivi una data come 24/11/2026.' : ''),
  });
  return {
    wrap: field.wrap,
    read: () => {
      const text = field.read();
      return text == null ? text : (parseDate(text) as ISODate);
    },
  };
}

/** Says `text` under the field in `wrap`, as `fieldOf` does: for a check of several fields. */
function sayUnder(wrap: HTMLElement, text: string): void {
  wrap.querySelector('input, select')?.setAttribute('aria-invalid', 'true');
  const say = wrap.querySelector('.field-error');
  if (say !== null) say.textContent = text;
}

/** Says `text` under the field `id` inside `box`, as `fieldOf` does. */
function sayAt(box: HTMLElement, id: string, text: string): void {
  box.querySelector(`#${id}`)?.setAttribute('aria-invalid', 'true');
  const say = box.querySelector(`#${id}-errore`);
  if (say !== null) say.textContent = text;
}

/** No field said it is wrong (`null`). */
const good = (values: readonly unknown[]): boolean => values.every((v) => v !== null);

/** Foglio, particella and subalterno of one unit: `undefined` when all three are empty. */
function unitFields(
  prefix: string,
  value?: CadastralUnit,
  help?: string,
): { wraps: HTMLElement[]; read: (required: boolean) => CadastralUnit | null | undefined } {
  const sheet = lineField(`${prefix}-foglio`, 'Foglio', {
    ...(help === undefined ? {} : { help }),
    ...(value === undefined ? {} : { value: value.sheet }),
  });
  const parcel = lineField(`${prefix}-particella`, 'Particella', {
    ...(value === undefined ? {} : { value: value.parcel }),
  });
  const sub = lineField(`${prefix}-subalterno`, 'Subalterno', {
    ...(value === undefined ? {} : { value: value.sub }),
  });
  const fields = [sheet, parcel, sub];
  return {
    wraps: fields.map((f) => f.wrap),
    read: (required) => {
      const [s, p, u] = fields.map((f) => f.read());
      if (s === undefined && p === undefined && u === undefined && !required) return undefined;
      if (s == null || p == null || u == null) {
        // Said under the first empty one.
        const empty = [s, p, u].findIndex((x) => x == null);
        sayUnder(
          fields[empty]?.wrap ?? sheet.wrap,
          required
            ? 'Scrivi foglio, particella e subalterno della pertinenza.'
            : 'Scrivi foglio, particella e subalterno, o nessuno.',
        );
        return null;
      }
      return { sheet: s, parcel: p, sub: u };
    },
  };
}

/** More pertinenze than this is a typing mistake. */
const MOST_UNITS = 9;

/**
 * The cadastral data (plan 93, the forms' «dati_catastali»): the apartment's foglio, particella
 * and subalterno, all three or none, then how many pertinenze (a mansarda, a cantina) and the
 * same three of each (user1, 16 Dec 2026). The apartment comes first in what is saved.
 */
function cadastreFields(
  prefix: string,
  values: readonly CadastralUnit[] = [],
): { wraps: HTMLElement[]; read: () => CadastralUnit[] | null | undefined } {
  const own = unitFields(prefix, values[0], 'Dati catastali, facoltativi: tutti e tre o nessuno.');
  const count = (): number | undefined => {
    const text = howMany.value.trim();
    if (text === '') return 0;
    // A folder saved with more keeps its number.
    const most = Math.max(MOST_UNITS, values.length - 1);
    return /^\d{1,2}$/.test(text) && Number(text) <= most ? Number(text) : undefined;
  };
  const readCount = (): number | null => {
    const n = count();
    return countField.say(n === undefined ? `Scrivi un numero da 0 a ${String(MOST_UNITS)}.` : '')
      ? (n ?? 0)
      : null;
  };
  const howMany = textInput(values.length > 1 ? String(values.length - 1) : '', readCount);
  howMany.inputMode = 'numeric';
  const countField = fieldOf(`${prefix}-pertinenze`, 'Pertinenze', howMany, {
    help: 'Mansarda, cantina, box: ognuna con i suoi dati catastali.',
  });
  const box = el('div', 'new-units');
  // Every pertinenza drawn so far: a lower number keeps what was typed in the others.
  const drawn: { box: HTMLElement; unit: ReturnType<typeof unitFields> }[] = [];
  const draw = (): void => {
    const n = count() ?? 0;
    while (drawn.length < n) {
      const at = drawn.length + 1;
      const unit = unitFields(`${prefix}-pertinenza-${String(at)}`, values[at]);
      drawn.push({ box: section(`Pertinenza ${String(at)}`, ...unit.wraps), unit });
    }
    box.replaceChildren(...drawn.slice(0, n).map((d) => d.box));
  };
  howMany.addEventListener('input', draw);
  draw();
  return {
    wraps: [...own.wraps, countField.wrap, box],
    read: () => {
      const first = own.read(false);
      const n = readCount();
      const others = drawn.slice(0, n ?? 0).map((d) => d.unit.read(true));
      if (first === null || n === null || !good(others)) return null;
      if (first === undefined && n > 0) {
        sayUnder(own.wraps[0] ?? box, 'Scrivi prima i dati catastali dell’appartamento.');
        return null;
      }
      return first === undefined ? undefined : [first, ...(others as CadastralUnit[])];
    },
  };
}

/** Names compared as the core compares them (`createApartment`). */
const nameKey = (text: string): string => text.trim().toLocaleLowerCase('it');

const optional = <K extends string, V>(k: K, v: V | null | undefined) =>
  (v == null ? {} : { [k]: v }) as Partial<Record<K, V>>;

/**
 * The personal data that fill the forms (R311), every field optional: of «Modifica» of a tenant
 * (plan 72) and of a new person of a new apartment (plan 93). `null` when a field is wrong.
 */
function cardFields(
  id: (what: string) => string,
  card: TenantCardFields = {},
): { box: HTMLElement; read: () => TenantCardFields | null } {
  const doc = card.idDocument;
  const taxCode = lineField(id('codice-fiscale'), 'Codice fiscale', {
    ...(card.taxCode === undefined ? {} : { value: card.taxCode }),
  });
  const birthPlace = lineField(id('luogo-nascita'), 'Luogo di nascita', {
    ...(card.birthPlace === undefined ? {} : { value: card.birthPlace }),
  });
  const birthDate = dayField(id('data-nascita'), 'Data di nascita', card.birthDate as ISODate);
  const residence = lineField(id('residenza'), 'Residenza', {
    ...(card.residence === undefined ? {} : { value: card.residence }),
  });
  const docNumber = lineField(id('documento'), 'Numero del documento', {
    ...(doc === undefined ? {} : { value: doc.number }),
  });
  const docIssuer = lineField(id('documento-ente'), 'Rilasciato da', {
    ...(doc?.issuer === undefined ? {} : { value: doc.issuer }),
  });
  const docIssued = dayField(
    id('documento-rilascio'),
    'Data di rilascio',
    doc?.issuedOn as ISODate,
  );
  const docExpires = dayField(
    id('documento-scadenza'),
    'Data di scadenza',
    doc?.expiresOn as ISODate,
  );
  const box = section(
    'Dati personali',
    taxCode.wrap,
    birthPlace.wrap,
    birthDate.wrap,
    residence.wrap,
    docNumber.wrap,
    docIssuer.wrap,
    docIssued.wrap,
    docExpires.wrap,
  );
  box.append(el('p', 'list-detail', 'Robin li usa per compilare i moduli. Restano riservati.'));
  return {
    box,
    read: () => {
      const r = {
        taxCode: taxCode.read(),
        birthPlace: birthPlace.read(),
        birthDate: birthDate.read(),
        residence: residence.read(),
        docNumber: docNumber.read(),
        docIssuer: docIssuer.read(),
        docIssued: docIssued.read(),
        docExpires: docExpires.read(),
      };
      if (Object.values(r).some((v) => v === null)) return null;
      if (r.docNumber === undefined && [r.docIssuer, r.docIssued, r.docExpires].some(Boolean)) {
        sayUnder(docNumber.wrap, 'Scrivi il numero del documento, o svuota gli altri suoi campi.');
        return null;
      }
      return {
        ...optional('taxCode', r.taxCode),
        ...optional('birthPlace', r.birthPlace),
        ...optional('birthDate', r.birthDate),
        ...optional('residence', r.residence),
        ...(r.docNumber == null
          ? {}
          : {
              idDocument: {
                number: r.docNumber,
                ...optional('issuer', r.docIssuer),
                ...optional('issuedOn', r.docIssued),
                ...optional('expiresOn', r.docExpires),
              },
            }),
      };
    },
  };
}

/**
 * Who, from when, rent, forfait and deposit: of a room of a new apartment, or of «Aggiungi
 * inquilino». With `card` (plan 93), a new person also gets the personal data for the forms.
 */
function tenantFields(
  id: (what: string) => string,
  people: NewApartmentChoices['people'],
  required: boolean,
  card = false,
): TenantFields {
  const who = selectField(
    id('chi'),
    'Inquilino',
    [
      ['', required ? 'Scegli' : 'Nessuno'],
      [NEW, 'Una persona nuova…'],
      ...people.map((p) => [p.id, p.name] as const),
    ],
    '',
    { required },
  );
  const fresh = lineField(id('persona'), 'Nome dell’inquilino', {
    error: 'Scrivi il nome dell’inquilino.',
  });
  const from = monthField(id('da'), 'Primo mese');
  const to = monthField(id('a'), 'Ultimo mese', undefined, {
    help: 'Vuoto: resta fino alla fine del contratto.',
  });
  const rent = amountField(id('affitto'), true, undefined, {
    label: 'Affitto al mese',
    zero: true,
  });
  const forfait = amountField(id('forfait'), true, undefined, {
    label: 'Forfait spese al mese',
    help: 'In euro. Anche 0,00.',
    zero: true,
  });
  const deposit = amountField(id('caparra'), false, undefined, {
    label: 'Caparra attesa',
  });
  const personal = card ? cardFields(id) : undefined;
  const more = el('div', 'new-room-tenant');
  more.append(fresh.wrap, from.wrap, to.wrap, rent.wrap, forfait.wrap, deposit.wrap);
  if (personal !== undefined) more.append(personal.box);
  const show = (): void => {
    more.hidden = who.node.value === '';
    fresh.wrap.hidden = who.node.value !== NEW;
    if (personal !== undefined) personal.box.hidden = who.node.value !== NEW;
  };
  who.node.addEventListener('change', show);
  show();
  return {
    who: who.wrap,
    more,
    read: () => {
      if (who.node.value === '')
        return who.say(required ? 'Scegli l’inquilino.' : '') ? undefined : null;
      who.say('');
      const isNew = who.node.value === NEW;
      const newName = isNew ? fresh.read() : undefined;
      const data = isNew ? personal?.read() : undefined;
      const start = from.read();
      const end = to.read();
      const r = rent.read();
      const f = forfait.read();
      const d = deposit.read();
      if (newName === null || start === null || end === null || data === null) return null;
      if (r === null || r === undefined || f === null || f === undefined || d === null) return null;
      const filled = data !== undefined && Object.keys(data).length > 0;
      return {
        who:
          newName === undefined
            ? { tenantId: who.node.value }
            : { name: newName, ...(filled ? { card: data } : {}) },
        from: start,
        ...(end === undefined ? {} : { to: end }),
        rent: r,
        forfait: f,
        ...(d === undefined ? {} : { deposit: d }),
      };
    },
  };
}

/** A room of a new apartment: its name in the first step, who is in it in the fourth. */
interface RoomFields {
  name: Field<string | undefined>;
  tenant: TenantFields;
  tenantBox: HTMLElement;
  /** Entering the fourth step: the room's name on its box, the contract's first month proposed. */
  enter: (start: YearMonth | null | undefined) => void;
  /** Opens the room again, as its pencil does: to show a field that is wrong. */
  open: () => void;
}

function roomFields(at: number, people: NewApartmentChoices['people']): RoomFields {
  const id = (what: string): string => `camera-${String(at)}-${what}`;
  const name = lineField(id('nome'), `Nome della camera ${String(at)}`, {
    error: 'Scrivi il nome della camera.',
    value: `camera ${String(at)}`,
  });
  const tenant = tenantFields(id, people, false, true);
  // A tenant written in full closes to one line with a pencil, to keep the rooms in sight
  // (user1, 16 Dec 2026).
  const edit = el('div', 'new-room-edit');
  const done = el('div', 'new-room-done');
  const said = el('span', 'new-room-said');
  const reopen = button('Modifica', () => {
    open();
    tenantBox.querySelector<HTMLElement>(`#${id('chi')}`)?.focus();
  });
  reopen.className = 'btn btn-secondary btn-small';
  const pencil = el('span', 'icon icon-pencil');
  pencil.setAttribute('aria-hidden', 'true');
  reopen.prepend(pencil);
  done.append(said, reopen);
  done.hidden = true;
  const close = button('Fatto', () => {
    const stay = tenant.read();
    if (stay == null) return;
    const { who } = stay;
    const person = 'name' in who ? who.name : people.find((p) => p.id === who.tenantId)?.name;
    said.textContent = [
      person ?? '',
      `da ${monthName(stay.from)}${stay.to === undefined ? '' : ` a ${monthName(stay.to)}`}`,
      `affitto ${formatEuro(stay.rent)}, forfait ${formatEuro(stay.forfait)}`,
    ].join(' · ');
    edit.hidden = true;
    done.hidden = false;
    reopen.focus();
  });
  close.className = 'btn btn-outline btn-small new-room-close';
  tenant.more.append(close);
  edit.append(tenant.who, tenant.more);
  const tenantBox = section(`Camera ${String(at)}`, done, edit);
  let proposed = '';
  const open = (): void => {
    edit.hidden = false;
    done.hidden = true;
  };
  return {
    name,
    tenant,
    tenantBox,
    enter: (start) => {
      const title = name.wrap.querySelector('input')?.value.trim() || `Camera ${String(at)}`;
      const legend = tenantBox.querySelector('legend');
      if (legend !== null) legend.textContent = title;
      reopen.setAttribute('aria-label', `Modifica ${title}`);
      const from = tenantBox.querySelector<HTMLInputElement>(`#${id('da')}`);
      // Over an empty field or the last proposal only: a month typed stays.
      if (start != null && from !== null && [proposed, ''].includes(from.value.trim())) {
        from.value = `${start.slice(5, 7)}/${start.slice(0, 4)}`;
        proposed = from.value;
      }
    },
    open,
  };
}

/** A step of «Aggiungi appartamento»: its name, what happens there, its fields. */
interface Step {
  title: string;
  hint: string;
  box: HTMLElement;
  /** Reads its fields, which say what is wrong; true when all are good. */
  ok: () => boolean;
}

/**
 * «Aggiungi appartamento» as a form in steps (plan 93, answer 21 of user1, Figma 20.1–20.5):
 * appartamento, conto, contratto, inquilini, then a summary and one «Salva» (no step «Cartelle»:
 * user1 on 10 Dec 2026, Robin works in its own folders only). The bar of
 * the steps says where you are (REGOLE «Percorsi a passi»); «›» checks the step before going on,
 * «‹» goes back keeping everything.
 */
export function apartmentPanel(
  choices: NewApartmentChoices,
  actions: ApartmentNewActions,
  onClose: () => void,
): HTMLElement {
  // 1 · Appartamento
  const name = lineField('nuovo-nome', 'Nome', {
    error: 'Scrivi il nome dell’appartamento.',
    help: 'Come lo chiamate. Dà il nome alla sua cartella.',
  });
  const address = lineField('nuovo-indirizzo', 'Indirizzo', {
    help: 'Come è scritto sugli avvisi.',
  });
  const cadastre = cadastreFields('nuovo');
  const settlement = choiceField<Contract['settlement']>(
    'nuovo-conguaglio',
    'Periodo di conguaglio',
    [
      ['annuale', 'Ogni anno'],
      ['semestrale', 'Ogni 6 mesi'],
      ['trimestrale', 'Ogni 3 mesi'],
      ['intero-contratto', 'Tutto il contratto'],
    ],
    { error: 'Scegli il periodo di conguaglio.' },
  );
  const startMonth = choiceField('nuovo-annualita', 'L’annualità comincia a', MONTHS, {
    error: 'Scegli il mese.',
  });
  const condo = choiceField('nuovo-esercizio', 'L’esercizio del condominio comincia a', MONTHS, {
    none: 'Nessun condominio, o non so',
  });
  const difference = choiceField<NewApartment['condoDifferenceTo']>(
    'nuovo-differenza',
    'Differenza del condominio a carico di',
    [
      ['tenants', 'Inquilini'],
      ['owner', 'Proprietà'],
    ],
    {
      error: 'Scegli a carico di chi.',
      help: 'La differenza tra consuntivo e preventivo, quando arriva su una rata.',
    },
  );
  let rooms: RoomFields[] = [];
  // Every room drawn so far: «12» typed over «3» passes through «1», and nothing typed is lost.
  const drawn: RoomFields[] = [];
  const names = el('div', 'new-rooms new-room-names');
  const people = el('div', 'new-rooms');
  const readBeds = (): number | null => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    return bedsField.say(
      n >= 1 && n <= MOST_BEDS ? '' : `Scrivi un numero da 1 a ${String(MOST_BEDS)}.`,
    )
      ? n
      : null;
  };
  const beds = textInput('', readBeds);
  beds.inputMode = 'numeric';
  const bedsField = fieldOf('nuovo-posti', 'Posti letto', beds, {
    required: true,
    help: 'Una camera per posto letto.',
  });
  beds.addEventListener('input', () => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    if (n < 1 || n > MOST_BEDS) return;
    while (drawn.length < n) drawn.push(roomFields(drawn.length + 1, choices.people));
    rooms = drawn.slice(0, n);
    names.replaceChildren(...rooms.map((r) => r.name.wrap));
    people.replaceChildren(...rooms.map((r) => r.tenantBox));
  });

  // 2 · Conto
  const locatore = lineField('nuovo-locatore', 'Locatore', { error: 'Scrivi il locatore.' });
  const bank = choiceField(
    'nuovo-banca',
    'Banca del conto',
    choices.banks.map((b) => [b.id, b.name] as const),
    {
      none: 'Nessun conto per ora',
      help: 'Il conto di cui Robin legge gli estratti.',
    },
  );
  const iban = lineField('nuovo-iban', 'IBAN', {
    help: 'Del conto della banca scelta.',
    check: (text) =>
      normaliseIban(text) === undefined
        ? 'L’IBAN non è valido: controllalo.'
        : bank.read() === undefined
          ? 'Per salvare l’IBAN scegli la banca del conto.'
          : '',
  });

  // 3 · Contratto
  const type = choiceField<Contract['type']>(
    'nuovo-contratto',
    'Tipo di contratto',
    [
      ['1+1', '1+1'],
      ['3+2', '3+2'],
      ['4+4', '4+4'],
      ['altro', 'Altro'],
    ],
    { error: 'Scegli il tipo di contratto.' },
  );
  const start = monthField('nuovo-inizio', 'Primo mese del contratto');
  const end = monthField('nuovo-fine', 'Ultimo mese del contratto');
  const contractGood = (): boolean => {
    const [kind, first, last] = [type.read(), start.read(), end.read()];
    if (kind == null || first === null || last === null) return false;
    if (last < first) {
      sayUnder(end.wrap, 'L’ultimo mese viene prima del primo.');
      return false;
    }
    return true;
  };

  // 4 · Inquilini: what the core would refuse at «Salva», said here under its field (review I5).
  const tenantsGood = (): boolean => {
    // A closed room with a wrong field opens again, to show it.
    const openWrong = (): void => {
      for (const r of rooms) {
        if (r.tenantBox.querySelector('[aria-invalid="true"]') !== null) r.open();
      }
    };
    const stays = rooms.map((r) => r.tenant.read());
    if (!good(stays)) {
      openWrong();
      return false;
    }
    const first = start.read();
    const last = end.read();
    const known = new Set(choices.people.map((p) => nameKey(p.name)));
    const seen = new Set<string>();
    let ok = true;
    stays.forEach((stay, i) => {
      const box = rooms[i]?.tenantBox;
      if (stay == null || box === undefined) return;
      const id = (what: string): string => `camera-${String(i + 1)}-${what}`;
      const say = (what: string, text: string): void => {
        sayAt(box, id(what), text);
        ok = false;
      };
      if (first != null && last != null && (stay.from < first || stay.from > last)) {
        say('da', 'Il primo mese è fuori dai mesi del contratto.');
      }
      if (stay.to !== undefined && stay.to < stay.from) {
        say('a', 'L’ultimo mese viene prima del primo.');
      } else if (stay.to !== undefined && last != null && stay.to > last) {
        say('a', 'L’ultimo mese è dopo la fine del contratto.');
      }
      const { who } = stay;
      const fresh = 'name' in who ? who.name : undefined;
      const same = 'name' in who ? `nome:${nameKey(who.name)}` : `id:${who.tenantId}`;
      if (fresh !== undefined && known.has(nameKey(fresh))) {
        say('persona', `C’è già una persona che si chiama ${fresh}: sceglila dall’elenco.`);
      } else if (seen.has(same)) {
        say(fresh === undefined ? 'chi' : 'persona', 'Questa persona è già in un’altra camera.');
      }
      seen.add(same);
    });
    openWrong();
    return ok;
  };

  // Robin's own folder of the apartment, in the group folder (user1, 10 Dec 2026: no other).
  const folder = (): string => apartmentFolder(name.wrap.querySelector('input')?.value ?? '');

  // Every step was checked on the way: the values are read once more, all good.
  const collect = (): NewApartment => {
    const text = <T>(field: Field<T>): T => field.read() as T;
    const bankId = text(bank);
    const ibanText = text(iban);
    const units = cadastre.read();
    const addressText = text(address);
    const condoMonth = text(condo);
    return {
      name: text(name) ?? '',
      locatore: text(locatore) ?? '',
      ...optional('address', addressText),
      ...optional('cadastre', units),
      rooms: rooms.map((r) => {
        const tenant = r.tenant.read();
        return { name: text(r.name) ?? '', ...optional('tenant', tenant) };
      }),
      startMonth: Number(text(startMonth)),
      ...(condoMonth === undefined ? {} : { condoStartMonth: Number(condoMonth) }),
      condoDifferenceTo: text(difference) ?? 'owner',
      contract: {
        type: text(type) ?? 'altro',
        start: text(start),
        end: text(end),
        settlement: text(settlement) ?? 'annuale',
      },
      ...(bankId === undefined
        ? {}
        : { account: { bankProfileId: bankId, ...optional('iban', ibanText) } }),
    };
  };

  // 5 · Riepilogo
  const summary = el('dl', 'new-summary');
  const fill = (): void => {
    const input = collect();
    const line = (term: string, text: string): HTMLElement[] => [
      el('dt', '', term),
      el('dd', '', text),
    ];
    const chosen = (select: HTMLSelectElement | null): string =>
      select?.selectedOptions[0]?.text ?? '';
    const stays = input.rooms.filter((r) => r.tenant !== undefined).length;
    const beds = input.rooms.length;
    const { contract } = input;
    summary.replaceChildren(
      ...line(
        'Appartamento',
        `${input.name}, ${String(beds)} ${beds === 1 ? 'posto letto' : 'posti letto'}`,
      ),
      ...line(
        'Conto',
        input.account === undefined
          ? 'Nessun conto per ora'
          : chosen(panel.querySelector('#nuovo-banca')),
      ),
      ...line(
        'Contratto',
        `${contract.type}, da ${monthName(contract.start)} a ${monthName(contract.end)}, conguaglio ${chosen(panel.querySelector('#nuovo-conguaglio')).toLocaleLowerCase('it')}`,
      ),
      ...line(
        'Inquilini',
        stays === 0 ? 'Nessuno per ora' : `${String(stays)} su ${String(beds)} camere`,
      ),
      // Made at «Salva» when missing; Robin never removes a folder.
      ...line('Cartelle', `${folder()}: Bollette, Contratti e Da_smistare`),
    );
  };

  const steps: Step[] = [
    {
      title: 'Appartamento',
      hint: 'Nome, camere e regole del conguaglio.',
      box: section(
        'Appartamento',
        name.wrap,
        address.wrap,
        ...cadastre.wraps,
        bedsField.wrap,
        names,
        settlement.wrap,
        startMonth.wrap,
        condo.wrap,
        difference.wrap,
      ),
      ok: () =>
        good([
          name.read(),
          address.read(),
          cadastre.read(),
          readBeds(),
          ...rooms.map((r) => r.name.read()),
          settlement.read(),
          startMonth.read(),
          condo.read(),
          difference.read(),
        ]),
    },
    {
      title: 'Conto',
      hint: 'Il locatore e il conto di cui Robin legge gli estratti.',
      // No bank yet: the account is made by the first statement, which also brings its IBAN.
      box:
        choices.banks.length === 0
          ? section(
              'Conto',
              locatore.wrap,
              el(
                'p',
                'field-help new-no-bank',
                'Il conto si collega dopo, quando importi il primo estratto conto: Da rivedere · Movimenti, «Importa estratto conto».',
              ),
            )
          : section('Conto', locatore.wrap, bank.wrap, iban.wrap),
      ok: () => good([locatore.read(), bank.read(), iban.read()]),
    },
    {
      title: 'Contratto',
      hint: 'Il tipo e i mesi del contratto.',
      box: section('Contratto', type.wrap, start.wrap, end.wrap),
      ok: contractGood,
    },
    {
      title: 'Inquilini',
      hint: 'Chi c’è in ogni camera e da quale mese. Anche nessuno.',
      box: section('Inquilini', people),
      ok: tenantsGood,
    },
    {
      title: 'Riepilogo',
      hint: 'Controlla e salva: tutto insieme, con un solo «Annulla».',
      box: section('Riepilogo', summary),
      ok: () => true,
    },
  ];

  const bar = el('ol', 'steps new-steps');
  bar.setAttribute('aria-label', 'Passi');
  const done = steps.map(() => el('span', 'visually-hidden', ' (fatto)'));
  const marks = steps.map((step, i) => {
    const mark = el('li', 'step');
    mark.title = step.hint;
    const dot = el('span', 'step-dot', String(i + 1));
    dot.setAttribute('aria-hidden', 'true');
    mark.append(dot, el('span', 'step-text', step.title));
    bar.append(mark);
    // What happens in the step, also for the keyboard and the screen reader (review M4).
    const hint = el('p', 'visually-hidden', step.hint);
    hint.id = `nuovo-passo-${String(i + 1)}`;
    // After the legend, which stays the caption of the fieldset (re-review m3).
    step.box.querySelector('legend')?.after(hint);
    step.box.setAttribute('aria-describedby', hint.id);
    return mark;
  });
  let at = 0;
  let moved = false;
  const panel = formPanel({
    title: 'Aggiungi appartamento',
    // That it is all saved at the end stays in sight (R542).
    intro:
      'L’appartamento, il suo conto, il contratto e chi c’è in ogni camera: Robin salva tutto insieme alla fine e crea le cartelle dell’appartamento.',
    fields: [bar, ...steps.map((s) => s.box)],
    submit: 'Salva',
    run: () => {
      if (at === steps.length - 1) {
        const input = collect();
        // The arrow back waits for the save, as the other buttons (review M5).
        back.disabled = true;
        return actions.create(input).then(
          (outcome) => {
            back.disabled = outcome.ok;
            // A refusal of a room (the beds, a person gone): back to its step, under its field.
            const room = outcome.ok
              ? -1
              : input.rooms.findIndex((r) => outcome.text.startsWith(`${r.name}:`));
            const box = rooms[room]?.tenantBox;
            if (box !== undefined) {
              go(3);
              sayAt(box, `camera-${String(room + 1)}-chi`, outcome.text);
              box.querySelector<HTMLElement>(`#camera-${String(room + 1)}-chi`)?.focus();
            }
            return outcome;
          },
          (error: unknown) => {
            back.disabled = false;
            throw error;
          },
        );
      }
      // Each step checks its fields when it is left; going back keeps everything.
      if (steps[at]?.ok() === true) {
        go(at + 1);
        moved = true;
      }
      return undefined;
    },
    actions,
    onClose,
  });
  const next = panel.querySelector<HTMLButtonElement>('button[type="submit"]');
  const cancel = panel.querySelector<HTMLButtonElement>('.review-actions .btn-secondary');
  const required = [...panel.querySelectorAll('.review-form > .field-help')].find(
    (p) => p.textContent === '* Campo obbligatorio',
  ) as HTMLElement | undefined;
  const back = el('button', 'btn btn-outline btn-step', '‹');
  back.type = 'button';
  back.setAttribute('aria-label', 'Passo precedente');
  back.title = 'Passo precedente';
  next?.before(back);
  const go = (to: number): void => {
    at = to;
    steps.forEach((step, i) => {
      step.box.hidden = i !== at;
      marks[i]?.classList.toggle('step-done', i < at);
      // Done: the tick alone, as in the settlement; the number would push it out of the dot.
      const dot = marks[i]?.querySelector('.step-dot');
      if (dot) dot.textContent = i < at ? '' : String(i + 1);
      const mark = done[i];
      if (mark !== undefined) {
        if (i < at) marks[i]?.append(mark);
        else mark.remove();
      }
      if (i === at) marks[i]?.setAttribute('aria-current', 'step');
      else marks[i]?.removeAttribute('aria-current');
    });
    const last = at === steps.length - 1;
    if (last) fill();
    if (steps[at]?.title === 'Inquilini') {
      const first = start.read();
      for (const r of rooms) r.enter(first);
    }
    if (next !== null) {
      next.textContent = last ? 'Salva' : '›';
      next.classList.toggle('btn-step', !last);
      if (last) {
        next.removeAttribute('aria-label');
        next.removeAttribute('title');
      } else {
        next.setAttribute('aria-label', 'Passo successivo');
        next.title = 'Passo successivo';
      }
    }
    back.hidden = at === 0;
    // «Riepilogo» has no required field (review M5).
    if (required !== undefined) required.hidden = at === steps.length - 1;
    // From the second step the arrow back takes the place of «Annulla»; «×» still closes.
    if (cancel !== null) cancel.hidden = at > 0;
  };
  back.addEventListener('click', () => {
    go(at - 1);
    steps[at]?.box.focus();
  });
  for (const step of steps) step.box.tabIndex = -1;
  // The focus goes to the step it opens, which the screen reader reads by its name.
  panel.querySelector('form')?.addEventListener('submit', () => {
    if (moved) steps[at]?.box.focus();
    moved = false;
  });
  go(0);
  panel.classList.add('new-apartment');
  return panel;
}

export interface ApartmentEditActions {
  save: (input: ApartmentEdit) => Promise<ActionOutcome>;
  /** R518: what depends on the periods the change makes different, read before saving. */
  check: (input: ApartmentEdit) => Promise<PeriodChange | undefined>;
  toast: Toast;
  reload: () => void;
}

/**
 * R518 (answer 25 of user1): what depends on the old periods, each with what to do: a recovery
 * gets its new period here (written with the change), a reopened closing stops the change (it
 * keeps its period, R515), files stay where they are (a yes).
 */
/** What stays as it is, without a choice here, asks a yes: files, recoveries keeping a label. */
const askYes = (change: PeriodChange): boolean =>
  !change.blocking && (change.files.length > 0 || change.recoveries.some((r) => !r.lost));

function periodChangeBox(
  change: PeriodChange,
  moves: Map<string, HTMLSelectElement>,
  yes: HTMLInputElement,
): HTMLElement[] {
  moves.clear();
  const items: HTMLElement[] = [];
  for (const r of change.recoveries) {
    const choice = el('select');
    choice.setAttribute('aria-label', `Nuovo periodo per: ${r.text}`);
    const first = el(
      'option',
      '',
      r.lost ? 'Scegli il periodo nuovo' : `Resta in «${r.periodLabel}»`,
    );
    first.value = '';
    choice.append(first);
    for (const label of r.choices) {
      const option = el('option', '', `Sposta in «${label}»`);
      option.value = label;
      choice.append(option);
    }
    moves.set(r.id, choice);
    const li = el(
      'li',
      '',
      `${r.text} · ${
        r.lost
          ? 'il periodo non ci sarà più'
          : `il periodo avrà altri mesi${r.months === undefined ? '' : `, ${r.months}`}`
      }: `,
    );
    li.append(choice);
    items.push(li);
  }
  for (const c of change.closings) {
    const li = el(
      'li',
      '',
      `Chiusura del periodo «${c.periodLabel}»: tiene il periodo con cui è stata fatta, quindi finché c’è il cambio non si può fare. Lascia i periodi come sono. `,
    );
    const a = el('a', '', `Apri il conguaglio ${c.periodLabel}`);
    a.href = c.href;
    li.append(a);
    items.push(li);
  }
  for (const r of change.relabels ?? []) {
    items.push(el('li', '', `La chiusura di «${r.from}» diventa «${r.to}»: stessi mesi.`));
  }
  if (change.files.length > 0) {
    items.push(
      el('li', '', `Restano dove sono, non vengono spostati: ${change.files.join(', ')}.`),
    );
  }
  const list = el('ul', 'period-change-list');
  list.append(...items);
  const out: HTMLElement[] = [
    el(
      'p',
      'field-help',
      'Con i nuovi periodi cambia questo: sistemalo qui, si salva insieme alla modifica.',
    ),
    list,
  ];
  if (askYes(change)) {
    const label = el('label', 'field-check');
    label.append(yes, el('span', '', 'Confermo: quello che resta va bene così'));
    out.push(label);
  }
  return out;
}

/**
 * «Modifica appartamento» (plan 69, R479): the form of «Aggiungi appartamento» with what is saved.
 * The name stays (it names the folder); a room with a tenant keeps its name; tenants are added
 * from «Inquilini».
 */
export function apartmentEditPanel(
  choices: EditChoices,
  actions: ApartmentEditActions,
  onClose: () => void,
): HTMLElement {
  const a = choices.apartment;
  const c = choices.contract;
  const address = lineField('modifica-indirizzo', 'Indirizzo', {
    help: 'Come è scritto sugli avvisi.',
    ...(a.address === undefined ? {} : { value: a.address }),
  });
  const cadastre = cadastreFields('modifica', a.cadastre);
  const locatore = lineField('modifica-locatore', 'Locatore', {
    error: 'Scrivi il locatore.',
    value: a.locatore,
  });
  const type = choiceField<Contract['type']>(
    'modifica-contratto',
    'Tipo di contratto',
    [
      ['1+1', '1+1'],
      ['3+2', '3+2'],
      ['4+4', '4+4'],
      ['altro', 'Altro'],
    ],
    { error: 'Scegli il tipo di contratto.', ...(c === undefined ? {} : { value: c.type }) },
  );
  const start = monthField('modifica-inizio', 'Primo mese del contratto', c?.start);
  const end = monthField('modifica-fine', 'Ultimo mese del contratto', c?.end);
  const settlement = choiceField<Contract['settlement']>(
    'modifica-conguaglio',
    'Periodo di conguaglio',
    [
      ['annuale', 'Ogni anno'],
      ['semestrale', 'Ogni 6 mesi'],
      ['trimestrale', 'Ogni 3 mesi'],
      ['intero-contratto', 'Tutto il contratto'],
    ],
    {
      error: 'Scegli il periodo di conguaglio.',
      ...(c === undefined ? {} : { value: c.settlement }),
    },
  );
  const startMonth = choiceField('modifica-annualita', 'L’annualità comincia a', MONTHS, {
    error: 'Scegli il mese.',
    value: String(a.startMonth),
  });
  const condo = choiceField('modifica-esercizio', 'L’esercizio del condominio comincia a', MONTHS, {
    none: 'Nessun condominio, o non so',
    ...(a.condoStartMonth === undefined ? {} : { value: String(a.condoStartMonth) }),
  });
  const difference = choiceField<ApartmentEdit['condoDifferenceTo']>(
    'modifica-differenza',
    'Differenza del condominio a carico di',
    [
      ['tenants', 'Inquilini'],
      ['owner', 'Proprietà'],
    ],
    {
      error: 'Scegli a carico di chi.',
      help: 'La differenza tra consuntivo e preventivo, quando arriva su una rata.',
      value: a.condoDifferenceTo,
    },
  );
  const confirm = el('input');
  confirm.type = 'checkbox';
  confirm.id = 'modifica-conferma';
  const confirmLabel = el('label', 'field-check');
  confirmLabel.append(
    confirm,
    el('span', '', 'Confermo: posti letto e inizio dell’annualità cambiano ogni conguaglio'),
  );
  const confirmBox = el('div', 'field');
  const confirmError = el('p', 'field-error');
  confirmError.id = 'modifica-conferma-errore';
  confirmError.setAttribute('role', 'alert');
  confirm.setAttribute('aria-describedby', confirmError.id);
  confirmBox.append(confirmLabel, el('p', 'field-help', 'Serve solo se li cambi.'), confirmError);
  // Asked here, next to the box, before Robin tries to save (the core would refuse anyway).
  const confirmed = (beds: number, startMonth: number): boolean => {
    const needed = beds !== a.rooms.length || startMonth !== a.startMonth;
    const good = !needed || confirm.checked;
    confirmError.textContent = good
      ? ''
      : 'Posti letto e inizio dell’annualità cambiano ogni conguaglio: spunta per confermare.';
    if (good) confirm.removeAttribute('aria-invalid');
    else confirm.setAttribute('aria-invalid', 'true');
    return good;
  };
  confirm.addEventListener('change', () => {
    if (!confirm.checked) return;
    confirmError.textContent = '';
    confirm.removeAttribute('aria-invalid');
  });

  // The rooms: one name per bed; one with a tenant keeps its name, said once over the rooms.
  const busy = new Set(choices.busyRooms);
  const note = el('p', 'field-help', 'Le camere con un inquilino non si rinominano.');
  note.id = 'modifica-camere-nota';
  const drawn: Field<string | undefined>[] = [];
  const roomName = (at: number): Field<string | undefined> => {
    const saved = a.rooms[at - 1];
    const field = lineField(`modifica-camera-${String(at)}`, `Camera ${String(at)}`, {
      error: 'Scrivi il nome della camera.',
      value: saved ?? `camera ${String(at)}`,
    });
    const input = field.wrap.querySelector('input');
    if (saved !== undefined && busy.has(saved) && input !== null) {
      input.setAttribute('readonly', '');
      const by = input.getAttribute('aria-describedby');
      input.setAttribute('aria-describedby', by === null ? note.id : `${note.id} ${by}`);
    }
    return field;
  };
  let rooms: Field<string | undefined>[] = [];
  const list = el('div', 'new-rooms');
  const draw = (n: number): void => {
    while (drawn.length < n) drawn.push(roomName(drawn.length + 1));
    rooms = drawn.slice(0, n);
    list.replaceChildren(...rooms.map((r) => r.wrap));
  };
  const readBeds = (): number | null => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    return bedsField.say(
      n >= 1 && n <= MOST_BEDS ? '' : `Scrivi un numero da 1 a ${String(MOST_BEDS)}.`,
    )
      ? n
      : null;
  };
  const beds = textInput(String(a.rooms.length), readBeds);
  beds.inputMode = 'numeric';
  const bedsField = fieldOf('modifica-posti', 'Posti letto', beds, { required: true });
  beds.addEventListener('input', () => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    if (n >= 1 && n <= MOST_BEDS) draw(n);
  });
  draw(a.rooms.length);

  const panel = formPanel({
    title: 'Modifica appartamento',
    // That the name cannot change is said where it is edited (R542).
    intro: 'Il nome resta: dà il nome alla cartella.',
    about: [`I dati di ${a.name}, come sono salvati. Gli inquilini si aggiungono da «Inquilini».`],
    fields: [
      section('Appartamento', address.wrap, ...cadastre.wraps, bedsField.wrap),
      section('Locatore', locatore.wrap),
      section('Contratto', type.wrap, start.wrap, end.wrap),
      section('Regole', settlement.wrap, startMonth.wrap, condo.wrap, difference.wrap, confirmBox),
      section('Camere', list),
    ],
    submit: 'Salva le modifiche',
    run: () => {
      const v = {
        address: address.read(),
        cadastre: cadastre.read(),
        beds: readBeds(),
        locatore: locatore.read(),
        type: type.read(),
        start: start.read(),
        end: end.read(),
        settlement: settlement.read(),
        startMonth: startMonth.read(),
        condo: condo.read(),
        difference: difference.read(),
      };
      const names = rooms.map((r) => r.read());
      const all = names.filter((r): r is string => typeof r === 'string');
      if (v.address === null || v.beds === null || v.locatore == null || v.type == null) return;
      if (v.cadastre === null) return;
      if (v.start === null || v.end === null || v.settlement == null) return;
      if (v.startMonth == null || v.condo === null || v.difference == null) return;
      if (all.length !== names.length || all.length !== v.beds) return;
      if (!confirmed(v.beds, Number(v.startMonth))) {
        confirm.focus();
        return;
      }
      return reconciled({
        ...(v.address === undefined ? {} : { address: v.address }),
        ...(v.cadastre === undefined ? {} : { cadastre: v.cadastre }),
        locatore: v.locatore,
        rooms: all,
        startMonth: Number(v.startMonth),
        ...(v.condo === undefined ? {} : { condoStartMonth: Number(v.condo) }),
        condoDifferenceTo: v.difference,
        contract: { type: v.type, start: v.start, end: v.end, settlement: v.settlement },
        confirmed: confirm.checked,
      });
    },
    actions,
    onClose,
  });
  panel.classList.add('new-apartment');
  // R518: what depends on the old periods is said, and settled, before the change is saved.
  const changeBox = el('div', 'field period-change');
  changeBox.setAttribute('aria-live', 'polite');
  panel.querySelector('.new-rooms')?.closest('fieldset, section, div')?.before(changeBox);
  // Right over the rooms, after the box of R518.
  if (a.rooms.some((r) => busy.has(r))) list.before(note);
  const yes = el('input');
  yes.type = 'checkbox';
  yes.id = 'modifica-periodi-conferma';
  const moves = new Map<string, HTMLSelectElement>();
  let shown = '';
  const show = (change: PeriodChange | undefined): void => {
    shown = change === undefined ? '' : JSON.stringify(change);
    yes.checked = false;
    changeBox.replaceChildren(...(change === undefined ? [] : periodChangeBox(change, moves, yes)));
  };
  async function reconciled(input: ApartmentEdit): Promise<ActionOutcome> {
    const change = await actions.check(input);
    const now = change === undefined ? '' : JSON.stringify(change);
    if (change === undefined) {
      show(undefined);
      return actions.save(input);
    }
    if (now !== shown) {
      show(change);
      return { ok: false, text: 'Guarda cosa dipende dai periodi di prima, poi salva di nuovo.' };
    }
    if (change.blocking) {
      return {
        ok: false,
        text: 'Una chiusura tiene il suo periodo: con questi periodi la modifica non si può salvare.',
      };
    }
    const chosen = change.recoveries.flatMap((r) => {
      const label = moves.get(r.id)?.value ?? '';
      return label === '' ? [] : [{ recoveryId: r.id, periodLabel: label }];
    });
    const missing = change.recoveries.find(
      (r) => r.lost && !chosen.some((m) => m.recoveryId === r.id),
    );
    if (missing !== undefined) {
      moves.get(missing.id)?.focus();
      return {
        ok: false,
        text: 'Scegli il periodo nuovo dei recuperi il cui periodo non ci sarà più.',
      };
    }
    if (askYes(change) && !yes.checked) {
      yes.focus();
      return { ok: false, text: 'Guarda cosa dipende dai periodi di prima e spunta la conferma.' };
    }
    return actions.save(chosen.length === 0 ? input : { ...input, moves: chosen });
  }
  return panel;
}

export interface ContractNewActions {
  add: (
    input: Pick<Contract, 'type' | 'start' | 'end'> & { continuing: string[] },
  ) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

/**
 * «Nuovo contratto» (R549): a contract after the latest, which stays as it is; the first month is
 * proposed the month after its end, the last is typed, as in «Aggiungi appartamento». R552: «Chi
 * resta», the tenants there at the end of the latest, ticked: who stays goes into the new one.
 */
export function contractNewPanel(
  choices: Pick<EditChoices, 'apartment' | 'contract' | 'staying'>,
  actions: ContractNewActions,
  onClose: () => void,
): HTMLElement {
  const latest = choices.contract;
  const type = choiceField<Contract['type']>(
    'altro-contratto',
    'Tipo di contratto',
    [
      ['1+1', '1+1'],
      ['3+2', '3+2'],
      ['4+4', '4+4'],
      ['altro', 'Altro'],
    ],
    { error: 'Scegli il tipo di contratto.' },
  );
  const start = monthField(
    'altro-contratto-inizio',
    'Primo mese del contratto',
    latest === undefined ? undefined : addMonths(latest.end, 1),
  );
  const end = monthField('altro-contratto-fine', 'Ultimo mese del contratto');
  const stays = choices.staying.map((stay) => {
    const box = el('input');
    box.type = 'checkbox';
    box.checked = true;
    box.value = stay.tenancyId;
    const label = el('label', 'field-check');
    // R552 review: a last month written on the stay is said, the box still ticked.
    const out =
      stay.lastMonth === undefined
        ? []
        : [`esce ${stay.lastMonth.slice(5, 7)}/${stay.lastMonth.slice(0, 4)}`];
    label.append(
      box,
      el(
        'span',
        '',
        [stay.name, ...(stay.room === undefined ? [] : [stay.room]), ...out].join(' · '),
      ),
    );
    return { box, label };
  });
  const panel = formPanel({
    title: `Nuovo contratto · ${choices.apartment.name}`,
    about: [
      latest === undefined
        ? 'Un contratto nuovo dell’appartamento.'
        : `Il contratto da ${monthName(latest.start)} a ${monthName(latest.end)} resta com’è. Il conguaglio segue la regola dell’appartamento.`,
    ],
    fields: [
      section('Contratto', type.wrap, start.wrap, end.wrap),
      ...(stays.length === 0 ? [] : [section('Chi resta', ...stays.map((s) => s.label))]),
    ],
    submit: 'Aggiungi contratto',
    run: () => {
      const [kind, first, last] = [type.read(), start.read(), end.read()];
      if (kind == null || first === null || last === null) return;
      if (last < first) {
        sayUnder(end.wrap, 'L’ultimo mese viene prima del primo.');
        return;
      }
      const continuing = stays.filter((s) => s.box.checked).map((s) => s.box.value);
      return actions.add({ type: kind, start: first, end: last, continuing });
    },
    actions,
    onClose,
  });
  panel.classList.add('new-apartment');
  return panel;
}

export interface TenantAddActions {
  add: (stay: { room: string } & NonNullable<NewRoom['tenant']>) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

/** «Aggiungi inquilino» (plan 69): a room of the apartment and who goes in, from which month. */
export function tenantAddPanel(
  choices: Pick<EditChoices, 'people'> & { rooms: string[]; busyRooms?: string[]; room?: string },
  actions: TenantAddActions,
  onClose: () => void,
): HTMLElement {
  const room = choiceField(
    'nuovo-inquilino-camera',
    'Camera',
    choices.rooms.map(
      (r) =>
        [r, choices.busyRooms?.includes(r) === true ? `${r} · ha già un inquilino` : r] as const,
    ),
    { error: 'Scegli la camera.', ...(choices.room === undefined ? {} : { value: choices.room }) },
  );
  const tenant = tenantFields((what) => `nuovo-inquilino-${what}`, choices.people, true);
  return formPanel({
    title: 'Aggiungi inquilino',
    about: ['Chi entra, in quale camera e da quale mese: il mese deve stare dentro un contratto.'],
    fields: [room.wrap, tenant.who, tenant.more],
    submit: 'Aggiungi inquilino',
    run: () => {
      const where = room.read();
      const who = tenant.read();
      if (where == null || who == null) return;
      return actions.add({ room: where, ...who });
    },
    actions,
    onClose,
  });
}

export interface TenantEditActions {
  save: (input: TenantEdit) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

/**
 * «Modifica» on the page of a tenant (plan 72, R493): the name, the latest stay in the apartment
 * and the personal data that fill the forms, with what is saved.
 */
export function tenantEditPanel(
  choices: TenantEditChoices,
  actions: TenantEditActions,
  onClose: () => void,
): HTMLElement {
  const id = (what: string): string => `modifica-inquilino-${what}`;
  const { value } = choices;
  const name = lineField(id('nome'), 'Nome', {
    error: 'Scrivi il nome dell’inquilino.',
    value: value.name,
  });
  const room = choiceField(
    id('camera'),
    'Camera',
    choices.rooms.map(
      (r) => [r, choices.busyRooms.includes(r) ? `${r} · ha già un inquilino` : r] as const,
    ),
    {
      error: 'Scegli la camera.',
      ...(value.room === undefined ? {} : { value: value.room }),
      ...(choices.takeover
        ? { help: 'In un subentro camera, primo e ultimo mese restano quelli del subentro.' }
        : {}),
    },
  );
  const from = monthField(id('da'), 'Primo mese', value.from);
  const to = monthField(id('a'), 'Ultimo mese', value.to, {
    help: 'Vuoto: resta fino alla fine del contratto.',
  });
  const rent = amountField(id('affitto'), true, value.rent, {
    label: 'Affitto al mese',
    help: 'In euro. Vale per tutta la presenza, anche per i mesi passati.',
    zero: true,
  });
  const forfait = amountField(id('forfait'), true, value.forfait, {
    label: 'Forfait spese al mese',
    help: 'In euro. Anche 0,00. Vale per tutta la presenza.',
    zero: true,
  });
  const deposit = amountField(id('caparra'), false, value.deposit, {
    label: 'Caparra attesa',
  });
  const personal = cardFields(id, value.card);
  return formPanel({
    title: `Modifica ${value.name}`,
    intro: `La presenza da ${monthName(value.from)}: quello che cambi vale per tutta la presenza.`,
    fields: [
      section('Inquilino', name.wrap, room.wrap, from.wrap, to.wrap),
      section('Affitto', rent.wrap, forfait.wrap, deposit.wrap),
      personal.box,
    ],
    submit: 'Salva le modifiche',
    run: () => {
      const r = {
        name: name.read(),
        room: room.read(),
        from: from.read(),
        to: to.read(),
        rent: rent.read(),
        forfait: forfait.read(),
        deposit: deposit.read(),
        card: personal.read(),
      };
      if (r.name == null || r.room == null || r.from == null || r.rent == null) return;
      if (r.forfait == null || r.to === null || r.deposit === null || r.card === null) return;
      return actions.save({
        name: r.name,
        room: r.room,
        from: r.from,
        ...optional('to', r.to),
        rent: r.rent,
        forfait: r.forfait,
        ...optional('deposit', r.deposit),
        card: r.card,
      });
    },
    actions,
    onClose,
  });
}
