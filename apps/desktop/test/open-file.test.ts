import { describe, expect, it } from 'vitest';
import { hashBytes } from '@bollette/core';
import { NOT_FILED, NOT_OPENED, createOpener } from '../src/open-file';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
const PDF = new TextEncoder().encode('%PDF bolletta');

function setup() {
  const fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  fs.dirs.add(`${ROOT}/Esempio`);
  fs.put(`${ROOT}/Esempio/a.pdf`, PDF);
  const calls: unknown[] = [];
  const opener = (fail = false) =>
    createOpener((command, args) => {
      calls.push([command, args]);
      return fail
        ? Promise.reject({ code: 'path-forbidden', message: `${ROOT}/x` })
        : Promise.resolve(null);
    });
  return { store: new TauriStore(ROOT, fs), calls, opener };
}

describe('opening with the system app (plan 79)', () => {
  it('sends the absolute path of a path of the group', async () => {
    const { store, calls, opener } = setup();
    await expect(opener().open(store, 'Esempio/Da_smistare')).resolves.toEqual({
      ok: true,
      text: '',
    });
    expect(calls).toEqual([['open_path', { path: `${ROOT}/Esempio/Da_smistare` }]]);
  });

  it('says a refusal with a fixed sentence, never the path', async () => {
    const { store, opener } = setup();
    const out = await opener(true).open(store, 'Esempio/a.pdf');
    expect(out).toEqual({ ok: false, text: NOT_OPENED });
    expect(out.text).not.toContain('Esempio');
  });

  it('opens a filed PDF only if it is still the same file (R502)', async () => {
    const { store, calls, opener } = setup();
    const fileHash = await hashBytes(PDF);
    await expect(
      opener().openFiled(store, { path: 'Esempio/a.pdf', fileHash: 'altro' }),
    ).resolves.toEqual({ ok: false, text: NOT_FILED });
    await expect(
      opener().openFiled(store, { path: 'Esempio/manca.pdf', fileHash }),
    ).resolves.toEqual({ ok: false, text: NOT_FILED });
    expect(calls).toEqual([]);
    await expect(opener().openFiled(store, { path: 'Esempio/a.pdf', fileHash })).resolves.toEqual({
      ok: true,
      text: '',
    });
    expect(calls).toEqual([['open_path', { path: `${ROOT}/Esempio/a.pdf` }]]);
  });
});
