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
import { TEXT } from './modules.text';
import type { TemplateHelp } from './modules.text';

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
const stayLabel = (s: ModuleStay): string =>
  TEXT.stay(s.tenant, s.room, monthName(s.from), s.to === undefined ? undefined : monthName(s.to));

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
    const error = text !== '' ? '' : required ? TEXT.writeValue : empty?.() || '';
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
  onBack: () => void,
): HTMLElement {
  const fields = needs.asked.map((name) => ({
    name,
    ...textField(`modulo-${name}`, fieldLabel(name), true),
  }));
  // R312: the contract's advance may be changed by hand, with a note the template prints.
  const changes = needs.note && needs.filled.includes(ADVANCE);
  const advance = textField('modulo-acconto', TEXT.advance, false, TEXT.advanceHelp);
  // An advance the contract does not have is typed above: then the note is always due.
  const typed = needs.asked.includes(ADVANCE);
  const note = textField(
    'modulo-nota',
    TEXT.note,
    typed,
    TEXT.noteHelp(typed),
    () => changes && advance.read() !== '' && TEXT.noteNeeded,
  );
  const extra = needs.note ? [...(changes ? [advance.wrap] : []), note.wrap] : [];
  // The step before could still be changed while the template was read.
  const stay = state.view.stays.find((s) => s.tenancyId === choice.tenancyId);
  const filled = needs.filled.filter((f) => f !== ADVANCE_NOTE).map(fieldLabel);
  const panel = formPanel({
    title: form.title,
    intro: TEXT.valuesIntro(
      stay === undefined ? undefined : stayLabel(stay),
      choice.templatePath,
      filled,
      fields.length > 0,
    ),
    fields: [...fields.map((f) => f.wrap), ...extra],
    submit: TEXT.create,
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
  // C-L4 (R604): back to step 1 with the tenant and the template kept; nothing is written.
  const back = el('button', 'btn btn-secondary', TEXT.back);
  back.type = 'button';
  back.addEventListener('click', onBack);
  panel.querySelector('button[type="submit"]')?.before(back);
  return panel;
}

function choicePanel(
  state: Ready,
  form: Form,
  templates: readonly string[],
  next: (panel: HTMLElement) => void,
  onClose: () => void,
  /** The choice of step 1, when step 2 goes back to it (C-L4). */
  kept?: ModuleChoice,
): HTMLElement {
  const { view, actions } = state;
  const stay = selectField(
    'modulo-inquilino',
    TEXT.tenant,
    [['', TEXT.choose], ...view.stays.map((s) => [s.tenancyId, stayLabel(s)] as const)],
    kept?.tenancyId ?? (state.open?.kind === form.kind ? state.open.tenancyId : ''),
    { required: true },
  );
  // The template of this apartment, chosen once (R494): another one here replaces it.
  const remembered = view.templates[form.kind];
  // Robin looks in `Modelli` only (R521, answer (b) of user1); the button only inside the app.
  const help: TemplateHelp =
    templates.length === 0
      ? 'none'
      : remembered === undefined
        ? 'first'
        : templates.includes(remembered)
          ? 'remembered'
          : 'gone';
  const template = selectField(
    'modulo-modello',
    TEXT.template,
    [['', TEXT.choose], ...templates.map((path) => [path, path] as const)],
    kept !== undefined && templates.includes(kept.templatePath)
      ? kept.templatePath
      : remembered !== undefined && templates.includes(remembered)
        ? remembered
        : '',
    {
      required: true,
      help: TEXT.templateHelp(help, actions.importTemplates !== undefined, remembered),
    },
  );
  let step: HTMLElement | undefined;
  const panel = formPanel({
    title: form.title,
    // When it is used stays in sight (R542); how it works is in the «i» (audit M6).
    intro: TEXT.when[form.kind],
    about: [TEXT.choiceAbout],
    fields: [stay.wrap, template.wrap],
    submit: TEXT.next,
    run: () => {
      const tenancyId = stay.node.value;
      const chosen = stay.say(tenancyId === '' ? TEXT.chooseTenant : '');
      const templatePath = template.node.value;
      const picked = template.say(templatePath === '' ? TEXT.chooseTemplate : '');
      if (!chosen || !picked) return;
      const choice = { kind: form.kind, tenancyId, templatePath };
      return actions.needs(choice).then((result): ActionOutcome => {
        if (!result.ok) return result;
        step = valuesPanel(state, form, choice, result.needs, onClose, () =>
          next(choicePanel(state, form, templates, next, onClose, choice)),
        );
        const n = result.needs.asked.length + (result.needs.asked.includes(ADVANCE) ? 1 : 0);
        return {
          ok: true,
          text: TEXT.read(n),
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
    const status = el('p', 'visually-hidden', TEXT.loading);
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
    outlet.replaceChildren(el('p', 'muted', TEXT.missing));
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
      el('span', 'list-detail', TEXT.when[form.kind]),
    );
    if (form.last !== undefined) {
      text.append(
        el(
          'span',
          'list-detail',
          TEXT.last([day(form.last.on), form.last.tenant].filter((t) => t !== undefined)),
        ),
      );
    }
    row.append(text);
    if (view.stays.length > 0) {
      const open = el('button', 'btn btn-secondary', TEXT.prepare);
      open.type = 'button';
      open.setAttribute('aria-label', TEXT.prepareOf(form.title));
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
              actions.toast(TEXT.unreadable);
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
  // How it works goes in the «i» of the tab (R542), in a row of its own with «Importa modelli»,
  // in every state (audit M6, L3); without a tenant the note says what is missing.
  const notes: HTMLElement[] = [];
  if (view.stays.length === 0) notes.push(el('p', 'page-note', TEXT.noTenant));
  const add = actions.importTemplates;
  const bar = el('div', 'condo-bar');
  bar.append(tabInfo(TEXT.tab, 'modules-info', [TEXT.tabAbout]));
  if (add !== undefined) {
    const copy = el('button', 'btn btn-secondary', TEXT.importTemplates);
    copy.type = 'button';
    copy.addEventListener('click', add);
    // In sight beside the button (R542: a tooltip cannot hold a button).
    bar.append(el('span', 'spacer'), el('span', 'muted', TEXT.onlyModelli), copy);
  }
  outlet.replaceChildren(bar, slot, list, ...notes);
  back?.focus();
  autoOpen?.click();
}
