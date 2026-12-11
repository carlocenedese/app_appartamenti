import { describe, expect, it } from 'vitest';
import { bootView } from '../src/boot';

const FOLDER = '/Dropbox/Gruppo';
const view = (dev: boolean, tauri: boolean, hash: string, folder?: string) =>
  bootView({ dev, tauri, hash, folder });

describe('bootView', () => {
  it('#utenze-demo only in development builds', () => {
    expect(view(true, false, '#utenze-demo')).toBe('utenze-demo');
    expect(view(true, true, '#utenze-demo', FOLDER)).toBe('utenze-demo');
    expect(view(false, true, '#utenze-demo', FOLDER)).toBe('first-run');
    expect(view(false, false, '#utenze-demo')).toBe('version');
  });

  it("#primo-avvio-altra is «Scegli un'altra cartella», also in the installed app", () => {
    expect(view(false, true, '#primo-avvio-altra', FOLDER)).toBe('first-run-other');
    expect(view(true, true, '#primo-avvio-altra', FOLDER)).toBe('first-run-other');
    expect(view(true, false, '#primo-avvio-altra')).toBe('first-run-other');
  });

  it('#primo-avvio only in development builds; the installed app reaches the first start anyway', () => {
    expect(view(true, false, '#primo-avvio')).toBe('first-run');
    expect(view(true, true, '#primo-avvio', FOLDER)).toBe('first-run');
    expect(view(false, false, '#primo-avvio')).toBe('version');
    expect(view(false, true, '#primo-avvio', FOLDER)).toBe('first-run');
  });

  it('in the app, an address of the frame is the return from the first start', () => {
    expect(view(false, true, '#/home', FOLDER)).toBe('shell');
    expect(view(false, true, '#/impostazioni', FOLDER)).toBe('shell');
    expect(view(true, true, '#/home', FOLDER)).toBe('shell');
  });

  it('in the installed app, the frame without a folder is the first start, never invented data', () => {
    expect(view(false, true, '#/home')).toBe('first-run');
    // Development builds keep the invented data inside the app.
    expect(view(true, true, '#/home')).toBe('shell');
  });

  it('in the app without an address of the frame: the first start, even with a saved folder', () => {
    expect(view(false, true, '', FOLDER)).toBe('first-run');
    expect(view(false, true, '')).toBe('first-run');
    expect(view(true, true, '', FOLDER)).toBe('first-run');
    expect(view(false, true, '#qualcosa', FOLDER)).toBe('first-run');
  });

  it('outside the app: the frame in development builds, the version otherwise', () => {
    expect(view(true, false, '#/home')).toBe('shell');
    expect(view(true, false, '')).toBe('version');
    expect(view(false, false, '#/home')).toBe('version');
    expect(view(false, false, '#/home', FOLDER)).toBe('version');
    expect(view(false, false, '')).toBe('version');
  });
});
