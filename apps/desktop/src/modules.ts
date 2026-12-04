/**
 * «Moduli» of an apartment (plan 61, not drawn): one row for each form of section 26; «Prepara»
 * opens a panel in two steps, first the tenant and the owners' template, then what is missing.
 */
import { ADVANCE_NOTE } from '@bollette/core';
import type { ModuleKind } from '@bollette/core';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { fieldLabel } from './modules-data';
import type {
  ModuleChoice,
  ModuleNeeds,
  ModulesView,
  ModuleStay,
  TemplatePick,
} from './modules-data';
import { fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import type { ActionOutcome } from './settlement-data';
import { day, el, monthName } from './view-util';

export interface ModulesActions {
  pick: (kind: ModuleKind) => Promise<TemplatePick>;
  needs: (choice: ModuleChoice) => Promise<ModuleNeeds>;
  create: (choice: ModuleChoice, values: Record<string, string>) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

export type ModulesState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' }
  | { kind: 'ready'; view: ModulesView; actions: ModulesActions };

type Form = ModulesView['forms'][number];
type Ready = Extract<ModulesState, { kind: 'ready' }>;

const ADVANCE = 'acconto_spese_mensile';
/** When each form is used (section 26). */
const WHEN: Record<ModuleKind, string> = {
  promessa: 'Un nuovo inquilino ferma la camera, prima della firma',
  subentro: 'Un nuovo inquilino prende il posto di chi esce',
  'conferma-cauzione': 'Rinnovo: la caparra di prima fa da garanzia',
  'impegno-canone': 'Rinnovo: canone massimo della camera per l’anno dopo',
  'aumento-prezzi': 'Rinnovo con canoni nuovi',
  'conferma-disdetta': 'Un inquilino esce prima della scadenza',
  restituzione: 'Uscita di un inquilino',
  contratto: 'Nuovo contratto o proroga',
};

const stayLabel = (s: ModuleStay): string =>
  `${s.tenant}${s.room === undefined ? '' : `, ${s.room}`} (da ${monthName(s.from)}${s.to === undefined ? '' : ` a ${monthName(s.to)}`})`;

/** A text of the form; the core never checks it, only that it is there. */
function textField(
  id: string,
  label: string,
  required: boolean,
  help?: string,
  /** What an empty text is missing, besides `required`. */
  empty?: () => string | false,
): Field<string> {
  const read = (): string | null => {
    const text = input.value.trim();
    const error = text !== '' ? '' : required ? 'Scrivi questo dato.' : empty?.() || '';
    return say(error) ? text : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf(id, label, input, {
    required,
    ...(help === undefined ? {} : { help }),
  });
  return { wrap, read };
}

/** The template: a button that opens the dialog, and the name of the file picked. */
function templateField(pick: () => Promise<TemplatePick>, toast: (text: string) => void) {
  let path: string | undefined;
  const choose = el('button', 'btn btn-secondary', 'Scegli il modello…');
  choose.type = 'button';
  const name = el('p', 'list-title-plain module-file', 'Nessun modello scelto');
  name.setAttribute('aria-live', 'polite');
  const error = el('p', 'field-error');
  error.setAttribute('role', 'alert');
  error.id = 'modulo-modello-errore';
  choose.setAttribute('aria-describedby', error.id);
  const say = (text: string): void => {
    error.textContent = text;
    if (text === '') choose.removeAttribute('aria-invalid');
    else choose.setAttribute('aria-invalid', 'true');
  };
  choose.addEventListener('click', () => {
    choose.disabled = true;
    pick()
      .then(
        (picked) => {
          if (picked.status === 'outside') {
            say('Il modello deve stare nella cartella del gruppo: copialo lì e sceglilo di nuovo.');
          } else if (picked.status === 'picked') {
            path = picked.path;
            name.textContent = picked.path;
            say('');
          }
        },
        () => toast('Non è stato possibile scegliere il modello. Riprova.'),
      )
      .finally(() => {
        choose.disabled = false;
        choose.focus();
      });
  });
  const wrap = el('div', 'field');
  wrap.append(
    el('span', 'field-label', 'Modello Word *'),
    choose,
    name,
    el('p', 'field-help', 'Il vostro file .docx, con i segnaposto come {{inquilino}}.'),
    error,
  );
  return {
    wrap,
    read: (): string | null => {
      if (path === undefined) say('Scegli il modello.');
      return path ?? null;
    },
  };
}

function valuesPanel(
  state: Ready,
  form: Form,
  choice: ModuleChoice,
  needs: Extract<ModuleNeeds, { ok: true }>['needs'],
  onClose: () => void,
): HTMLElement {
  const fields = needs.asked.map((name) => ({
    name,
    ...textField(`modulo-${name}`, fieldLabel(name), true),
  }));
  // R312: the contract's advance may be changed by hand, with a note the template prints.
  const changes = needs.note && needs.filled.includes(ADVANCE);
  const advance = textField(
    'modulo-acconto',
    'Acconto spese diverso dal contratto',
    false,
    'Facoltativo. Vuoto: vale quello del contratto.',
  );
  // An advance the contract does not have is typed above: then the note is always due.
  const typed = needs.asked.includes(ADVANCE);
  const note = textField(
    'modulo-nota',
    'Nota sull’acconto',
    typed,
    typed
      ? 'Serve perché l’acconto non viene dal contratto.'
      : 'Serve se cambi l’acconto. Vuota: nel modulo non compare.',
    () => changes && advance.read() !== '' && 'Cambi l’acconto: scrivi la nota.',
  );
  const extra = needs.note ? [...(changes ? [advance.wrap] : []), note.wrap] : [];
  const filled = needs.filled.filter((f) => f !== ADVANCE_NOTE).map(fieldLabel);
  return formPanel({
    title: form.title,
    intro:
      filled.length === 0
        ? 'Nessun dato viene dalle schede.'
        : `Dalle schede: ${filled.join(', ')}. ${
            fields.length === 0
              ? 'Non manca niente.'
              : 'Il resto si scrive qui e vale solo per questo documento; scrivi «—» se non c’è.'
          }`,
    fields: [...fields.map((f) => f.wrap), ...extra],
    submit: 'Crea il modulo',
    allOptional: fields.length === 0 && !typed,
    run: () => {
      const read = fields.map((f) => [f.name, f.read()] as const);
      const nota = needs.note ? note.read() : '';
      if (nota === null || read.some(([, value]) => value === null)) return;
      const values: Record<string, string> = Object.fromEntries(
        read.map(([name, value]) => [name, value ?? '']),
      );
      if (needs.note) {
        values[ADVANCE_NOTE] = nota;
        const other = changes ? (advance.read() ?? '') : '';
        if (other !== '') values[ADVANCE] = other;
      }
      return state.actions.create(choice, values);
    },
    actions: state.actions,
    onClose,
  });
}

function choicePanel(
  state: Ready,
  form: Form,
  next: (panel: HTMLElement) => void,
  onClose: () => void,
): HTMLElement {
  const { view, actions } = state;
  const stay = selectField(
    'modulo-inquilino',
    'Inquilino',
    [['', 'Scegli'], ...view.stays.map((s) => [s.tenancyId, stayLabel(s)] as const)],
    '',
    { required: true },
  );
  const template = templateField(() => actions.pick(form.kind), actions.toast);
  let step: HTMLElement | undefined;
  const panel = formPanel({
    title: form.title,
    intro: `${WHEN[form.kind]}. Robin mette i dati delle schede nel vostro modello; il testo non cambia.`,
    fields: [stay.wrap, template.wrap],
    submit: 'Continua',
    run: () => {
      const tenancyId = stay.node.value;
      const chosen = stay.say(tenancyId === '' ? 'Scegli l’inquilino.' : '');
      const templatePath = template.read();
      if (!chosen || templatePath === null) return;
      const choice = { kind: form.kind, tenancyId, templatePath };
      return actions.needs(choice).then((result): ActionOutcome => {
        if (!result.ok) return result;
        step = valuesPanel(state, form, choice, result.needs, onClose);
        const n = result.needs.asked.length;
        return {
          ok: true,
          text:
            n === 0
              ? 'Modello letto: non manca niente.'
              : n === 1
                ? 'Modello letto: un dato da scrivere.'
                : `Modello letto: ${String(n)} dati da scrivere.`,
        };
      });
    },
    actions: {
      toast: actions.toast,
      reload: () => {
        // Closed, or another form opened, while the template was read: the panel is gone.
        if (step !== undefined && panel.isConnected) next(step);
      },
    },
    onClose,
  });
  return panel;
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderModules(outlet: HTMLElement, state: ModulesState): void {
  outlet.classList.add('modules');
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(status, placeholder('placeholder-table'));
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
    return;
  }
  if (state.kind === 'missing') {
    outlet.replaceChildren(el('p', 'muted', 'Questo appartamento non è nel gruppo.'));
    return;
  }
  const { view } = state;
  const slot = el('div', 'payables-slot');
  const show = (panel: HTMLElement): void => {
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const list = el('ul', 'list card');
  for (const form of view.forms) {
    const row = el('li', 'list-row');
    const text = el('span', 'list-text');
    text.append(
      el('span', 'list-title-plain', form.title),
      el('span', 'list-detail', WHEN[form.kind]),
    );
    if (form.last !== undefined) {
      text.append(el('span', 'list-detail', `Ultimo: ${day(form.last.on)}, ${form.last.tenant}`));
    }
    row.append(text);
    if (view.stays.length > 0) {
      const open = el('button', 'btn btn-secondary', 'Prepara');
      open.type = 'button';
      open.setAttribute('aria-label', `Prepara: ${form.title}`);
      open.addEventListener('click', () =>
        show(
          choicePanel(state, form, show, () => {
            slot.replaceChildren();
            open.focus();
          }),
        ),
      );
      row.append(open);
    }
    list.append(row);
  }
  const notes = [
    view.stays.length === 0
      ? 'Per preparare un modulo serve almeno un inquilino in questo appartamento.'
      : 'Il file va nella cartella Contratti dell’appartamento, in quella dell’inquilino. Solo Word: il PDF si fa da lì.',
  ].map((note) => el('p', 'page-note', note));
  outlet.replaceChildren(slot, list, ...notes);
}
