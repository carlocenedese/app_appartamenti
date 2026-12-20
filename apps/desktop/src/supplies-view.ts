import type { Note, Supply } from '@bollette/core';
import { TEXT } from './supplies-view.text';
import { button, el, formatPercent, italian, saveErrorMessage } from './view-util';

export interface SuppliesInput {
  supplies: Supply[];
  apartments: { id: string; name: string }[];
  notes: Note[];
  onUpdate: (supply: Supply) => Promise<void>;
  onRemove: (supply: Supply) => Promise<void>;
  onAddNote: (supply: Supply, text: string) => Promise<void>;
}

/** The «Utenze» tab: each supply with its apartments, its notes and the three actions. */
export function renderSupplies(root: HTMLElement, input: SuppliesInput): void {
  const nameOf = (id: string) => input.apartments.find((a) => a.id === id)?.name ?? id;
  root.replaceChildren(el('h2', '', TEXT.title));
  if (input.supplies.length === 0) {
    root.append(el('p', '', TEXT.none));
    return;
  }
  for (const supply of input.supplies) {
    const card = el('article', 'supply');
    const error = el('p', 'error');
    error.id = `utenza-${supply.id}-errore`;
    error.setAttribute('role', 'alert');
    const run = async (action: () => Promise<void>): Promise<void> => {
      error.textContent = '';
      try {
        await action();
      } catch (e) {
        // The words of a failed save are not translated yet (view-util.ts).
        italian(error).textContent = saveErrorMessage(e);
      }
    };

    const apartments = el('ul', 'apartments');
    for (const a of supply.apartments) {
      apartments.append(el('li', '', `${nameOf(a.apartmentId)}: ${formatPercent(a.weight)}`));
    }
    const notes = el('ul', 'notes');
    // ISO timestamps sort as text; newest first.
    const mine = input.notes
      .filter((n) => n.targetType === 'supply' && n.targetId === supply.id)
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    for (const n of mine) notes.append(el('li', '', n.text));

    const noteBox = el('div', 'note-box');
    const addNote = button(TEXT.addNote, () => {
      const field = el('textarea');
      field.setAttribute('aria-label', TEXT.note);
      field.maxLength = 2000;
      field.setAttribute('aria-describedby', error.id);
      const save = (): void => {
        const text = field.value.trim();
        if (text === '') {
          error.removeAttribute('lang');
          error.textContent = TEXT.writeNote;
          field.setAttribute('aria-invalid', 'true');
          field.focus();
          return;
        }
        field.removeAttribute('aria-invalid');
        void run(() => input.onAddNote(supply, text));
      };
      noteBox.replaceChildren(field, button(TEXT.saveNote, save, true));
      field.focus();
    });

    // «Rimuovi» asks first: removing a supply is not undone from here.
    const confirmBox = el('div', 'confirm-box');
    confirmBox.setAttribute('role', 'group');
    confirmBox.setAttribute('aria-labelledby', `utenza-${supply.id}-domanda`);
    const cancel = (): void => {
      confirmBox.replaceChildren();
      remove.focus();
    };
    confirmBox.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') cancel();
    });
    const remove = button(TEXT.remove, () => {
      const question = el('p', '', TEXT.removeQuestion(supply.label));
      question.id = `utenza-${supply.id}-domanda`;
      const no = button(TEXT.cancel, cancel);
      // One removal at a time: a second click while it runs would write twice.
      const yes = button(
        TEXT.yesRemove,
        () => {
          yes.disabled = no.disabled = true;
          void run(() => input.onRemove(supply)).finally(() => {
            yes.disabled = no.disabled = false;
          });
        },
        true,
      );
      confirmBox.replaceChildren(question, yes, no);
      yes.focus();
    });

    const actions = el('div', 'actions');
    actions.append(
      button(TEXT.edit, () => void run(() => input.onUpdate(supply))),
      remove,
      addNote,
    );
    card.append(el('h3', '', supply.label), apartments, notes, noteBox, actions, confirmBox, error);
    root.append(card);
  }
}
