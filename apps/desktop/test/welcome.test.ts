import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWelcome } from '../src/welcome';

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
});
afterEach(() => {
  document.body.replaceChildren();
});

const title = () => root.querySelector('h2');
const buttons = () => [...root.querySelectorAll('button')].map((b) => b.textContent);
const press = (text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === text)?.click();
/** The current dot: the one marked, in a row of five hidden from screen readers. */
const dot = () =>
  [...root.querySelectorAll('.welcome-dot')].findIndex((d) =>
    d.classList.contains('welcome-dot-on'),
  ) + 1;

const PAGES = [
  [
    'Legge le bollette',
    'Metti i PDF nella cartella Da_smistare. Robin trova fornitore, periodo e importo, e ti chiede di confermare solo quando qualcosa non torna.',
  ],
  [
    'Ti dice chi ha pagato',
    "Carichi l'estratto conto e Robin abbina affitti e bollette ai movimenti. Mese per mese vedi chi è in regola.",
  ],
  [
    'Prepara il conguaglio',
    "A fine annualità calcola quanto deve o riceve ogni inquilino, crea l'Excel e scrive il messaggio da mandare.",
  ],
  [
    'Ricorda le scadenze',
    "IMU, registro e rate del condominio: Robin te le ricorda e cerca il pagamento nell'estratto conto.",
  ],
  [
    'Lavorate insieme, sulla stessa cartella',
    'Robin salva tutto in una cartella condivisa. Niente account e niente servizi esterni; ogni modifica ha autore e motivo, e si può annullare.',
  ],
];

describe('renderWelcome (01-1…01-5)', () => {
  it('goes through the five pages with «Avanti» and back with «Indietro», with the texts of Figma', () => {
    renderWelcome(root, { start: vi.fn(), open: vi.fn() });
    PAGES.forEach(([heading, text], i) => {
      const n = i + 1;
      // The page in words for screen readers, in the title that takes the focus; the dots hidden.
      expect(title()?.firstChild?.textContent).toBe(heading);
      expect(title()?.querySelector('.visually-hidden')?.textContent).toBe(`, ${String(n)} di 5`);
      expect(document.activeElement).toBe(title());
      expect(root.querySelector('.welcome-text')?.textContent).toBe(text);
      expect(root.querySelector('.welcome-dots')?.getAttribute('aria-hidden')).toBe('true');
      expect(dot()).toBe(n);
      const art = root.querySelector('img') as HTMLImageElement;
      expect(art.alt).toBe('');
      expect(art.getAttribute('src')).toContain(`benvenuto-${String(n)}`);
      if (n === 1) expect(buttons()).toEqual(['Salta', 'Avanti']);
      else if (n < 5) expect(buttons()).toEqual(['Salta', 'Indietro', 'Avanti']);
      else expect(buttons()).toEqual(['Inizia da zero', 'Apri una cartella di Robin', 'Indietro']);
      if (n < 5) press('Avanti');
    });
    press('Indietro');
    expect(title()?.firstChild?.textContent).toBe('Ricorda le scadenze');
    expect(document.activeElement).toBe(title());
  });

  it('«Salta» goes to the fifth page, whose two buttons start or open, each with its line', () => {
    const start = vi.fn();
    const open = vi.fn();
    renderWelcome(root, { start, open });
    press('Avanti');
    press('Salta');
    expect(dot()).toBe(5);
    const describedBy = (text: string) => {
      const b = [...root.querySelectorAll('button')].find((x) => x.textContent === text);
      return document.getElementById(b?.getAttribute('aria-describedby') ?? '')?.textContent;
    };
    expect(describedBy('Inizia da zero')).toBe('Crei il gruppo e il primo appartamento.');
    expect(describedBy('Apri una cartella di Robin')).toBe(
      'Ritrovi appartamenti, inquilini, bollette e storico.',
    );
    expect(root.querySelector('.btn-primary')?.textContent).toBe('Inizia da zero');
    press('Inizia da zero');
    expect(start).toHaveBeenCalledOnce();
    press('Apri una cartella di Robin');
    expect(open).toHaveBeenCalledOnce();
  });

  it('can start on a given page (back from «Apri una cartella di Robin»)', () => {
    renderWelcome(root, { start: vi.fn(), open: vi.fn() }, 5);
    expect(title()?.firstChild?.textContent).toBe('Lavorate insieme, sulla stessa cartella');
  });
});
