import { afterEach, describe, expect, it, vi } from 'vitest';
import { infoTip, withInfo } from '../src/info-tip';

const parts = (host: HTMLElement) => {
  const info = host.querySelector<HTMLButtonElement>('button.info-button');
  const tip = document.getElementById(info?.getAttribute('aria-describedby') ?? '');
  if (info === null || !(tip instanceof HTMLElement)) throw new Error('no «i»');
  return { info, tip };
};

describe('infoTip', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('is a button named by what it explains, described by its tooltip of paragraphs', () => {
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Prima frase.', 'Seconda frase.']);
    document.body.append(host);
    const { info, tip } = parts(host);
    expect(info.type).toBe('button');
    expect(info.getAttribute('aria-label')).toBe('Informazioni su Prova');
    expect(tip.id).toBe('prova-info');
    expect(tip.getAttribute('role')).toBe('tooltip');
    expect([...tip.querySelectorAll('.legend-paragraph')].map((p) => p.textContent)).toEqual([
      'Prima frase.',
      'Seconda frase.',
    ]);
    expect(tip.classList.contains('legend-text')).toBe(true);
    // The icon is not read aloud: the label says it.
    expect(info.querySelector('.icon-info')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens under the «i», inside the window, on hover and on focus, and follows a scroll', () => {
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Testo.']);
    document.body.append(host);
    const { info, tip } = parts(host);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
    const rect = vi.spyOn(host, 'getBoundingClientRect');
    rect.mockReturnValue(new DOMRect(200, 40, 24, 24));
    host.dispatchEvent(new MouseEvent('mouseenter'));
    expect([tip.style.top, tip.style.left]).toEqual(['68px', '200px']);
    rect.mockReturnValue(new DOMRect(1100, 10, 24, 24));
    document.dispatchEvent(new Event('scroll'));
    // Never past the right edge of the window.
    expect([tip.style.top, tip.style.left]).toEqual(['38px', '1016px']);
    host.dispatchEvent(new MouseEvent('mouseleave'));
    rect.mockReturnValue(new DOMRect(300, 100, 24, 24));
    document.dispatchEvent(new Event('scroll'));
    expect(tip.style.top).toBe('38px');
    info.dispatchEvent(new Event('focus'));
    expect([tip.style.top, tip.style.left]).toEqual(['128px', '300px']);
  });

  it('closes on Escape until the focus or the pointer leave, without closing what holds it', () => {
    const panel = document.createElement('section');
    const closed = vi.fn();
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closed();
    });
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Testo.']);
    panel.append(host);
    document.body.append(panel);
    const { info } = parts(host);
    info.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.classList.contains('legend-closed')).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    // Closed already: a second Escape is the panel's.
    info.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toHaveBeenCalledTimes(1);
    info.dispatchEvent(new Event('blur'));
    expect(host.classList.contains('legend-closed')).toBe(false);
    info.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    host.dispatchEvent(new MouseEvent('mouseleave'));
    expect(host.classList.contains('legend-closed')).toBe(false);
  });

  it('puts the «i» beside a heading, out of its name', () => {
    const h1 = document.createElement('h1');
    h1.textContent = 'Titolo';
    const row = withInfo(h1, 'titolo-info', ['Testo.']);
    expect(row.className).toBe('title-info');
    expect(row.firstElementChild).toBe(h1);
    expect(h1.textContent).toBe('Titolo');
    expect(row.querySelector('h1 + .legend-host button')?.getAttribute('aria-label')).toBe(
      'Informazioni su Titolo',
    );
  });
});
