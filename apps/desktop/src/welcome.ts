/**
 * The welcome (Figma 01-1…01-5, plan 97): five pages at the very first start, with no saved
 * folder. «Salta» goes to the fifth, which starts a group or opens a folder. The illustrations
 * keep their colours in both themes (REGOLE §2), on a light area of their own.
 */
import art1 from './assets/benvenuto/benvenuto-1.svg';
import art2 from './assets/benvenuto/benvenuto-2.svg';
import art3 from './assets/benvenuto/benvenuto-3.svg';
import art4 from './assets/benvenuto/benvenuto-4.svg';
import art5 from './assets/benvenuto/benvenuto-5.svg';
import { button, el } from './view-util';

const PAGES: readonly [art: string, title: string, text: string][] = [
  [
    art1,
    'Legge le bollette',
    'Metti i PDF nella cartella Da_smistare. Robin trova fornitore, periodo e importo, e ti chiede di confermare solo quando qualcosa non torna.',
  ],
  [
    art2,
    'Ti dice chi ha pagato',
    "Carichi l'estratto conto e Robin abbina affitti e bollette ai movimenti. Mese per mese vedi chi è in regola.",
  ],
  [
    art3,
    'Prepara il conguaglio',
    "A fine annualità calcola quanto deve o riceve ogni inquilino, crea l'Excel e scrive il messaggio da mandare.",
  ],
  [
    art4,
    'Ricorda le scadenze',
    "IMU, registro e rate del condominio: Robin te le ricorda e cerca il pagamento nell'estratto conto.",
  ],
  [
    art5,
    'Lavorate insieme, sulla stessa cartella',
    'Robin salva tutto in una cartella condivisa. Niente account e niente servizi esterni; ogni modifica ha autore e motivo, e si può annullare.',
  ],
];

/** Draws page `first` (1 to 5) of the welcome into `root`; the fifth calls `start` or `open`. */
export function renderWelcome(
  root: HTMLElement,
  on: { start: () => void; open: () => void },
  first = 1,
): void {
  const action = (label: string, run: () => void, className: string): HTMLButtonElement => {
    const b = button(label, run);
    b.className = className;
    return b;
  };
  /** A choice of the fifth page, with its line under it. */
  const choice = (label: string, line: string, run: () => void, kind: string): HTMLElement => {
    const box = el('div', 'welcome-choice');
    const b = action(label, run, `btn btn-${kind}`);
    const note = el('p', 'welcome-choice-note', line);
    note.id = `welcome-${kind}`;
    b.setAttribute('aria-describedby', note.id);
    box.append(b, note);
    return box;
  };

  const show = (n: number): void => {
    const page = PAGES[n - 1];
    if (page === undefined) return;
    const [art, title, text] = page;
    const picture = el('div', 'welcome-art');
    const img = el('img');
    img.src = art;
    // Decorative: the title says what the page is about.
    img.alt = '';
    picture.append(img);
    const h2 = el('h2', '', title);
    // Where one is, for screen readers, heard with the title that takes the focus (the dots are not).
    h2.append(el('span', 'visually-hidden', `, ${String(n)} di 5`));
    h2.tabIndex = -1;
    const dots = el('div', 'welcome-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= PAGES.length; i++)
      dots.append(el('span', i === n ? 'welcome-dot welcome-dot-on' : 'welcome-dot'));
    const back = (): void => show(n - 1);
    const parts: HTMLElement[] = [picture, h2, el('p', 'welcome-text', text)];
    const nav = el('div', 'welcome-nav');
    if (n < PAGES.length) {
      const right = el('div', 'welcome-nav-end');
      if (n > 1) right.append(action('Indietro', back, 'btn btn-secondary'));
      right.append(action('Avanti', () => show(n + 1), 'btn btn-primary'));
      nav.append(
        action('Salta', () => show(PAGES.length), 'link'),
        right,
      );
      parts.push(dots, nav);
    } else {
      const choices = el('div', 'welcome-choices');
      choices.append(
        choice('Inizia da zero', 'Crei il gruppo e il primo appartamento.', on.start, 'primary'),
        choice(
          'Apri una cartella di Robin',
          'Ritrovi appartamenti, inquilini, bollette e storico.',
          on.open,
          'secondary',
        ),
      );
      nav.append(action('Indietro', back, 'link'));
      parts.push(choices, dots, nav);
    }
    root.replaceChildren(...parts);
    h2.focus();
  };
  show(Math.min(Math.max(first, 1), PAGES.length));
}
