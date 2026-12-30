import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Note, Supply } from '@bollette/core';
import { renderSupplies } from '../src/supplies-view';

const apartments = [
  { id: 'a1', name: 'Appartamento Uno' },
  { id: 'a2', name: 'Appartamento Due' },
];
const supply = {
  id: 's1',
  v: 1,
  rev: 1,
  label: 'IT001',
  apartments: [
    { apartmentId: 'a1', weight: 6667 },
    { apartmentId: 'a2', weight: 3333 },
  ],
} as Supply;
const note = (id: string, at: string, text: string, targetId = 's1'): Note =>
  ({
    id,
    v: 1,
    rev: 1,
    targetType: 'supply',
    targetId,
    text,
    profileId: 'p',
    at,
    visibleToTenants: false,
  }) as Note;

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  // Attached, so that the focus can move inside it.
  document.body.replaceChildren(root);
});
const btn = (name: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === name) as HTMLButtonElement;

function render(over: Partial<Parameters<typeof renderSupplies>[1]> = {}) {
  const input = {
    supplies: [supply],
    apartments,
    notes: [
      note('n1', '2026-11-01T10:00:00.000Z', 'vecchia'),
      note('n2', '2026-11-10T10:00:00.000Z', 'nuova'),
      note('n3', '2026-11-12T10:00:00.000Z', 'di un altro', 's9'),
    ],
    onUpdate: vi.fn(() => Promise.resolve()),
    onRemove: vi.fn(() => Promise.resolve()),
    onAddNote: vi.fn<(s: Supply, t: string) => Promise<void>>(() => Promise.resolve()),
    ...over,
  };
  renderSupplies(root, input);
  return input;
}

describe('renderSupplies', () => {
  it('shows label, apartments with percentages and its notes newest first', () => {
    render();
    expect(root.querySelector('h3')?.textContent).toBe('IT001');
    const apts = [...root.querySelectorAll('.apartments li')].map((li) => li.textContent);
    expect(apts).toEqual(['Appartamento Uno: 66,67%', 'Appartamento Due: 33,33%']);
    const notes = [...root.querySelectorAll('.notes li')].map((li) => li.textContent);
    expect(notes).toEqual(['nuova', 'vecchia']);
  });

  it('calls the callbacks for change and, once confirmed, remove', () => {
    const input = render();
    btn('Modifica').click();
    expect(input.onUpdate).toHaveBeenCalledWith(supply);
    // «Rimuovi» asks first; «Annulla» goes back to it.
    btn('Rimuovi').click();
    expect(input.onRemove).not.toHaveBeenCalled();
    expect(root.textContent).toContain("Rimuovere l'utenza IT001?");
    expect(document.activeElement).toBe(btn('Sì, rimuovi'));
    btn('Annulla').click();
    expect(root.querySelector('.confirm-box')?.childElementCount).toBe(0);
    btn('Rimuovi').click();
    btn('Sì, rimuovi').click();
    expect(input.onRemove).toHaveBeenCalledWith(supply);
  });

  it('removes once while it runs, and Escape cancels the question', async () => {
    let finish: () => void = () => undefined;
    const onRemove = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render({ onRemove });
    btn('Rimuovi').click();
    expect(root.querySelector('[role=group]')?.getAttribute('aria-labelledby')).toBe(
      root.querySelector('.confirm-box p')?.id,
    );
    btn('Sì, rimuovi').click();
    btn('Sì, rimuovi').click();
    expect(onRemove).toHaveBeenCalledOnce();
    expect(btn('Annulla').disabled).toBe(true);
    finish();
    await vi.waitFor(() => expect(btn('Sì, rimuovi').disabled).toBe(false));
    btn('Sì, rimuovi').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(root.querySelector('.confirm-box')?.childElementCount).toBe(0);
    expect(document.activeElement).toBe(btn('Rimuovi'));
  });

  it('adds a note through the inline field', async () => {
    const input = render();
    btn('Aggiungi nota').click();
    const field = root.querySelector('textarea') as HTMLTextAreaElement;
    field.value = 'Da verificare';
    btn('Salva nota').click();
    await vi.waitFor(() => expect(input.onAddNote).toHaveBeenCalledWith(supply, 'Da verificare'));
  });

  it('puts the focus in the note and refuses an empty one', () => {
    const input = render();
    btn('Aggiungi nota').click();
    const field = root.querySelector('textarea') as HTMLTextAreaElement;
    expect(document.activeElement).toBe(field);
    field.value = '   ';
    btn('Salva nota').click();
    expect(input.onAddNote).not.toHaveBeenCalled();
    expect(root.querySelector('.error')?.textContent).toBe('Scrivi la nota prima di salvarla.');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(field.getAttribute('aria-describedby')).toBe(root.querySelector('.error')?.id);
    expect(document.activeElement).toBe(field);
  });

  it('shows the stale write message and a generic one for other errors', async () => {
    const stale = Object.assign(new Error('x'), { name: 'StaleWriteError' });
    const onRemove = vi
      .fn()
      .mockRejectedValueOnce(stale)
      .mockRejectedValueOnce(new Error('dettaglio'));
    render({ onRemove });
    btn('Rimuovi').click();
    btn('Sì, rimuovi').click();
    await vi.waitFor(() =>
      expect(root.querySelector('.error')?.textContent).toBe(
        "Un'altra persona ha cambiato questa utenza. Ricarica e riprova.",
      ),
    );
    btn('Rimuovi').click();
    btn('Sì, rimuovi').click();
    await vi.waitFor(() =>
      expect(root.querySelector('.error')?.textContent).toBe(
        'Non è stato possibile salvare. Riprova tra poco.',
      ),
    );
  });

  it('says what to do when there are no supplies', () => {
    render({ supplies: [] });
    expect(root.textContent).toContain('Nessuna utenza collegata');
  });
});
