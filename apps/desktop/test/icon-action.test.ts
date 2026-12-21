import { describe, expect, it, vi } from 'vitest';
import { ICON_KINDS, iconAction, iconActions } from '../src/icon-action';
import { rowMenu } from '../src/row-menu';
import shellCss from '../src/shell.css?raw';
import payablesCss from '../src/payables.css?raw';

/** The shared icon action (R601): «icone chiare con hover esplicativo». */
describe('iconAction', () => {
  it('is a real button named by its label, with the house tooltip and no `title`', () => {
    const run = vi.fn();
    const node = iconAction('edit', 'Modifica: tasso del 2026', run);
    document.body.replaceChildren(node);
    const button = node.querySelector('button');
    expect(button?.getAttribute('type')).toBe('button');
    expect(button?.getAttribute('aria-label')).toBe('Modifica: tasso del 2026');
    expect(button?.hasAttribute('title')).toBe(false);
    expect(button?.classList.contains('icon-action')).toBe(true);
    expect(button?.querySelector('.icon-pencil')?.getAttribute('aria-hidden')).toBe('true');
    // The tooltip of «i»: shown on hover and on focus, named by its role.
    const tip = node.querySelector('[role=tooltip]');
    expect(tip?.textContent).toBe('Modifica');
    button?.click();
    expect(run).toHaveBeenCalledOnce();
  });

  it('opens its tooltip on keyboard focus and on hover, not when the focus is given back to it', () => {
    const node = iconAction('edit', 'Modifica: x', () => undefined);
    document.body.replaceChildren(node);
    const button = node.querySelector('button');
    if (button === null) throw new Error('no button');
    // Focus given back by code after a mouse click (a panel closed): no `:focus-visible`.
    const visible = vi.spyOn(button, 'matches').mockReturnValue(false);
    button.dispatchEvent(new FocusEvent('focus'));
    expect(node.classList.contains('legend-open')).toBe(false);
    button.dispatchEvent(new FocusEvent('blur'));
    visible.mockReturnValue(true);
    button.dispatchEvent(new FocusEvent('focus'));
    expect(node.classList.contains('legend-open')).toBe(true);
    expect(visible).toHaveBeenCalledWith(':focus-visible');
    button.dispatchEvent(new FocusEvent('blur'));
    expect(node.classList.contains('legend-open')).toBe(false);
    node.dispatchEvent(new MouseEvent('mouseenter'));
    expect(node.classList.contains('legend-open')).toBe(true);
  });

  it('has one icon and one tooltip per action, each tooltip unique', () => {
    const shown = ICON_KINDS.map((kind) => {
      const node = iconAction(kind, kind, () => undefined);
      const glyph = node.querySelector('button > *');
      return [
        kind,
        glyph?.className,
        glyph?.textContent,
        node.querySelector('[role=tooltip]')?.textContent,
      ];
    });
    expect(shown).toEqual([
      ['edit', 'icon icon-pencil', '', 'Modifica'],
      ['remove', 'icon icon-trash', '', 'Togli'],
      ['pdf', 'icon icon-file-pdf', '', 'Apri il PDF'],
      ['folder', 'icon icon-folder', '', 'Apri la cartella'],
      ['undo', 'icon icon-undo', '', 'Annulla'],
      ['markPaid', 'icon icon-euro', '', 'Segna pagata'],
      // A settlement, not a bill: the same € with its own word (R604).
      ['markSettled', 'icon icon-euro', '', 'Segna saldato'],
      ['download', 'icon icon-download', '', 'Esporta'],
      ['add', 'icon icon-plus', '', 'Aggiungi'],
      ['close', 'icon-glyph', '×', 'Chiudi'],
      ['more', 'icon-glyph', '⋯', 'Azioni'],
    ]);
  });

  it('gives every tooltip its own id', () => {
    const a = iconAction('edit', 'a', () => undefined);
    const b = iconAction('edit', 'b', () => undefined);
    const id = (n: HTMLElement) => n.querySelector('[role=tooltip]')?.id;
    expect(id(a)).not.toBe(id(b));
  });

  it('has a 32 px target and 8 px between two side by side', () => {
    expect(shellCss).toMatch(
      /\.shell \.icon-action \{[^}]*width: var\(--bersaglio-riga\);[^}]*height: var\(--bersaglio-riga\);/,
    );
    expect(shellCss).toMatch(/\.icon-actions \{[^}]*gap: var\(--spazio-8\);/);
    // The 20 px and 16 px drawings at their own size: the same 1.5 px line as the 18 px ones.
    expect(shellCss).toMatch(
      /\.icon-action :is\(\.icon-euro, \.icon-file-pdf\) \{\s*width: 20px;\s*height: 20px;/,
    );
    expect(shellCss).toMatch(/\.icon-action \.icon-folder \{\s*width: 16px;\s*height: 16px;/);
    // A button that is off does not light up under the pointer.
    expect(shellCss).toContain('.shell .icon-action:hover:not(:disabled) {');
    const group = iconActions(
      iconAction('edit', 'a', () => undefined),
      iconAction('more', 'b', () => undefined),
    );
    expect(group.className).toBe('icon-actions');
    expect(group.children).toHaveLength(2);
  });
});

describe('row actions (M9)', () => {
  it('get the 32 px target only in a cell or a row of actions, not inside prose', () => {
    const rule = /\.shell \.row-action \{[^}]*\}/.exec(payablesCss)?.[0] ?? '';
    expect(rule).not.toContain('min-height');
    expect(payablesCss).toMatch(
      /\.shell :is\(td, \.deposit-actions\) > \.row-action \{\s*min-height: var\(--bersaglio-riga\);/,
    );
  });
});

describe('rowMenu with the icon action (R601)', () => {
  it('«⋯» is the icon action «more»: house tooltip, no `title`', () => {
    const node = rowMenu('tasso del 2026', [['Togli', () => undefined]]);
    const button = node.querySelector<HTMLButtonElement>('.row-menu-button');
    expect(button?.getAttribute('aria-label')).toBe('Azioni: tasso del 2026');
    expect(button?.hasAttribute('title')).toBe(false);
    expect(button?.textContent).toBe('⋯');
    expect(node.querySelector('[role=tooltip]')?.textContent).toBe('Azioni');
  });

  it('an item may carry the icon of its action', () => {
    const node = rowMenu('x', [
      ['Modifica', () => undefined],
      ['Togli', () => undefined, 'remove'],
    ]);
    const items = [...node.querySelectorAll('[role=menuitem]')];
    expect(items.map((i) => [i.textContent, i.querySelector('.icon')?.className])).toEqual([
      ['Modifica', undefined],
      ['Togli', 'icon icon-trash'],
    ]);
    expect(items[1]?.querySelector('.icon')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('one Esc closes a list opened with the pointer over «⋯»', () => {
    const node = rowMenu('x', [['Togli', () => undefined]]);
    document.body.replaceChildren(node);
    node.dispatchEvent(new MouseEvent('mouseenter'));
    node.querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    const list = node.querySelector<HTMLElement>('[role=menu]');
    expect(list?.hidden).toBe(false);
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(list?.hidden).toBe(true);
  });

  it('hides the tooltip while the list is open', () => {
    expect(shellCss).toMatch(/\.legend-host\.row-menu\.row-menu-open \.legend \{\s*display: none;/);
    const node = rowMenu('x', [['Togli', () => undefined]]);
    document.body.replaceChildren(node);
    node.querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    expect(node.classList.contains('row-menu-open')).toBe(true);
    node.querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    expect(node.classList.contains('row-menu-open')).toBe(false);
  });
});
