/**
 * The panel of «Aggiungi appartamento» (Figma 20, plan 57): the five steps of the drawing as the
 * sections of one form. Nothing is proposed: every figure and rule is typed or chosen.
 */
import { normaliseIban } from '@bollette/core';
import type { Contract, ISODate, YearMonth } from '@bollette/core';
import type {
  ApartmentEdit,
  EditChoices,
  NewApartment,
  NewApartmentChoices,
  NewRoom,
  PeriodChange,
  TenantEdit,
  TenantEditChoices,
} from './apartment-new-data';
import { amountField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import { parseDate } from './review-model';
import type { ActionOutcome } from './settlement-data';
import type { Toast } from './toast';
import { day, el, monthName, monthOnly } from './view-util';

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
function monthField(id: string, label: string, value?: YearMonth): Field<YearMonth>;
function monthField(
  id: string,
  label: string,
  value: YearMonth | undefined,
  optional: { help: string },
): Field<YearMonth | undefined>;
function monthField(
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

interface RoomFields {
  wrap: HTMLElement;
  read: () => NewRoom | null;
}

interface TenantFields {
  who: HTMLElement;
  more: HTMLElement;
  /** `undefined`: «Nessuno», when it may be chosen. */
  read: () => NewRoom['tenant'] | null;
}

/** Who, from when, rent, forfait and deposit: of a new room, or of «Aggiungi inquilino». */
function tenantFields(
  id: (what: string) => string,
  people: NewApartmentChoices['people'],
  required: boolean,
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
    help: 'Facoltativo: vuoto, resta fino alla fine del contratto.',
  });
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
  more.append(fresh.wrap, from.wrap, to.wrap, rent.wrap, forfait.wrap, deposit.wrap);
  const show = (): void => {
    more.hidden = who.node.value === '';
    fresh.wrap.hidden = who.node.value !== NEW;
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
      const start = from.read();
      const end = to.read();
      const r = rent.read();
      const f = forfait.read();
      const d = deposit.read();
      if (newName === null || start === null || end === null) return null;
      if (r === null || r === undefined || f === null || f === undefined || d === null) return null;
      return {
        who: newName === undefined ? { tenantId: who.node.value } : { name: newName },
        from: start,
        ...(end === undefined ? {} : { to: end }),
        rent: r,
        forfait: f,
        ...(d === undefined ? {} : { deposit: d }),
      };
    },
  };
}

function roomFields(at: number, people: NewApartmentChoices['people']): RoomFields {
  const id = (what: string): string => `camera-${String(at)}-${what}`;
  const name = lineField(id('nome'), 'Nome della camera', {
    error: 'Scrivi il nome della camera.',
    value: `camera ${String(at)}`,
  });
  const tenant = tenantFields(id, people, false);
  const wrap = section(`Camera ${String(at)}`, name.wrap, tenant.who, tenant.more);
  return {
    wrap,
    read: () => {
      const room = name.read();
      const who = tenant.read();
      if (room === null || room === undefined || who === null) return null;
      return who === undefined ? { name: room } : { name: room, tenant: who };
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
      `Chiusura riaperta del periodo «${c.periodLabel}»: tiene il periodo con cui è stata fatta, quindi finché c’è il cambio non si può fare. Lascia i periodi come sono. `,
    );
    const a = el('a', '', `Apri il conguaglio ${c.periodLabel}`);
    a.href = c.href;
    li.append(a);
    items.push(li);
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
    help: 'Facoltativo, come è scritto sugli avvisi.',
    ...(a.address === undefined ? {} : { value: a.address }),
  });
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

  // The rooms: one name per bed; one with a tenant keeps its name.
  const busy = new Set(choices.busyRooms);
  const drawn: Field<string | undefined>[] = [];
  const roomName = (at: number): Field<string | undefined> => {
    const saved = a.rooms[at - 1];
    const field = lineField(`modifica-camera-${String(at)}`, `Camera ${String(at)}`, {
      error: 'Scrivi il nome della camera.',
      value: saved ?? `camera ${String(at)}`,
      ...(saved !== undefined && busy.has(saved)
        ? { help: 'Ha un inquilino: il nome resta questo.' }
        : {}),
    });
    if (saved !== undefined && busy.has(saved)) {
      field.wrap.querySelector('input')?.setAttribute('readonly', '');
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
    intro: `I dati di ${a.name}, come sono salvati. Il nome resta: dà il nome alla cartella. Gli inquilini si aggiungono da «Inquilini».`,
    fields: [
      section('Appartamento', address.wrap, bedsField.wrap),
      section('Locatore', locatore.wrap),
      section('Contratto', type.wrap, start.wrap, end.wrap),
      section('Regole', settlement.wrap, startMonth.wrap, condo.wrap, difference.wrap, confirmBox),
      section('Camere', list),
    ],
    submit: 'Salva le modifiche',
    run: () => {
      const v = {
        address: address.read(),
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
      if (v.start === null || v.end === null || v.settlement == null) return;
      if (v.startMonth == null || v.condo === null || v.difference == null) return;
      if (all.length !== names.length || all.length !== v.beds) return;
      if (!confirmed(v.beds, Number(v.startMonth))) {
        confirm.focus();
        return;
      }
      return reconciled({
        ...(v.address === undefined ? {} : { address: v.address }),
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
        text: 'Una chiusura riaperta tiene il suo periodo: con questi periodi la modifica non si può salvare.',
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
    intro: 'Chi entra, in quale camera e da quale mese: il mese deve stare dentro un contratto.',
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
    help: 'Facoltativo: vuoto, resta fino alla fine del contratto.',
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
    help: 'Facoltativa, in euro.',
  });
  const { card } = value;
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
  const personal = section(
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
  personal.append(
    el('p', 'list-detail', 'Facoltativi: Robin li usa per compilare i moduli. Restano riservati.'),
  );
  return formPanel({
    title: `Modifica ${value.name}`,
    intro: `La presenza da ${monthName(value.from)}: quello che cambi vale per tutta la presenza.`,
    fields: [
      section('Inquilino', name.wrap, room.wrap, from.wrap, to.wrap),
      section('Affitto', rent.wrap, forfait.wrap, deposit.wrap),
      personal,
    ],
    submit: 'Salva le modifiche',
    run: () => {
      const read = {
        name: name.read(),
        room: room.read(),
        from: from.read(),
        to: to.read(),
        rent: rent.read(),
        forfait: forfait.read(),
        deposit: deposit.read(),
        taxCode: taxCode.read(),
        birthPlace: birthPlace.read(),
        birthDate: birthDate.read(),
        residence: residence.read(),
        docNumber: docNumber.read(),
        docIssuer: docIssuer.read(),
        docIssued: docIssued.read(),
        docExpires: docExpires.read(),
      };
      if (Object.values(read).some((v) => v === null)) return;
      const docMore = [read.docIssuer, read.docIssued, read.docExpires].some(
        (v) => v !== undefined,
      );
      if (read.docNumber === undefined && docMore) {
        // Next to its field, like every other stop.
        docNumber.wrap.querySelector('input')?.setAttribute('aria-invalid', 'true');
        const say = docNumber.wrap.querySelector('.field-error');
        if (say !== null) {
          say.textContent = 'Scrivi il numero del documento, o svuota gli altri suoi campi.';
        }
        return;
      }
      const r = read;
      if (r.name == null || r.room == null || r.from == null || r.rent == null) return;
      if (r.forfait == null || r.to === null || r.deposit === null) return;
      const optional = <K extends string, V>(k: K, v: V | null | undefined) =>
        (v == null ? {} : { [k]: v }) as Partial<Record<K, V>>;
      return actions.save({
        name: r.name,
        room: r.room,
        from: r.from,
        ...optional('to', r.to),
        rent: r.rent,
        forfait: r.forfait,
        ...optional('deposit', r.deposit),
        card: {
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
        },
      });
    },
    actions,
    onClose,
  });
}
