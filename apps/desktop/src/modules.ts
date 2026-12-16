/**
 * «Moduli» of an apartment (plan 61, not drawn): one row for each form of section 26; «Prepara»
 * opens a panel in two steps, first the tenant and the owners' template, then what is missing.
 */
import { ADVANCE_NOTE } from '@bollette/core';
import type { ModuleKind } from '@bollette/core';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { fieldLabel } from './modules-data';
import type { ModuleChoice, ModuleNeeds, ModulesView, ModuleStay } from './modules-data';
import { fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import type { ActionOutcome } from './settlement-data';
import { tabInfo } from './info-tip';
import { day, el, monthName } from './view-util';

export interface ModulesActions {
  templates: () => Promise<string[]>;
  needs: (choice: ModuleChoice) => Promise<ModuleNeeds>;
  create: (choice: ModuleChoice, values: Record<string, string>) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  /** Reads the tab again; the keyboard goes back to the form of `kind`. */
  reload: (kind: ModuleKind) => void;
  /** «Importa modelli» (R521 (b)): copies Word files into `Modelli`; inside the app only. */
  importTemplates?: () => void;
}

export type ModulesState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' }
  | {
      kind: 'ready';
      view: ModulesView;
      actions: ModulesActions;
      focus?: ModuleKind;
      /** Opens «Prepara» of `kind` for this stay at once (from the page of a tenant, R494). */
      open?: { kind: ModuleKind; tenancyId: string };
    };

type Form = ModulesView['forms'][number];
type Ready = Extract<ModulesState, { kind: 'ready' }>;

const ADVANCE = 'acconto_spese_mensile';
/** When each form is used (section 26). */
const WHEN: Record<ModuleKind, string> = {
  promessa: 'Un nuovo inquilino ferma la camera, prima della firma',
  subentro: 'Un nuovo inquilino prende il posto di chi esce',
  'conferma-cauzione': 'Un nuovo inquilino versa la caparra, o in un rinnovo la conferma',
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
  // The step before could still be changed while the template was read.
  const stay = state.view.stays.find((s) => s.tenancyId === choice.tenancyId);
  const filled = needs.filled.filter((f) => f !== ADVANCE_NOTE).map(fieldLabel);
  return formPanel({
    title: form.title,
    intro: [
      ...(stay === undefined
        ? []
        : [`Per ${stayLabel(stay)}, dal modello ${choice.templatePath}.`]),
      filled.length === 0
        ? 'Nessun dato viene dalle schede.'
        : `Dalle schede: ${filled.join(', ')}.`,
      fields.length === 0
        ? 'Non manca niente.'
        : 'Il resto si scrive qui e vale solo per questo documento; scrivi «—» se non c’è.',
    ].join(' '),
    fields: [...fields.map((f) => f.wrap), ...extra],
    submit: 'Crea il modulo',
    allOptional: fields.length === 0 && !typed,
    run: () => {
      const read = fields.map((f) => [f.name, f.read()] as const);
      const noteText = needs.note ? note.read() : '';
      if (noteText === null || read.some(([, value]) => value === null)) return;
      const values: Record<string, string> = Object.fromEntries(
        read.map(([name, value]) => [name, value ?? '']),
      );
      if (needs.note) {
        values[ADVANCE_NOTE] = noteText;
        const other = changes ? (advance.read() ?? '') : '';
        if (other !== '') values[ADVANCE] = other;
      }
      return state.actions.create(choice, values);
    },
    actions: { toast: state.actions.toast, reload: () => state.actions.reload(form.kind) },
    onClose,
  });
}

function choicePanel(
  state: Ready,
  form: Form,
  templates: readonly string[],
  next: (panel: HTMLElement) => void,
  onClose: () => void,
): HTMLElement {
  const { view, actions } = state;
  const stay = selectField(
    'modulo-inquilino',
    'Inquilino',
    [['', 'Scegli'], ...view.stays.map((s) => [s.tenancyId, stayLabel(s)] as const)],
    state.open?.kind === form.kind ? state.open.tenancyId : '',
    { required: true },
  );
  // The template of this apartment, chosen once (R494): another one here replaces it.
  const remembered = view.templates[form.kind];
  // Robin looks in `Modelli` only (R521, answer (b) of user1); the button only inside the app.
  const viaImport =
    actions.importTemplates === undefined
      ? ''
      : ' o copialo con «Importa modelli» in fondo alla pagina';
  const template = selectField(
    'modulo-modello',
    'Modello Word',
    [['', 'Scegli'], ...templates.map((path) => [path, path] as const)],
    remembered !== undefined && templates.includes(remembered) ? remembered : '',
    {
      required: true,
      help:
        templates.length === 0
          ? `La cartella Modelli non ha ancora nessun modello Word (.docx): mettine uno lì${viaImport === '' ? ' e riapri' : viaImport}.`
          : remembered === undefined
            ? 'Un vostro file .docx della cartella Modelli, con i segnaposto come {{inquilino}}. Robin lo ricorda per questo appartamento.'
            : templates.includes(remembered)
              ? 'Il modello usato l’ultima volta per questo appartamento: scegline un altro per cambiarlo.'
              : `Il modello usato l’ultima volta (${remembered}) non è nella cartella Modelli: scegline un altro, oppure mettine uno nella cartella Modelli${viaImport}.`,
    },
  );
  let step: HTMLElement | undefined;
  const panel = formPanel({
    title: form.title,
    intro: `${WHEN[form.kind]}. Robin mette i dati delle schede nel vostro modello; il testo non cambia.`,
    fields: [stay.wrap, template.wrap],
    submit: 'Continua',
    run: () => {
      const tenancyId = stay.node.value;
      const chosen = stay.say(tenancyId === '' ? 'Scegli l’inquilino.' : '');
      const templatePath = template.node.value;
      const picked = template.say(templatePath === '' ? 'Scegli il modello.' : '');
      if (!chosen || !picked) return;
      const choice = { kind: form.kind, tenancyId, templatePath };
      return actions.needs(choice).then((result): ActionOutcome => {
        if (!result.ok) return result;
        step = valuesPanel(state, form, choice, result.needs, onClose);
        const n = result.needs.asked.length + (result.needs.asked.includes(ADVANCE) ? 1 : 0);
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
  const { view, actions } = state;
  let back: HTMLElement | undefined;
  let autoOpen: HTMLButtonElement | undefined;
  // The last «Prepara» wins: the folder of the one before may be read after it.
  let turn = 0;
  const slot = el('div', 'payables-slot');
  const show = (panel: HTMLElement): void => {
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const list = el('ul', 'list');
  for (const form of view.forms) {
    const row = el('li', 'list-row');
    const text = el('span', 'list-text');
    text.append(
      el('span', 'list-title-plain', form.title),
      el('span', 'list-detail', WHEN[form.kind]),
    );
    if (form.last !== undefined) {
      text.append(
        el(
          'span',
          'list-detail',
          `Ultimo: ${[day(form.last.on), form.last.tenant].filter((t) => t !== undefined).join(', ')}`,
        ),
      );
    }
    row.append(text);
    if (view.stays.length > 0) {
      const open = el('button', 'btn btn-secondary', 'Prepara');
      open.type = 'button';
      open.setAttribute('aria-label', `Prepara: ${form.title}`);
      open.addEventListener('click', () => {
        open.disabled = true;
        const mine = (turn += 1);
        actions
          .templates()
          .then(
            (templates) => {
              if (mine !== turn || !open.isConnected) return;
              show(
                choicePanel(state, form, templates, show, () => {
                  slot.replaceChildren();
                  open.focus();
                }),
              );
            },
            () => {
              if (mine !== turn) return;
              actions.toast('Non è stato possibile leggere la cartella. Riprova tra poco.');
              open.disabled = false;
              open.focus();
            },
          )
          .finally(() => {
            open.disabled = false;
          });
      });
      if (state.focus === form.kind) back = open;
      if (state.open?.kind === form.kind) autoOpen = open;
      row.append(open);
    }
    list.append(row);
  }
  // Without a tenant the note says what is missing; otherwise how it works goes in the «i» of the
  // tab (R542), in a row of its own: the tab has no other.
  const notes: HTMLElement[] = [];
  const top: HTMLElement[] = [];
  if (view.stays.length === 0) {
    notes.push(
      el(
        'p',
        'page-note',
        'Per preparare un modulo serve almeno un inquilino in questo appartamento.',
      ),
    );
  } else {
    const bar = el('div', 'condo-bar');
    bar.append(
      tabInfo('Moduli', 'modules-info', [
        'Il file va nella cartella dell’inquilino, Contratti/<annualità>/Inquilini/<nome>; il contratto in Contratti/<annualità>/Contratto. Solo Word: il PDF si fa da lì.',
      ]),
    );
    top.push(bar);
  }
  const add = actions.importTemplates;
  if (add !== undefined) {
    const copy = el('button', 'btn btn-secondary', 'Importa modelli');
    copy.type = 'button';
    copy.addEventListener('click', add);
    const line = el('p', 'page-note', 'I modelli Word si cercano solo nella cartella Modelli. ');
    line.append(copy);
    notes.push(line);
  }
  outlet.replaceChildren(...top, slot, list, ...notes);
  back?.focus();
  autoOpen?.click();
}
