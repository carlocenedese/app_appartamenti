/**
 * The panel of «Aggiungi appartamento» (Figma 20, plan 57): the five steps of the drawing as the
 * sections of one form. Nothing is proposed: every figure and rule is typed or chosen.
 */
import { normaliseIban } from '@bollette/core';
import type { Contract, YearMonth } from '@bollette/core';
import type { NewApartment, NewApartmentChoices, NewRoom } from './apartment-new-data';
import { amountField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import type { ActionOutcome } from './settlement-data';
import { el, monthOnly } from './view-util';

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
function monthField(id: string, label: string): Field<YearMonth> {
  const read = (): YearMonth | null => {
    const match = /^(\d{1,2})\/(\d{4})$/.exec(input.value.trim());
    const month = Number(match?.[1]);
    const good = match !== null && month >= 1 && month <= 12 && Number(match[2]) >= 1900;
    return say(good ? '' : 'Scrivi un mese come 10/2026.')
      ? (`${match?.[2] ?? ''}-${String(month).padStart(2, '0')}` as YearMonth)
      : null;
  };
  const input = textInput('', read);
  input.placeholder = 'mm/aaaa';
  const { wrap, say } = fieldOf(id, label, input, { required: true });
  return { wrap, read };
}

function choiceField<T extends string>(
  id: string,
  label: string,
  options: readonly (readonly [T, string])[],
  more: { error?: string; help?: string; none?: string } = {},
): Field<T | undefined> {
  const { wrap, node, say } = selectField(
    id,
    label,
    [['', more.none ?? 'Scegli'], ...options],
    '',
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

interface RoomFields {
  wrap: HTMLElement;
  read: () => NewRoom | null;
}

function roomFields(at: number, people: NewApartmentChoices['people']): RoomFields {
  const id = (what: string): string => `camera-${String(at)}-${what}`;
  const name = lineField(id('nome'), 'Nome della camera', {
    error: 'Scrivi il nome della camera.',
    value: `camera ${String(at)}`,
  });
  const who = selectField(
    id('chi'),
    'Inquilino',
    [['', 'Nessuno'], [NEW, 'Una persona nuova…'], ...people.map((p) => [p.id, p.name] as const)],
    '',
  );
  const fresh = lineField(id('persona'), 'Nome dell’inquilino', {
    error: 'Scrivi il nome dell’inquilino.',
  });
  const from = monthField(id('da'), 'Primo mese');
  const rent = amountField(id('affitto'), true, undefined, {
    label: 'Affitto al mese',
    help: 'In euro, come 450,00.',
    zero: true,
  });
  const forfait = amountField(id('forfait'), true, undefined, {
    label: 'Forfait spese al mese',
    help: 'In euro. Anche 0,00.',
    zero: true,
  });
  const deposit = amountField(id('caparra'), false, undefined, {
    label: 'Caparra attesa',
    help: 'Facoltativa, in euro.',
  });
  const more = el('div', 'new-room-tenant');
  more.append(fresh.wrap, from.wrap, rent.wrap, forfait.wrap, deposit.wrap);
  const show = (): void => {
    more.hidden = who.node.value === '';
    fresh.wrap.hidden = who.node.value !== NEW;
  };
  who.node.addEventListener('change', show);
  show();
  const wrap = section(`Camera ${String(at)}`, name.wrap, who.wrap, more);
  return {
    wrap,
    read: () => {
      const room = name.read();
      if (who.node.value === '') return room === null || room === undefined ? null : { name: room };
      const isNew = who.node.value === NEW;
      const newName = isNew ? fresh.read() : undefined;
      const start = from.read();
      const r = rent.read();
      const f = forfait.read();
      const d = deposit.read();
      if (room === null || room === undefined || newName === null || start === null) return null;
      if (r === null || r === undefined || f === null || f === undefined || d === null) return null;
      return {
        name: room,
        tenant: {
          who: newName === undefined ? { tenantId: who.node.value } : { name: newName },
          from: start,
          rent: r,
          forfait: f,
          ...(d === undefined ? {} : { deposit: d }),
        },
      };
    },
  };
}

export function apartmentPanel(
  choices: NewApartmentChoices,
  actions: ApartmentNewActions,
  onClose: () => void,
): HTMLElement {
  const name = lineField('nuovo-nome', 'Nome', {
    error: 'Scrivi il nome dell’appartamento.',
    help: 'Come lo chiamate. Dà il nome alla sua cartella.',
  });
  const address = lineField('nuovo-indirizzo', 'Indirizzo', {
    help: 'Facoltativo, come è scritto sugli avvisi.',
  });
  const locatore = lineField('nuovo-locatore', 'Locatore', { error: 'Scrivi il locatore.' });
  const bank = choiceField(
    'nuovo-banca',
    'Banca del conto',
    choices.banks.map((b) => [b.id, b.name] as const),
    {
      none: 'Nessun conto per ora',
      help:
        choices.banks.length === 0
          ? 'Robin non conosce ancora nessuna banca.'
          : 'Facoltativa: il conto di cui Robin legge gli estratti.',
    },
  );
  const iban = lineField('nuovo-iban', 'IBAN', {
    help: 'Facoltativo, del conto della banca scelta.',
    check: (text) =>
      normaliseIban(text) === undefined
        ? 'L’IBAN non è valido: controllalo.'
        : bank.read() === undefined
          ? 'Per salvare l’IBAN scegli la banca del conto.'
          : '',
  });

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
  const settlement = choiceField<Contract['settlement']>(
    'nuovo-conguaglio',
    'Periodo di conguaglio',
    [
      ['annuale', 'Ogni anno'],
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
  const list = el('div', 'new-rooms');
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
  const bedsField = fieldOf('nuovo-posti', 'Posti letto', beds, { required: true });
  beds.addEventListener('input', () => {
    const n = /^\d{1,2}$/.test(beds.value.trim()) ? Number(beds.value) : 0;
    if (n < 1 || n > MOST_BEDS) return;
    while (drawn.length < n) drawn.push(roomFields(drawn.length + 1, choices.people));
    rooms = drawn.slice(0, n);
    list.replaceChildren(...rooms.map((r) => r.wrap));
  });

  const panel = formPanel({
    title: 'Aggiungi appartamento',
    intro:
      'L’appartamento, il suo contratto e chi c’è in ogni camera. Robin non propone regole: le scegli tu.',
    fields: [
      section('Appartamento', name.wrap, address.wrap, bedsField.wrap),
      section('Locatore e conto', locatore.wrap, bank.wrap, iban.wrap),
      section('Contratto', type.wrap, start.wrap, end.wrap),
      section('Regole', settlement.wrap, startMonth.wrap, condo.wrap, difference.wrap),
      section('Camere', el('p', 'field-help', 'Una per posto letto: scrivi prima i posti.'), list),
    ],
    submit: 'Crea appartamento',
    run: () => {
      // Every field says what is wrong with it, not only the first.
      const v = {
        name: name.read(),
        address: address.read(),
        beds: readBeds(),
        locatore: locatore.read(),
        bank: bank.read(),
        iban: iban.read(),
        type: type.read(),
        start: start.read(),
        end: end.read(),
        settlement: settlement.read(),
        startMonth: startMonth.read(),
        condo: condo.read(),
        difference: difference.read(),
      };
      const read = rooms.map((r) => r.read());
      const all = read.filter((r) => r !== null);
      const { type: kind, start: first, end: last, settlement: period } = v;
      if (v.name == null || v.address === null || v.beds === null || v.locatore == null) return;
      if (v.bank === null || v.iban === null || kind == null || first === null) return;
      if (last === null || period == null || v.startMonth == null || v.condo === null) return;
      if (v.difference == null || all.length !== read.length || v.beds !== read.length) return;
      return actions.create({
        name: v.name,
        locatore: v.locatore,
        ...(v.address === undefined ? {} : { address: v.address }),
        rooms: all,
        startMonth: Number(v.startMonth),
        ...(v.condo === undefined ? {} : { condoStartMonth: Number(v.condo) }),
        condoDifferenceTo: v.difference,
        contract: { type: kind, start: first, end: last, settlement: period },
        ...(v.bank === undefined
          ? {}
          : {
              account: { bankProfileId: v.bank, ...(v.iban === undefined ? {} : { iban: v.iban }) },
            }),
      });
    },
    actions,
    onClose,
  });
  panel.classList.add('new-apartment');
  return panel;
}
