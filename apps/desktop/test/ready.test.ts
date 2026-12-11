import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeRow } from '../src/home-model';
import { renderReady } from '../src/ready';

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
});
afterEach(() => {
  document.body.replaceChildren();
});

const row = (n: number, level: HomeRow['level'] = 'todo'): HomeRow => ({
  level,
  icon: 'apartments',
  title: `Conguaglio di Bilocale ${String(n)}`,
  detail: n === 1 ? '' : 'da inviare',
  action: 'Apri il conguaglio',
  href: `#/appartamenti/a-${String(n)}/conguaglio`,
});
const texts = (selector: string) =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent ?? '');

describe('renderReady (01d)', () => {
  it('shows the texts of Figma, the summary in green and «Vai alla Home», with the focus on the title', () => {
    const onHome = vi.fn();
    renderReady(root, {
      summary: { apartments: 3, tenants: 1, historyFrom: '2023-24' },
      todo: [],
      onHome,
      onOpen: vi.fn(),
    });
    expect(root.querySelector('h2')?.textContent).toBe('Robin è pronto');
    expect(document.activeElement).toBe(root.querySelector('h2'));
    expect(texts('.first-run-subtitle')).toEqual(['Ecco cosa ha trovato nella cartella']);
    expect(texts('.ready-list li')).toEqual(['3 appartamenti, 1 inquilino, storico dal 2023-24']);
    expect(root.querySelector('.ready-list .sign-ok')).not.toBeNull();
    expect(root.textContent).toContain(
      'Le stesse cose le ritrovi sulla Home. Le impostazioni della cartella sono in Impostazioni.',
    );
    expect(texts('button')).toEqual(['Vai alla Home']);
    (root.querySelector('button') as HTMLButtonElement).click();
    expect(onHome).toHaveBeenCalledOnce();
  });

  it('a group with nothing yet: «0 appartamenti, 0 inquilini», no history', () => {
    renderReady(root, {
      summary: { apartments: 0, tenants: 0 },
      todo: [],
      onHome: vi.fn(),
      onOpen: vi.fn(),
    });
    expect(texts('.ready-list li')).toEqual(['0 appartamenti, 0 inquilini']);
  });

  it('the row of «Da rivedere» says «Apri Da rivedere», as in Figma', () => {
    renderReady(root, {
      summary: { apartments: 1, tenants: 0 },
      todo: [
        { ...row(1), icon: 'review', title: '2 voci da rivedere: 2 documenti', action: 'Rivedi' },
      ],
      onHome: vi.fn(),
      onOpen: vi.fn(),
    });
    expect(texts('.ready-list .list-action')).toEqual(['Apri Da rivedere']);
  });

  it('at most three rows of the Home, with the sign of their level, each opening its address', () => {
    const onOpen = vi.fn();
    const onHome = vi.fn();
    renderReady(root, {
      summary: { apartments: 1, tenants: 1 },
      todo: [row(1, 'late'), row(2), row(3), row(4)],
      onHome,
      onOpen,
    });
    const rows = [...root.querySelectorAll<HTMLButtonElement>('.ready-list button')];
    expect(rows).toHaveLength(3);
    expect(rows.map((b) => b.textContent)).toEqual([
      'Conguaglio di Bilocale 1Apri il conguaglio',
      'Conguaglio di Bilocale 2: da inviareApri il conguaglio',
      'Conguaglio di Bilocale 3: da inviareApri il conguaglio',
    ]);
    // The level in a shape and, for screen readers, in words.
    expect(rows[0]?.querySelector('.sign-late')?.getAttribute('aria-label')).toBe('in ritardo');
    expect(rows[1]?.querySelector('.sign-todo')?.getAttribute('aria-label')).toBe('da fare');
    rows[1]?.click();
    expect(onOpen).toHaveBeenCalledWith('#/appartamenti/a-2/conguaglio');
    // One way out only: a second click, here or on «Vai alla Home», does nothing more.
    rows[2]?.click();
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onHome).not.toHaveBeenCalled();
  });
});
