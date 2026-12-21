import { describe, expect, it, vi } from 'vitest';
import { figure } from '../src/bills';
import { fieldOf, formPanel } from '../src/payables';
import payablesCss from '../src/payables.css?raw';
import settlementCss from '../src/settlement.css?raw';
import shellCss from '../src/shell.css?raw';

/** The shared pieces of the UI audit C (R600). */
describe('formPanel', () => {
  const panelOf = (run: () => Promise<undefined>, id?: string) => {
    const onClose = vi.fn();
    const panel = formPanel({
      title: 'Titolo',
      about: ['Come funziona.'],
      fields: [],
      submit: 'Salva',
      run,
      actions: { toast: vi.fn(), reload: vi.fn() },
      onClose,
      allOptional: true,
      ...(id === undefined ? {} : { id }),
    });
    document.body.replaceChildren(panel);
    return { panel, onClose };
  };
  const escape = (panel: HTMLElement) =>
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  it('M14: Escape does not close it while the write runs', async () => {
    let done: (value: undefined) => void = () => undefined;
    const { panel, onClose } = panelOf(() => new Promise((resolve) => (done = resolve)));
    panel.querySelector<HTMLButtonElement>('.btn-primary')?.click();
    escape(panel);
    expect(onClose).not.toHaveBeenCalled();
    done(undefined);
    await Promise.resolve();
    await Promise.resolve();
    escape(panel);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('M14: Esc works again after a refusal; «Annulla» stays on to leave a panel that waits', async () => {
    const onClose = vi.fn();
    const panel = formPanel({
      title: 'Titolo',
      intro: 'Cosa fa.',
      fields: [],
      submit: 'Salva',
      run: () => Promise.resolve({ ok: false as const, text: 'No.' }),
      actions: { toast: vi.fn(), reload: vi.fn() },
      onClose,
      allOptional: true,
      id: 'prova',
    });
    document.body.replaceChildren(panel);
    // The intro describes the dialog.
    expect(panel.getAttribute('aria-describedby')).toBe('prova-testo');
    expect(document.getElementById('prova-testo')?.textContent).toBe('Cosa fa.');
    // Inline: no «×» (choice 9, R601); «Annulla» takes its place while the write runs.
    expect(panel.querySelector('.icon-button')).toBeNull();
    const cancel = panel.querySelector<HTMLButtonElement>('.btn-secondary');
    panel.querySelector<HTMLButtonElement>('.btn-primary')?.click();
    expect(cancel?.disabled).toBe(false);
    expect(panel.querySelector<HTMLButtonElement>('.btn-primary')?.disabled).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(cancel?.disabled).toBe(false);
    escape(panel);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('takes an id prefix for its title and «i», `voce` by default', () => {
    expect(panelOf(() => Promise.resolve(undefined)).panel.querySelector('h2')?.id).toBe(
      'voce-titolo',
    );
    const { panel } = panelOf(() => Promise.resolve(undefined), 'saldo');
    expect(panel.getAttribute('aria-labelledby')).toBe('saldo-titolo');
    expect(panel.querySelector('h2')?.id).toBe('saldo-titolo');
  });
});

describe('figure', () => {
  it('H8: a negative figure is red, a positive one is not', () => {
    expect(
      figure('Differenza', '- € 63,00', 'nota').querySelector('.figure-value')?.className,
    ).toBe('figure-value negative');
    expect(figure('Differenza', '€ 63,00', 'nota').querySelector('.figure-value')?.className).toBe(
      'figure-value',
    );
    expect(settlementCss).toMatch(/\.figure-value\.negative\s*\{[^}]*color/);
  });

  it('H2: the note is optional and the label can carry an «i»', () => {
    const label = document.createElement('span');
    label.textContent = 'Forfait';
    const box = figure(label, '€ 1,00');
    expect(box.children).toHaveLength(2);
    expect(box.firstElementChild).toBe(label);
  });
});

describe('shared button rules', () => {
  it('puts the red «Togli» away from «Annulla», and keeps dense table cells at their height', () => {
    expect(payablesCss).toMatch(/\.form-remove\s*\{[^}]*margin-right:\s*auto/);
    // M15: the × of a Cronologia chip has the 32 px target too.
    expect(shellCss).toMatch(/\.log-chip-remove\s*\{[^}]*min-height:\s*var\(--bersaglio-riga\)/);
    // No 32 px on every link of a table: dense cells keep their height; a row action uses
    // `row-action` (review of R600).
    expect(settlementCss).not.toMatch(/td \.btn-link/);
  });
});

describe('fieldOf', () => {
  it('describes a field by its «i» too, as by its help', () => {
    const input = document.createElement('input');
    const { wrap } = fieldOf('campo', 'Campo', input, { help: 'Aiuto.', info: 'Cosa vuol dire.' });
    document.body.replaceChildren(wrap);
    expect(input.getAttribute('aria-describedby')).toBe('campo-aiuto campo-info campo-errore');
    expect(document.getElementById('campo-info')?.textContent).toContain('Cosa vuol dire.');
    const plain = document.createElement('input');
    fieldOf('altro', 'Altro', plain);
    expect(plain.getAttribute('aria-describedby')).toBe('altro-errore');
  });
});
