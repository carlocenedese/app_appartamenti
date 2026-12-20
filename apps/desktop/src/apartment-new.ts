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
  NewContract,
  NewRoom,
  NewStay,
  PeriodChange,
  TenantCardFields,
  TenantEdit,
  TenantEditChoices,
} from './apartment-new-data';
import { APARTMENT_FOLDERS, PERIOD_OF_STAYS, whyRefused } from './apartment-new-data';
import { TEXT } from './apartment-new.text';
import { amountField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import { parseDate } from './review-model';
import type { ActionOutcome } from './settlement-data';
import { periodChangeGuard } from './period-change-box';
import type { Toast } from './toast';
import { button, day, el, italian, list, monthName, monthOnly } from './view-util';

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
const SETTLEMENTS = (['annuale', 'semestrale', 'trimestrale', 'intero-contratto'] as const).map(
  (value) => [value, TEXT.settlements[value]] as const,
);
const CONTRACT_TYPES = [
  ['1+1', '1+1'],
  ['3+2', '3+2'],
  ['4+4', '4+4'],
  ['altro', TEXT.other],
] as const;
const DIFFERENCE_TO = [
  ['tenants', TEXT.tenants],
  ['owner', TEXT.owner],
] as const;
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
    return say(good ? '' : TEXT.writeMonth)
      ? (`${match?.[2] ?? ''}-${String(month).padStart(2, '0')}` as YearMonth)
      : null;
  };
  const input = textInput(
    value === undefined ? '' : `${value.slice(5, 7)}/${value.slice(0, 4)}`,
    read,
  );
  input.placeholder = TEXT.monthPlaceholder;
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
    [['', more.none ?? TEXT.choose], ...options],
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
    check: (text) => (parseDate(text) === undefined ? TEXT.writeDate : ''),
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
  const sheet = lineField(`${prefix}-foglio`, TEXT.sheet, {
    ...(help === undefined ? {} : { help }),
    ...(value === undefined ? {} : { value: value.sheet }),
  });
  const parcel = lineField(`${prefix}-particella`, TEXT.parcel, {
    ...(value === undefined ? {} : { value: value.parcel }),
  });
  const sub = lineField(`${prefix}-subalterno`, TEXT.sub, {
    ...(value === undefined ? {} : { value: value.sub }),
  });
  const fields = [sheet, parcel, sub];
  // The land registry words stay Italian in every language (glossary): marked for screen readers.
  for (const f of fields) {
    const label = f.wrap.querySelector<HTMLElement>('.field-label');
    if (label !== null) italian(label);
  }
  return {
    wraps: fields.map((f) => f.wrap),
    read: (required) => {
      const [s, p, u] = fields.map((f) => f.read());
      if (s === undefined && p === undefined && u === undefined && !required) return undefined;
      if (s == null || p == null || u == null) {
        // Said under the first empty one.
        const empty = [s, p, u].findIndex((x) => x == null);
        sayUnder(fields[empty]?.wrap ?? sheet.wrap, required ? TEXT.unitAll : TEXT.unitOrNone);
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
  const own = unitFields(prefix, values[0], TEXT.cadastreHelp);
  const count = (): number | undefined => {
    const text = howMany.value.trim();
    if (text === '') return 0;
    // A folder saved with more keeps its number.
    const most = Math.max(MOST_UNITS, values.length - 1);
    return /^\d{1,2}$/.test(text) && Number(text) <= most ? Number(text) : undefined;
  };
  const readCount = (): number | null => {
    const n = count();
    return countField.say(n === undefined ? TEXT.numberUpTo(0, MOST_UNITS) : '') ? (n ?? 0) : null;
  };
  const howMany = textInput(values.length > 1 ? String(values.length - 1) : '', readCount);
  howMany.inputMode = 'numeric';
  const countField = fieldOf(`${prefix}-pertinenze`, TEXT.units, howMany, {
    help: TEXT.unitsHelp,
  });
  const box = el('div', 'new-units');
  // Every pertinenza drawn so far: a lower number keeps what was typed in the others.
  const drawn: { box: HTMLElement; unit: ReturnType<typeof unitFields> }[] = [];
  const draw = (): void => {
    const n = count() ?? 0;
    while (drawn.length < n) {
      const at = drawn.length + 1;
      const unit = unitFields(`${prefix}-pertinenza-${String(at)}`, values[at]);
      drawn.push({ box: section(TEXT.unit(at), ...unit.wraps), unit });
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
        sayUnder(own.wraps[0] ?? box, TEXT.cadastreFirst);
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
  const taxCode = lineField(id('codice-fiscale'), TEXT.taxCode, {
    ...(card.taxCode === undefined ? {} : { value: card.taxCode }),
  });
  const birthPlace = lineField(id('luogo-nascita'), TEXT.birthPlace, {
    ...(card.birthPlace === undefined ? {} : { value: card.birthPlace }),
  });
  const birthDate = dayField(id('data-nascita'), TEXT.birthDate, card.birthDate as ISODate);
  const residence = lineField(id('residenza'), TEXT.residence, {
    ...(card.residence === undefined ? {} : { value: card.residence }),
  });
  const docNumber = lineField(id('documento'), TEXT.docNumber, {
    ...(doc === undefined ? {} : { value: doc.number }),
  });
  const docIssuer = lineField(id('documento-ente'), TEXT.docIssuer, {
    ...(doc?.issuer === undefined ? {} : { value: doc.issuer }),
  });
  const docIssued = dayField(id('documento-rilascio'), TEXT.docIssued, doc?.issuedOn as ISODate);
  const docExpires = dayField(id('documento-scadenza'), TEXT.docExpires, doc?.expiresOn as ISODate);
  const box = section(
    TEXT.personal,
    taxCode.wrap,
    birthPlace.wrap,
    birthDate.wrap,
    residence.wrap,
    docNumber.wrap,
    docIssuer.wrap,
    docIssued.wrap,
    docExpires.wrap,
  );
  box.append(el('p', 'list-detail', TEXT.personalHelp));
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
        sayUnder(docNumber.wrap, TEXT.docNumberFirst);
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
    TEXT.tenant,
    [
      ['', required ? TEXT.choose : TEXT.nobody],
      [NEW, TEXT.newPerson],
      ...people.map((p) => [p.id, p.name] as const),
    ],
    '',
    { required },
  );
  const fresh = lineField(id('persona'), TEXT.tenantName, {
    error: TEXT.writeTenantName,
  });
  const from = monthField(id('da'), TEXT.firstMonth);
  const to = monthField(id('a'), TEXT.lastMonth, undefined, {
    help: TEXT.lastMonthHelp,
  });
  const rent = amountField(id('affitto'), true, undefined, {
    label: TEXT.rent,
    zero: true,
  });
  const forfait = amountField(id('forfait'), true, undefined, {
    label: TEXT.forfait,
    help: TEXT.forfaitHelp,
    zero: true,
  });
  const deposit = amountField(id('caparra'), false, undefined, {
    label: TEXT.deposit,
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
        return who.say(required ? TEXT.chooseTenant : '') ? undefined : null;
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
  const name = lineField(id('nome'), TEXT.roomName(at), {
    error: TEXT.writeRoomName,
    // Saved as the room's name: Italian in every language (plan 106).
    value: `camera ${String(at)}`,
  });
  const tenant = tenantFields(id, people, false, true);
  // A tenant written in full closes to one line with a pencil, to keep the rooms in sight
  // (user1, 16 Dec 2026).
  const edit = el('div', 'new-room-edit');
  const done = el('div', 'new-room-done');
  const said = el('span', 'new-room-said');
  const reopen = button(TEXT.edit, () => {
    open();
    tenantBox.querySelector<HTMLElement>(`#${id('chi')}`)?.focus();
  });
  reopen.className = 'btn btn-secondary btn-small';
  const pencil = el('span', 'icon icon-pencil');
  pencil.setAttribute('aria-hidden', 'true');
  reopen.prepend(pencil);
  done.append(said, reopen);
  done.hidden = true;
  const close = button(TEXT.done, () => {
    const stay = tenant.read();
    if (stay == null) return;
    const { who } = stay;
    const person = 'name' in who ? who.name : people.find((p) => p.id === who.tenantId)?.name;
    said.textContent = [
      person ?? '',
      TEXT.stayMonths(monthName(stay.from), stay.to === undefined ? undefined : monthName(stay.to)),
      TEXT.stayAmounts(formatEuro(stay.rent), formatEuro(stay.forfait)),
    ].join(' · ');
    edit.hidden = true;
    done.hidden = false;
    reopen.focus();
  });
  close.className = 'btn btn-outline btn-small new-room-close';
  tenant.more.append(close);
  edit.append(tenant.who, tenant.more);
  const tenantBox = section(TEXT.room(at), done, edit);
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
      const title = name.wrap.querySelector('input')?.value.trim() || TEXT.room(at);
      const legend = tenantBox.querySelector('legend');
      if (legend !== null) legend.textContent = title;
      reopen.setAttribute('aria-label', TEXT.editNamed(title));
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
  const name = lineField('nuovo-nome', TEXT.name, {
    error: TEXT.writeApartmentName,
    help: TEXT.nameHelp,
  });
  const address = lineField('nuovo-indirizzo', TEXT.address, {
    help: TEXT.addressHelp,
  });
  const cadastre = cadastreFields('nuovo');
  const settlement = choiceField<Contract['settlement']>(
    'nuovo-conguaglio',
    TEXT.settlementPeriod,
    SETTLEMENTS,
    { error: TEXT.chooseSettlement },
  );
  const startMonth = choiceField('nuovo-annualita', TEXT.leaseYearStarts, MONTHS, {
    error: TEXT.chooseMonth,
  });
  const condo = choiceField('nuovo-esercizio', TEXT.condoStarts, MONTHS, {
    none: TEXT.noCondo,
  });
  const difference = choiceField<NewApartment['condoDifferenceTo']>(
    'nuovo-differenza',
    TEXT.difference,
    DIFFERENCE_TO,
    {
      error: TEXT.chooseWho,
      help: TEXT.differenceHelp,
    },
  );
  let rooms: RoomFields[] = [];
  // Every room drawn so far: «12» typed over «3» passes through «1», and nothing typed is lost.
  const drawn: RoomFields[] = [];
  const names = el('div', 'new-rooms new-room-names');
  const people = el('div', 'new-rooms');
  const readBeds = (): number | null => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    return bedsField.say(n >= 1 && n <= MOST_BEDS ? '' : TEXT.numberUpTo(1, MOST_BEDS)) ? n : null;
  };
  const beds = textInput('', readBeds);
  beds.inputMode = 'numeric';
  const bedsField = fieldOf('nuovo-posti', TEXT.beds, beds, {
    required: true,
    help: TEXT.bedsHelp,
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
  const locatore = lineField('nuovo-locatore', TEXT.landlord, { error: TEXT.writeLandlord });
  const bank = choiceField(
    'nuovo-banca',
    TEXT.bank,
    choices.banks.map((b) => [b.id, b.name] as const),
    {
      none: TEXT.noAccount,
      help: TEXT.bankHelp,
    },
  );
  const iban = lineField('nuovo-iban', 'IBAN', {
    help: TEXT.ibanHelp,
    check: (text) =>
      normaliseIban(text) === undefined
        ? TEXT.badIban
        : bank.read() === undefined
          ? TEXT.ibanNeedsBank
          : '',
  });

  // 3 · Contratto
  const type = choiceField<Contract['type']>('nuovo-contratto', TEXT.contractType, CONTRACT_TYPES, {
    error: TEXT.chooseType,
  });
  const start = monthField('nuovo-inizio', TEXT.contractStart);
  const end = monthField('nuovo-fine', TEXT.contractEnd);
  const contractGood = (): boolean => {
    const [kind, first, last] = [type.read(), start.read(), end.read()];
    if (kind == null || first === null || last === null) return false;
    if (last < first) {
      sayUnder(end.wrap, TEXT.lastBeforeFirst);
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
        say('da', TEXT.firstOutside);
      }
      if (stay.to !== undefined && stay.to < stay.from) {
        say('a', TEXT.lastBeforeFirst);
      } else if (stay.to !== undefined && last != null && stay.to > last) {
        say('a', TEXT.lastAfterEnd);
      }
      const { who } = stay;
      const fresh = 'name' in who ? who.name : undefined;
      const same = 'name' in who ? `nome:${nameKey(who.name)}` : `id:${who.tenantId}`;
      if (fresh !== undefined && known.has(nameKey(fresh))) {
        say('persona', TEXT.nameTaken(fresh));
      } else if (seen.has(same)) {
        say(fresh === undefined ? 'chi' : 'persona', TEXT.inOtherRoom);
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
      ...line(TEXT.apartment, TEXT.summaryApartment(input.name, beds)),
      ...line(
        TEXT.account,
        input.account === undefined ? TEXT.noAccount : chosen(panel.querySelector('#nuovo-banca')),
      ),
      ...line(
        TEXT.contract,
        TEXT.summaryContract(
          contract.type,
          monthName(contract.start),
          monthName(contract.end),
          contract.settlement,
        ),
      ),
      ...line(TEXT.tenants, TEXT.summaryTenants(stays, beds)),
      // Made at «Salva» when missing; Robin never removes a folder.
      ...line(TEXT.folders, `${folder()}: ${list(APARTMENT_FOLDERS)}`),
    );
  };

  // The fourth step, «Inquilini»: by its place, never by its title (plan 106).
  const TENANTS_STEP = 3;
  const steps: Step[] = [
    {
      title: TEXT.apartment,
      hint: TEXT.apartmentHint,
      box: section(
        TEXT.apartment,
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
      title: TEXT.account,
      hint: TEXT.accountHint,
      // No bank yet: the account is made by the first statement, which also brings its IBAN.
      box:
        choices.banks.length === 0
          ? section(TEXT.account, locatore.wrap, el('p', 'field-help new-no-bank', TEXT.noBank))
          : section(TEXT.account, locatore.wrap, bank.wrap, iban.wrap),
      ok: () => good([locatore.read(), bank.read(), iban.read()]),
    },
    {
      title: TEXT.contract,
      hint: TEXT.contractHint,
      box: section(TEXT.contract, type.wrap, start.wrap, end.wrap),
      ok: contractGood,
    },
    {
      title: TEXT.tenants,
      hint: TEXT.tenantsHint,
      box: section(TEXT.tenants, people),
      ok: tenantsGood,
    },
    {
      title: TEXT.summary,
      hint: TEXT.summaryHint,
      box: section(TEXT.summary, summary),
      ok: () => true,
    },
  ];

  const bar = el('ol', 'steps new-steps');
  bar.setAttribute('aria-label', TEXT.steps);
  const done = steps.map(() => el('span', 'visually-hidden', TEXT.stepDone));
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
    title: TEXT.addApartment,
    // That it is all saved at the end stays in sight (R542).
    intro: TEXT.addIntro,
    fields: [bar, ...steps.map((s) => s.box)],
    submit: TEXT.save,
    run: () => {
      if (at === steps.length - 1) {
        const input = collect();
        // The arrow back waits for the save, as the other buttons (review M5).
        back.disabled = true;
        return actions.create(input).then(
          (outcome) => {
            back.disabled = outcome.ok;
            // A refusal of a room (the beds, a person gone): back to its step, under its field.
            // shortcut: matches the room name at the start of the text; a room named like another
            // refusal's opening would match. Move to a code when ActionOutcome gets a reason field.
            const room = outcome.ok
              ? -1
              : input.rooms.findIndex((r) => outcome.text.startsWith(`${r.name}:`));
            const box = rooms[room]?.tenantBox;
            if (box !== undefined) {
              go(TENANTS_STEP);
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
  // The line about «*» of `formPanel`, right before its buttons: found by its place, not its words.
  const beforeButtons = panel.querySelector(
    '.review-form > .review-actions',
  )?.previousElementSibling;
  const required =
    beforeButtons instanceof HTMLElement && beforeButtons.matches('.field-help')
      ? beforeButtons
      : undefined;
  const back = el('button', 'btn btn-outline btn-step', '‹');
  back.type = 'button';
  back.setAttribute('aria-label', TEXT.previous);
  back.title = TEXT.previous;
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
    if (at === TENANTS_STEP) {
      const first = start.read();
      for (const r of rooms) r.enter(first);
    }
    if (next !== null) {
      next.textContent = last ? TEXT.save : '›';
      next.classList.toggle('btn-step', !last);
      if (last) {
        next.removeAttribute('aria-label');
        next.removeAttribute('title');
      } else {
        next.setAttribute('aria-label', TEXT.next);
        next.title = TEXT.next;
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
  const address = lineField('modifica-indirizzo', TEXT.address, {
    help: TEXT.addressHelp,
    ...(a.address === undefined ? {} : { value: a.address }),
  });
  const cadastre = cadastreFields('modifica', a.cadastre);
  const locatore = lineField('modifica-locatore', TEXT.landlord, {
    error: TEXT.writeLandlord,
    value: a.locatore,
  });
  const type = choiceField<Contract['type']>(
    'modifica-contratto',
    TEXT.contractType,
    CONTRACT_TYPES,
    { error: TEXT.chooseType, ...(c === undefined ? {} : { value: c.type }) },
  );
  const start = monthField('modifica-inizio', TEXT.contractStart, c?.start);
  const end = monthField('modifica-fine', TEXT.contractEnd, c?.end);
  const settlement = choiceField<Contract['settlement']>(
    'modifica-conguaglio',
    TEXT.settlementPeriod,
    SETTLEMENTS,
    {
      error: TEXT.chooseSettlement,
      ...(c === undefined ? {} : { value: c.settlement }),
    },
  );
  const startMonth = choiceField('modifica-annualita', TEXT.leaseYearStarts, MONTHS, {
    error: TEXT.chooseMonth,
    value: String(a.startMonth),
  });
  const condo = choiceField('modifica-esercizio', TEXT.condoStarts, MONTHS, {
    none: TEXT.noCondo,
    ...(a.condoStartMonth === undefined ? {} : { value: String(a.condoStartMonth) }),
  });
  const difference = choiceField<ApartmentEdit['condoDifferenceTo']>(
    'modifica-differenza',
    TEXT.difference,
    DIFFERENCE_TO,
    {
      error: TEXT.chooseWho,
      help: TEXT.differenceHelp,
      value: a.condoDifferenceTo,
    },
  );
  const confirm = el('input');
  confirm.type = 'checkbox';
  confirm.id = 'modifica-conferma';
  const confirmLabel = el('label', 'field-check');
  confirmLabel.append(confirm, el('span', '', TEXT.confirmBeds));
  const confirmBox = el('div', 'field');
  const confirmError = el('p', 'field-error');
  confirmError.id = 'modifica-conferma-errore';
  confirmError.setAttribute('role', 'alert');
  confirm.setAttribute('aria-describedby', confirmError.id);
  confirmBox.append(confirmLabel, el('p', 'field-help', TEXT.confirmHelp), confirmError);
  // Asked here, next to the box, before Robin tries to save (the core would refuse anyway).
  const confirmed = (beds: number, startMonth: number): boolean => {
    const needed = beds !== a.rooms.length || startMonth !== a.startMonth;
    const good = !needed || confirm.checked;
    confirmError.textContent = good ? '' : TEXT.confirmNeeded;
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
  const note = el('p', 'field-help', TEXT.busyRooms);
  note.id = 'modifica-camere-nota';
  const drawn: Field<string | undefined>[] = [];
  const roomName = (at: number): Field<string | undefined> => {
    const saved = a.rooms[at - 1];
    const field = lineField(`modifica-camera-${String(at)}`, TEXT.room(at), {
      error: TEXT.writeRoomName,
      // Saved as the room's name: Italian in every language (plan 106).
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
    return bedsField.say(n >= 1 && n <= MOST_BEDS ? '' : TEXT.numberUpTo(1, MOST_BEDS)) ? n : null;
  };
  const beds = textInput(String(a.rooms.length), readBeds);
  beds.inputMode = 'numeric';
  const bedsField = fieldOf('modifica-posti', TEXT.beds, beds, { required: true });
  beds.addEventListener('input', () => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    if (n >= 1 && n <= MOST_BEDS) draw(n);
  });
  draw(a.rooms.length);

  // R571: the codes Robin learned from confirmed bills; one taken away goes with «Salva».
  const saved = a.supplyCodes ?? [];
  let kept = [...saved];
  const codes = el('ul', 'new-codes');
  codes.setAttribute('aria-label', TEXT.codes);
  const codesHelp = el('p', 'field-help', saved.length === 0 ? TEXT.noCodes : TEXT.codesHelp);
  const drawCodes = (): void =>
    codes.replaceChildren(
      ...kept.map((code) => {
        const row = el('li', '', code);
        const off = button(TEXT.remove, () => {
          const at = kept.indexOf(code);
          kept = kept.filter((c) => c !== code);
          drawCodes();
          // The focus stays in the list, or goes to its help when the list is empty.
          const next = codes.querySelectorAll('button')[Math.min(at, kept.length - 1)];
          if (next instanceof HTMLButtonElement) next.focus();
          else codesHelp.focus();
        });
        off.className = 'btn btn-secondary btn-small';
        off.setAttribute('aria-label', TEXT.removeCode(code));
        row.append(off);
        return row;
      }),
    );
  codesHelp.tabIndex = -1;
  drawCodes();

  // R518: what depends on the old periods is said, and settled, before the change is saved.
  const guard = periodChangeGuard({
    yesId: 'modifica-periodi-conferma',
    check: actions.check,
    save: actions.save,
    blocked: TEXT.blocked,
  });
  const panel = formPanel({
    title: TEXT.editApartment,
    // That the name cannot change is said where it is edited (R542).
    intro: TEXT.editIntro,
    about: [TEXT.editAbout(a.name)],
    fields: [
      section(TEXT.apartment, address.wrap, ...cadastre.wraps, bedsField.wrap),
      section(TEXT.landlord, locatore.wrap),
      section(TEXT.contract, type.wrap, start.wrap, end.wrap),
      section(
        TEXT.rules,
        settlement.wrap,
        startMonth.wrap,
        condo.wrap,
        difference.wrap,
        confirmBox,
      ),
      section(TEXT.rooms, list),
      section(TEXT.codes, codesHelp, codes),
    ],
    submit: TEXT.saveChanges,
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
      return guard
        .run({
          ...(v.address === undefined ? {} : { address: v.address }),
          ...(v.cadastre === undefined ? {} : { cadastre: v.cadastre }),
          locatore: v.locatore,
          rooms: all,
          startMonth: Number(v.startMonth),
          ...(v.condo === undefined ? {} : { condoStartMonth: Number(v.condo) }),
          condoDifferenceTo: v.difference,
          ...(kept.length === saved.length
            ? {}
            : { removedCodes: saved.filter((c) => !kept.includes(c)) }),
          contract: { type: v.type, start: v.start, end: v.end, settlement: v.settlement },
          confirmed: confirm.checked,
        })
        .then((out) => {
          // A code a linked utility uses stays: the list shows it again (the message names it).
          if (whyRefused(out) === 'codes-in-use') {
            kept = [...saved];
            drawCodes();
          }
          return out;
        });
    },
    actions,
    onClose,
  });
  panel.classList.add('new-apartment');
  panel.querySelector('.new-rooms')?.closest('fieldset, section, div')?.before(guard.box);
  // Right over the rooms, after the box of R518.
  if (a.rooms.some((r) => busy.has(r))) list.before(note);
  return panel;
}

export interface ContractNewActions {
  add: (input: NewContract & { continuing: string[] }) => Promise<ActionOutcome>;
  /** R554: what depends on the periods the new contract makes different, read before saving. */
  check: (input: NewContract & { continuing: string[] }) => Promise<PeriodChange | undefined>;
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
  const type = choiceField<Contract['type']>('altro-contratto', TEXT.contractType, CONTRACT_TYPES, {
    error: TEXT.chooseType,
  });
  const start = monthField(
    'altro-contratto-inizio',
    TEXT.contractStart,
    latest === undefined ? undefined : addMonths(latest.end, 1),
  );
  const end = monthField('altro-contratto-fine', TEXT.contractEnd);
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
        : [TEXT.leaves(`${stay.lastMonth.slice(5, 7)}/${stay.lastMonth.slice(0, 4)}`)];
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
  const guard = periodChangeGuard({
    yesId: 'nuovo-contratto-periodi-conferma',
    check: actions.check,
    save: actions.add,
    blocked: PERIOD_OF_STAYS,
  });
  const panel = formPanel({
    title: TEXT.newContract(choices.apartment.name),
    about: [
      latest === undefined
        ? TEXT.newContractAbout
        : TEXT.latestStays(monthName(latest.start), monthName(latest.end)),
    ],
    fields: [
      section(TEXT.contract, type.wrap, start.wrap, end.wrap),
      ...(stays.length === 0 ? [] : [section(TEXT.whoStays, ...stays.map((s) => s.label))]),
      guard.box,
    ],
    submit: TEXT.addContract,
    run: () => {
      const [kind, first, last] = [type.read(), start.read(), end.read()];
      if (kind == null || first === null || last === null) return;
      if (last < first) {
        sayUnder(end.wrap, TEXT.lastBeforeFirst);
        return;
      }
      const continuing = stays.filter((s) => s.box.checked).map((s) => s.box.value);
      return guard.run({ type: kind, start: first, end: last, continuing });
    },
    actions,
    onClose,
  });
  panel.classList.add('new-apartment');
  return panel;
}

export interface TenantAddActions {
  add: (stay: NewStay) => Promise<ActionOutcome>;
  /** R554: what depends on the periods the new stay makes different, read before saving. */
  check: (stay: NewStay) => Promise<PeriodChange | undefined>;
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
    TEXT.roomLabel,
    choices.rooms.map(
      (r) => [r, choices.busyRooms?.includes(r) === true ? TEXT.roomBusy(r) : r] as const,
    ),
    { error: TEXT.chooseRoom, ...(choices.room === undefined ? {} : { value: choices.room }) },
  );
  const tenant = tenantFields((what) => `nuovo-inquilino-${what}`, choices.people, true);
  const guard = periodChangeGuard({
    yesId: 'nuovo-inquilino-periodi-conferma',
    check: actions.check,
    save: actions.add,
    blocked: PERIOD_OF_STAYS,
  });
  return formPanel({
    title: TEXT.addTenant,
    about: [TEXT.addTenantAbout],
    fields: [room.wrap, tenant.who, tenant.more, guard.box],
    submit: TEXT.addTenant,
    run: () => {
      const where = room.read();
      const who = tenant.read();
      if (where == null || who == null) return;
      return guard.run({ room: where, ...who });
    },
    actions,
    onClose,
  });
}

export interface TenantEditActions {
  save: (input: TenantEdit) => Promise<ActionOutcome>;
  /** R554: what depends on the periods the new months make different, read before saving. */
  check: (input: TenantEdit) => Promise<PeriodChange | undefined>;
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
  const name = lineField(id('nome'), TEXT.name, {
    error: TEXT.writeTenantName,
    value: value.name,
  });
  const room = choiceField(
    id('camera'),
    TEXT.roomLabel,
    choices.rooms.map((r) => [r, choices.busyRooms.includes(r) ? TEXT.roomBusy(r) : r] as const),
    {
      error: TEXT.chooseRoom,
      ...(value.room === undefined ? {} : { value: value.room }),
      ...(choices.takeover ? { help: TEXT.takeoverHelp } : {}),
    },
  );
  const from = monthField(id('da'), TEXT.firstMonth, value.from);
  const to = monthField(id('a'), TEXT.lastMonth, value.to, {
    help: TEXT.lastMonthHelp,
  });
  const rent = amountField(id('affitto'), true, value.rent, {
    label: TEXT.rent,
    help: TEXT.rentHelp,
    zero: true,
  });
  const forfait = amountField(id('forfait'), true, value.forfait, {
    label: TEXT.forfait,
    help: TEXT.forfaitStayHelp,
    zero: true,
  });
  const deposit = amountField(id('caparra'), false, value.deposit, {
    label: TEXT.deposit,
  });
  const personal = cardFields(id, value.card);
  const guard = periodChangeGuard({
    yesId: id('periodi-conferma'),
    check: actions.check,
    save: actions.save,
    blocked: PERIOD_OF_STAYS,
  });
  return formPanel({
    title: TEXT.editNamed(value.name),
    intro: TEXT.stayIntro(monthName(value.from)),
    fields: [
      section(TEXT.tenant, name.wrap, room.wrap, from.wrap, to.wrap),
      section(TEXT.rentSection, rent.wrap, forfait.wrap, deposit.wrap),
      personal.box,
      guard.box,
    ],
    submit: TEXT.saveChanges,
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
      return guard.run({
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
