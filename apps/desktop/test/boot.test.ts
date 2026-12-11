import { describe, expect, it, vi } from 'vitest';
import { bootView, once } from '../src/boot';

const view = (dev: boolean, tauri: boolean, hash: string) => bootView({ dev, tauri, hash });

describe('bootView', () => {
  it('#utenze-demo only in development builds', () => {
    expect(view(true, false, '#utenze-demo')).toBe('utenze-demo');
    expect(view(true, true, '#utenze-demo')).toBe('utenze-demo');
    expect(view(false, true, '#utenze-demo')).toBe('first-run');
    expect(view(false, false, '#utenze-demo')).toBe('version');
  });

  it("#primo-avvio-altra is «Scegli un'altra cartella», also in the installed app", () => {
    expect(view(false, true, '#primo-avvio-altra')).toBe('first-run-other');
    expect(view(true, true, '#primo-avvio-altra')).toBe('first-run-other');
    expect(view(true, false, '#primo-avvio-altra')).toBe('first-run-other');
    expect(view(false, false, '#primo-avvio-altra')).toBe('version');
  });

  it('#primo-avvio only in development builds; the installed app reaches the first start anyway', () => {
    expect(view(true, false, '#primo-avvio')).toBe('first-run');
    expect(view(true, true, '#primo-avvio')).toBe('first-run');
    expect(view(false, false, '#primo-avvio')).toBe('version');
    expect(view(false, true, '#primo-avvio')).toBe('first-run');
  });

  it('the installed app reaches the frame only through the first start, even on #/… (a reload)', () => {
    expect(view(false, true, '#/home')).toBe('first-run');
    expect(view(false, true, '#/impostazioni')).toBe('first-run');
    // Development builds go straight to the frame inside the app (a folder, or invented data).
    expect(view(true, true, '#/home')).toBe('shell');
  });

  it('in the app without an address of the frame: the first start', () => {
    expect(view(false, true, '')).toBe('first-run');
    expect(view(true, true, '')).toBe('first-run');
    expect(view(false, true, '#qualcosa')).toBe('first-run');
  });

  it('outside the app: the frame in development builds, the version otherwise', () => {
    expect(view(true, false, '#/home')).toBe('shell');
    expect(view(true, false, '')).toBe('version');
    expect(view(false, false, '#/home')).toBe('version');
    expect(view(false, false, '')).toBe('version');
  });
});

describe('once', () => {
  it('runs the first call only: the frame is mounted once, whatever calls onReady again', () => {
    const mount = vi.fn();
    const frame = once(mount);
    frame('a');
    frame('b');
    expect(mount).toHaveBeenCalledOnce();
    expect(mount).toHaveBeenCalledWith('a');
  });
});
