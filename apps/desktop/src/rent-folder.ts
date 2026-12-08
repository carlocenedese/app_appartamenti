/**
 * «Cartella degli affitti» (plan 74): where the owners keep the rents of an apartment, chosen once
 * and changed later. Robin makes `<anno>/Inquilini/<Nome>` and `<anno>/Contratto` inside it.
 * The same field chooses the «Cartella delle bollette» (plan 78).
 */
import type { ActionOutcome } from './settlement-data';
import { button, el } from './view-util';

export interface RentFolderActions {
  /** Absent: not chosen yet. */
  current?: string;
  /** The folder chosen is no longer on the disk: the field offers another. */
  missing?: true;
  /** The folders of the group that may hold the rents. */
  choices: () => Promise<string[]>;
  choose: (path: string) => Promise<ActionOutcome>;
  /** Opens the folder chosen with the system app (plan 79, inside the app only). */
  open?: () => void;
  /** The system dialog (inside the app only): a path of the group, `''` for one outside it. */
  pick?: () => Promise<string | undefined>;
  toast: (text: string) => void;
  reload: () => void;
}

export interface FolderTexts {
  label: string;
  help: string;
  /** The only option when no folder of the group fits. */
  none: string;
}

const RENT_TEXTS: FolderTexts = {
  label: 'Cartella degli affitti',
  help: 'Robin mette lì, per ogni annualità, Inquilini/<nome> e il contratto in Contratto. Le cartelle che hai già si usano così come sono.',
  none: 'Nessuna cartella con «Affitti» o «Contratti» nel nome',
};

const BILLS_TEXTS: FolderTexts = {
  label: 'Cartella delle bollette',
  help: 'Robin mette lì le bollette nella cartella dell’annualità (e in quella del tipo, se c’è già), l’Excel del conguaglio e la cartella Da_smistare. Le cartelle che hai già si usano così come sono.',
  none: 'Nessuna cartella con «Bollette» nel nome',
};

let fields = 0;

const option = (text: string, value: string, selected = false): HTMLOptionElement => {
  const o = document.createElement('option');
  o.textContent = text;
  o.value = value;
  o.selected = selected;
  return o;
};

export const rentFolderField = (actions: RentFolderActions): HTMLElement =>
  folderField(actions, RENT_TEXTS);

export const billsFolderField = (actions: RentFolderActions): HTMLElement =>
  folderField(actions, BILLS_TEXTS);

export function folderField(actions: RentFolderActions, texts: FolderTexts): HTMLElement {
  const box = el('div', 'rent-folder');
  const save = (path: string, controls: HTMLButtonElement[]): void => {
    for (const c of controls) c.disabled = true;
    const again = (): void => {
      for (const c of controls) c.disabled = false;
    };
    actions.choose(path).then(
      (out) => {
        actions.toast(out.text);
        if (out.ok) actions.reload();
        else again();
      },
      () => {
        actions.toast('Non è stato possibile salvare. Riprova tra poco.');
        again();
      },
    );
  };
  const chooser = (): void => {
    const id = `rent-folder-${String((fields += 1))}`;
    const label = el('label', '', texts.label);
    label.htmlFor = id;
    const select = document.createElement('select');
    select.id = id;
    select.append(option('Cerco le cartelle…', ''));
    const use = button('Usa questa cartella', () => {
      if (select.value !== '') save(select.value, controls);
    });
    use.className = 'btn btn-secondary';
    use.disabled = true;
    const controls = [use];
    const row = el('div', 'rent-folder-row');
    row.append(select, use);
    const { pick } = actions;
    if (pick !== undefined) {
      const other = button('Scegli un’altra cartella…', () => {
        pick().then(
          (path) => {
            if (path !== undefined) save(path, controls);
          },
          () => actions.toast('Non è stato possibile aprire la scelta della cartella.'),
        );
      });
      other.className = 'btn btn-secondary';
      controls.push(other);
      row.append(other);
    }
    box.replaceChildren(el('p', 'muted', texts.help), label, row);
    actions.choices().then(
      (paths) => {
        select.replaceChildren(
          ...(paths.length === 0
            ? [option(texts.none, '')]
            : paths.map((p) => option(p, p, p === actions.current))),
        );
        select.disabled = paths.length === 0;
        use.disabled = paths.length === 0;
      },
      () => {
        select.replaceChildren(option('Non è stato possibile leggere le cartelle', ''));
      },
    );
  };
  const showCurrent = (current: string): void => {
    const line = el('p', 'muted', `${texts.label}: `);
    line.append(el('code', '', current), '. ');
    const change = button('Cambia', () => {
      chooser();
      // «Annulla» puts the line back; the keyboard stays in the field.
      const cancel = button('Annulla', () => {
        showCurrent(current);
        box.querySelector<HTMLButtonElement>('button')?.focus();
      });
      cancel.className = 'btn btn-secondary';
      box.querySelector('.rent-folder-row')?.append(cancel);
      box.querySelector('select')?.focus();
    });
    change.className = 'btn-link';
    const { open } = actions;
    if (open !== undefined) {
      const apri = button('Apri', open);
      apri.className = 'btn-link';
      line.append(apri, ' ');
    }
    line.append(change);
    box.replaceChildren(line);
  };
  if (actions.current === undefined) chooser();
  else if (actions.missing === true) {
    chooser();
    const gone = el('p', 'muted', 'La cartella scelta, ');
    gone.append(el('code', '', actions.current), ', non c’è più: scegline un’altra.');
    box.prepend(gone);
  } else showCurrent(actions.current);
  return box;
}
