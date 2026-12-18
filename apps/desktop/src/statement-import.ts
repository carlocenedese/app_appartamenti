/**
 * The panel «Importa estratto conto» of «Da rivedere · Movimenti» (plan 71, R484): the file
 * first; the apartment and its IBAN only when Robin does not know the account of the file.
 */
import { fieldOf, formPanel, selectField, textInput } from './payables';
import type { ImportOutcome } from './statement-import-data';
import { el } from './view-util';

export interface StatementImportActions {
  /**
   * The system dialog: the name of the file picked (plan 94: read at once, its path kept nowhere),
   * or `null`.
   */
  pick: () => Promise<string | null>;
  run: (name: string, newAccount?: { apartmentId: string; iban: string }) => Promise<ImportOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

const fileName = (path: string): string => path.split(/[\\/]/).at(-1) ?? path;

export function statementImportPanel(
  apartments: readonly { id: string; name: string }[],
  actions: StatementImportActions,
  onClose: () => void,
): HTMLElement {
  let path: string | undefined;
  // The file: a button for the system dialog and the name of the file picked.
  const choose = el('button', 'btn btn-secondary', 'Scegli il file…');
  choose.type = 'button';
  choose.id = 'estratto-file';
  const picked = el('span', 'muted', 'Nessun file scelto');
  const fileError = el('p', 'field-error');
  fileError.id = 'estratto-file-errore';
  fileError.setAttribute('role', 'alert');
  choose.setAttribute('aria-describedby', `${fileError.id} estratto-file-aiuto`);
  const fileHelp = el(
    'p',
    'field-help',
    'La «Lista operazioni» scaricata dalla banca, in XLSX. Periodo e conto si leggono dal file.',
  );
  fileHelp.id = 'estratto-file-aiuto';
  const fileLabel = el('span', 'field-label', 'File *');
  const fileRow = el('div', 'field');
  const line = el('div', 'review-actions');
  line.append(choose, picked);
  fileRow.append(fileLabel, line, fileHelp, fileError);
  const fileOk = (): boolean => {
    fileError.textContent = path === undefined ? 'Scegli il file dell’estratto.' : '';
    if (path === undefined) choose.setAttribute('aria-invalid', 'true');
    else choose.removeAttribute('aria-invalid');
    return path !== undefined;
  };
  choose.addEventListener('click', () => {
    void actions.pick().then((chosen) => {
      if (chosen === null) return;
      path = chosen;
      picked.textContent = fileName(chosen);
      fileOk();
    });
  });

  // The account: asked only when Robin does not know it.
  const where = selectField(
    'estratto-appartamento',
    'Appartamento',
    [['', 'Scegli'], ...apartments.map((a) => [a.id, a.name] as const)],
    '',
    { required: true },
  );
  const read = (): string | null => {
    const text = iban.value.replace(/\s+/g, '');
    return say(text === '' ? 'Scrivi l’IBAN del conto.' : '') ? text : null;
  };
  const iban = textInput('', read);
  const { wrap: ibanWrap, say } = fieldOf('estratto-iban', 'IBAN del conto', iban, {
    required: true,
    help: 'Lo chiede una volta sola: dalla prossima volta Robin riconosce il conto da solo.',
  });
  const account = el('div', 'new-section');
  const why = el('p', 'field-help');
  why.setAttribute('role', 'status');
  account.append(why, where.wrap, ibanWrap);
  account.hidden = true;

  return formPanel({
    title: 'Importa estratto conto',
    about: ['I movimenti del file compaiono qui sotto, da confermare. Si annulla da Cronologia.'],
    fields: [fileRow, account],
    submit: 'Importa',
    run: () => {
      if (!fileOk() || path === undefined) return undefined;
      let newAccount: { apartmentId: string; iban: string } | undefined;
      if (!account.hidden) {
        const apartmentId = where.node.value;
        const ok = where.say(apartmentId === '' ? 'Scegli l’appartamento.' : '');
        const text = read();
        if (!ok || text === null) return undefined;
        newAccount = { apartmentId, iban: text };
      }
      return actions.run(path, newAccount).then((outcome) => {
        if (outcome.needsAccount === true && account.hidden) {
          account.hidden = false;
          why.textContent = outcome.text;
          where.node.focus();
        }
        return outcome;
      });
    },
    actions,
    onClose,
  });
}
