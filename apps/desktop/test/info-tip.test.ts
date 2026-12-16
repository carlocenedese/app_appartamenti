import { afterEach, describe, expect, it, vi } from 'vitest';
import { infoTip, withInfo } from '../src/info-tip';
import { formPanel } from '../src/payables';

const parts = (host: HTMLElement) => {
  const info = host.querySelector<HTMLButtonElement>('button.info-button');
  const tip = document.getElementById(info?.getAttribute('aria-describedby') ?? '');
  if (info === null || !(tip instanceof HTMLElement)) throw new Error('no «i»');
  return { info, tip };
};

const parts2 = (host: HTMLElement) => {
  const tip = host.querySelector('[role="tooltip"]');
  if (tip === null) throw new Error('no tooltip');
  return tip;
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

  it('shows another sign in place of the «i», hidden from screen readers (R543)', () => {
    const sign = document.createElement('span');
    sign.className = 'sign sign-todo';
    const host = infoTip('Da verificare', 'perche', ['Un motivo.'], 'left', sign);
    document.body.append(host);
    const { info, tip } = parts(host);
    expect(info.getAttribute('aria-label')).toBe('Da verificare');
    expect(info.querySelector('.icon-info')).toBeNull();
    expect(info.firstElementChild).toBe(sign);
    expect(sign.getAttribute('aria-hidden')).toBe('true');
    expect(tip.textContent).toBe('Un motivo.');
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

  /** A real size, laid out only while it is open (as `display: none` gives 0 when it is not). */
  const sized = (host: HTMLElement, tip: HTMLElement, width: number, height: number) => {
    const open = () => host.classList.contains('legend-open');
    Object.defineProperty(tip, 'offsetWidth', {
      get: () => (open() ? width : 0),
      configurable: true,
    });
    Object.defineProperty(tip, 'offsetHeight', {
      get: () => (open() ? height : 0),
      configurable: true,
    });
  };

  it('is measured open on the first hover, and kept inside the window on every side', () => {
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Testo.']);
    document.body.append(host);
    const { info, tip } = parts(host);
    sized(host, tip, 300, 100);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(768);
    const rect = vi.spyOn(host, 'getBoundingClientRect');
    // Near the right edge: moved left by its own width on the first hover already.
    rect.mockReturnValue(new DOMRect(900, 40, 24, 24));
    host.dispatchEvent(new MouseEvent('mouseenter'));
    expect(host.classList.contains('legend-open')).toBe(true);
    expect([tip.style.top, tip.style.left]).toEqual(['68px', '716px']);
    // No room below: above the «i».
    rect.mockReturnValue(new DOMRect(100, 700, 24, 24));
    document.dispatchEvent(new Event('scroll'));
    expect([tip.style.top, tip.style.left]).toEqual(['596px', '100px']);
    // Taller than the room above too: from the top edge.
    rect.mockReturnValue(new DOMRect(100, 50, 24, 24));
    sized(host, tip, 300, 900);
    document.dispatchEvent(new Event('scroll'));
    expect(tip.style.top).toBe('8px');
    host.dispatchEvent(new MouseEvent('mouseleave'));
    expect(host.classList.contains('legend-open')).toBe(false);
    info.dispatchEvent(new Event('focus'));
    expect(host.classList.contains('legend-open')).toBe(true);
  });

  it('on the left of the «i», never past the left edge of the window', () => {
    const host = infoTip('Legenda', 'prova-legenda', [document.createElement('span')], 'left');
    document.body.append(host);
    const { tip } = parts(host);
    sized(host, tip, 300, 100);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(768);
    const rect = vi.spyOn(host, 'getBoundingClientRect');
    rect.mockReturnValue(new DOMRect(600, 120, 24, 24));
    host.dispatchEvent(new MouseEvent('mouseenter'));
    expect([tip.style.top, tip.style.right]).toEqual(['120px', '428px']);
    rect.mockReturnValue(new DOMRect(100, 120, 24, 24));
    document.dispatchEvent(new Event('scroll'));
    expect(tip.style.right).toBe('716px');
  });

  it('R548: opens on the hover of a header around it, and on a click of the «i»', () => {
    const th = document.createElement('th');
    const host = infoTip('Legenda', 'prova-legenda', ['Testo.'], 'left', undefined, [th]);
    th.append('Caparra', host);
    document.body.append(th);
    const open = () => host.classList.contains('legend-open');
    th.dispatchEvent(new MouseEvent('mouseenter'));
    expect(open()).toBe(true);
    // Into the «i» and out of it, still on the header: it stays open.
    host.dispatchEvent(new MouseEvent('mouseenter'));
    host.dispatchEvent(new MouseEvent('mouseleave'));
    expect(open()).toBe(true);
    th.dispatchEvent(new MouseEvent('mouseleave'));
    expect(open()).toBe(false);
    parts(host).info.click();
    expect(document.activeElement).toBe(parts(host).info);
    expect(open()).toBe(true);
  });

  it('keeps its paragraphs apart in its text, as a description is read', () => {
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Prima frase.', 'Seconda frase.']);
    expect(parts2(host).textContent).toBe('Prima frase. Seconda frase.');
  });

  it('opened by the pointer alone, closes on Escape anywhere', () => {
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Testo.']);
    document.body.append(host);
    host.dispatchEvent(new MouseEvent('mouseenter'));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.classList.contains('legend-closed')).toBe(true);
    host.dispatchEvent(new MouseEvent('mouseleave'));
    expect(host.classList.contains('legend-closed')).toBe(false);
    // Closed, it no longer listens.
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.classList.contains('legend-closed')).toBe(false);
  });

  it('taken off the page while open, stops listening to the window', () => {
    const host = infoTip('Informazioni su Prova', 'prova-info', ['Testo.']);
    document.body.append(host);
    const off = vi.spyOn(window, 'removeEventListener');
    host.dispatchEvent(new MouseEvent('mouseenter'));
    // A redraw takes it away: no mouseleave, no blur.
    host.remove();
    window.dispatchEvent(new Event('scroll'));
    expect(off.mock.calls.map(([type]) => type).sort()).toEqual(['keydown', 'resize', 'scroll']);
    off.mockClear();
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(off).not.toHaveBeenCalled();
  });

  it('opened by the pointer in a panel, the first Escape is its own, the second the panel’s', () => {
    const onClose = vi.fn();
    const panel = formPanel({
      title: 'Prova',
      about: ['Testo.'],
      fields: [document.createElement('input')],
      submit: 'Salva',
      run: () => undefined,
      actions: { toast: vi.fn(), reload: vi.fn() },
      onClose,
    });
    document.body.append(panel);
    const host = panel.querySelector<HTMLElement>('.legend-host');
    if (host === null) throw new Error('no «i»');
    host.dispatchEvent(new MouseEvent('mouseenter'));
    const field = panel.querySelector('input');
    field?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.classList.contains('legend-closed')).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    field?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onClose).toHaveBeenCalledOnce();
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
