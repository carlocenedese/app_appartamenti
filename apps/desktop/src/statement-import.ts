/**
 * The panel «Importa estratto conto» of «Da rivedere · Movimenti» (plan 71, R484): the file
 * first; the apartment and its IBAN only when Robin does not know the account of the file.
 */
import { fieldOf, formPanel, selectField, textInput } from './payables';
import type { ImportOutcome } from './statement-import-data';
import { el } from './view-util';
import { infoTip } from './info-tip';
import { TEXT as INFO } from './info-tip.text';
import { TEXT } from './statement-import.text';
import { TEXT as FIELDS } from './payables.text';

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
  const choose = el('button', 'btn btn-secondary', TEXT.chooseFile);
  choose.type = 'button';
  choose.id = 'estratto-file';
  const picked = el('span', 'muted', TEXT.noFile);
  const fileError = el('p', 'field-error');
  fileError.id = 'estratto-file-errore';
  fileError.setAttribute('role', 'alert');
  choose.setAttribute('aria-describedby', `${fileError.id} estratto-file-aiuto`);
  // What the file is, in the «i» of its label (R543); the name without its «*».
  const fileLabel = el('div', 'title-info');
  fileLabel.append(
    el('span', 'field-label', FIELDS.required(TEXT.file)),
    infoTip(INFO.about(TEXT.file), 'estratto-file-aiuto', [TEXT.fileHelp]),
  );
  const fileRow = el('div', 'field');
  const line = el('div', 'review-actions');
  line.append(choose, picked);
  fileRow.append(fileLabel, line, fileError);
  const fileOk = (): boolean => {
    fileError.textContent = path === undefined ? TEXT.fileMissing : '';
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
    TEXT.apartment,
    [['', TEXT.choose], ...apartments.map((a) => [a.id, a.name] as const)],
    '',
    { required: true },
  );
  const read = (): string | null => {
    const text = iban.value.replace(/\s+/g, '');
    return say(text === '' ? TEXT.ibanMissing : '') ? text : null;
  };
  const iban = textInput('', read);
  const { wrap: ibanWrap, say } = fieldOf('estratto-iban', TEXT.iban, iban, {
    required: true,
    info: TEXT.ibanHelp,
  });
  const account = el('div', 'new-section');
  const why = el('p', 'field-help');
  why.setAttribute('role', 'status');
  account.append(why, where.wrap, ibanWrap);
  account.hidden = true;

  return formPanel({
    title: TEXT.title,
    about: [TEXT.about],
    fields: [fileRow, account],
    submit: TEXT.submit,
    run: () => {
      if (!fileOk() || path === undefined) return undefined;
      let newAccount: { apartmentId: string; iban: string } | undefined;
      if (!account.hidden) {
        const apartmentId = where.node.value;
        const ok = where.say(apartmentId === '' ? TEXT.chooseApartment : '');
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
