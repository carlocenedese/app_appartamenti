/**
 * «Cerca» (Figma 19, plan 59): a dialog over the page, opened from the top bar or with Ctrl K
 * (⌘ K). The arrows choose, Enter opens, Escape closes (the dialog of the platform does it).
 */
import { SEARCH_GROUPS, searchEntries } from './search-data';
import type { SearchEntry, SearchIndex } from './search-data';
import { el } from './view-util';

/** Entries shown of each group: the others are counted, one more word narrows them. */
const SHOWN = 6;

/**
 * What a result of «Cerca» opens (R518, answer 29): a PDF in its own app when `open` can (inside
 * the app, with a folder); otherwise, and for every other result, its page with `page`.
 */
export function goToFound(
  href: string,
  pdf: string | undefined,
  open: (path: string) => (() => void) | undefined,
  page: (href: string) => void,
): void {
  const openPdf = pdf === undefined ? undefined : open(pdf);
  if (openPdf === undefined) page(href);
  else openPdf();
}

export function openSearch(
  host: HTMLElement,
  load: () => Promise<SearchIndex>,
  /** `pdf`: a PDF found (R518), to open with the system app where Robin can. */
  go: (href: string, pdf?: string) => void,
  /** Where the messages are shown: over the dialog while it is open. */
  toasts: HTMLElement,
): void {
  // Ctrl K again does nothing.
  if (host.querySelector('dialog[open]') !== null) return;
  const dialog = el('dialog', 'search');
  dialog.setAttribute('aria-label', 'Cerca');
  const input = el('input');
  input.type = 'text';
  input.placeholder = 'Cerca bollette, inquilini, importi';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', input.placeholder);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'search-results');
  const close = el('button', 'search-close', 'Esc');
  close.type = 'button';
  close.setAttribute('aria-label', 'Chiudi la ricerca (Esc)');
  close.addEventListener('click', () => dialog.close());
  const bar = el('div', 'search-bar');
  bar.append(input, close);
  const results = el('div', 'search-results');
  results.id = 'search-results';
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', 'Risultati');
  const status = el('p', 'search-status');
  status.setAttribute('role', 'status');
  const foot = el('p', 'search-foot', '↑ ↓ per scegliere · Invio per aprire · Esc per chiudere');
  foot.setAttribute('aria-hidden', 'true');
  dialog.append(bar, status, results, foot);

  let index: SearchIndex | undefined;
  let failed = false;
  let current = 0;
  let rows: { node: HTMLElement; entry: SearchEntry }[] = [];
  const choose = (index: number): void => {
    current = rows.length === 0 ? 0 : (index + rows.length) % rows.length;
    for (const [i, { node }] of rows.entries()) {
      node.setAttribute('aria-selected', String(i === current));
    }
    const chosen = rows[current]?.node;
    if (chosen === undefined) input.removeAttribute('aria-activedescendant');
    else input.setAttribute('aria-activedescendant', chosen.id);
  };
  const open = ({ href, pdf }: SearchEntry): void => {
    dialog.close();
    if (pdf === undefined) go(href);
    else go(href, pdf);
  };
  /** `keep`: the files came in; the row chosen and the scroll stay. */
  const draw = (keep = false): void => {
    const found = searchEntries(index?.entries ?? [], input.value);
    rows = [];
    const groups: HTMLElement[] = [];
    for (const group of SEARCH_GROUPS) {
      const mine = found.filter((e) => e.group === group);
      if (mine.length === 0) continue;
      const box = el('div', 'search-group');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', group);
      const title = el('span', 'search-group-title', group);
      title.setAttribute('aria-hidden', 'true');
      box.append(title);
      for (const entry of mine.slice(0, SHOWN)) {
        const index = rows.length;
        const node = el('div', 'search-row');
        node.id = `search-option-${String(index)}`;
        node.setAttribute('role', 'option');
        node.append(
          el('span', 'list-title-plain', entry.title),
          el('span', 'list-detail', entry.detail),
        );
        // The focus stays in the field.
        node.addEventListener('mousedown', (event) => event.preventDefault());
        node.addEventListener('click', () => open(entry));
        node.addEventListener('mousemove', () => {
          if (current !== index) choose(index);
        });
        rows.push({ node, entry });
        box.append(node);
      }
      if (mine.length > SHOWN) {
        const more = mine.length - SHOWN;
        box.append(
          el(
            'span',
            'list-detail search-more',
            `${more === 1 ? 'Un altro' : `Altri ${String(more)}`}: aggiungi una parola per restringere.`,
          ),
        );
        box.lastElementChild?.setAttribute('aria-hidden', 'true');
      }
      groups.push(box);
    }
    const scroll = results.scrollTop;
    results.replaceChildren(...groups);
    results.scrollTop = keep ? scroll : 0;
    input.setAttribute('aria-expanded', String(rows.length > 0));
    const tally =
      found.length === 1
        ? '1 risultato'
        : rows.length < found.length
          ? `${String(found.length)} risultati, ${String(rows.length)} mostrati`
          : `${String(found.length)} risultati`;
    status.textContent = failed
      ? 'Non è stato possibile leggere la cartella. Chiudi e riprova tra poco.'
      : index === undefined
        ? 'Caricamento dei dati…'
        : input.value.trim() === ''
          ? 'Scrivi un nome, un fornitore, una data o un importo.'
          : found.length === 0
            ? 'Nessun risultato.'
            : tally;
    if (index?.more !== undefined && failed === false) {
      status.textContent += ' Sto ancora leggendo i file delle cartelle.';
    }
    if (index?.partial === true) {
      status.textContent += ' Una parte della cartella non si legge: può mancare qualcosa.';
    }
    choose(keep ? current : 0);
  };
  input.addEventListener('input', () => draw());
  input.addEventListener('keydown', (event) => {
    // Enter that ends a composed character is not a choice.
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      choose(current + (event.key === 'ArrowDown' ? 1 : -1));
      rows[current]?.node.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = rows[current];
      if (row !== undefined) open(row.entry);
    }
  });
  // The backdrop is the dialog itself: its content fills the box.
  let outside = false;
  dialog.addEventListener('mousedown', (event) => {
    outside = event.target === dialog;
  });
  dialog.addEventListener('click', (event) => {
    // Not a text selected in the field and left outside.
    if (outside && event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    host.append(toasts);
    dialog.remove();
    // The page was drawn again meanwhile: what had the keyboard is gone.
    if (document.activeElement === document.body) {
      host.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
    }
  });
  dialog.append(toasts);
  host.append(dialog);
  dialog.showModal();
  input.focus();
  draw();
  load().then(
    (read) => {
      index = read;
      draw();
      // The files come when their folders are read (plan 85); the list is drawn again then.
      void read.more?.then((files) => {
        if (index !== read || !dialog.open) return;
        index = {
          entries: [...read.entries, ...(files ?? [])],
          partial: read.partial || files === undefined,
        };
        draw(true);
      });
    },
    () => {
      failed = true;
      draw();
    },
  );
}
