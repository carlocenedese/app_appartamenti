import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EXCEL_SHEETS, conguaglioExcelCommand } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { DEMO_TODAY, demoExcel } from '../../src/demo-data';
import { renderExcel } from '../../src/excel';
import { loadExcelPage, writeExcel } from '../../src/excel-data';
import { openTrialFolder } from '../../src/trial-folder';
import { infoText } from '../helpers/info';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;
const clock = (): string => '2026-12-09T10:11:12.345Z';

describe('«Excel» in English', () => {
  beforeEach(() => document.body.replaceChildren());

  it('names the two files, their state and their buttons', () => {
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    const outlet = document.createElement('main');
    document.body.append(outlet);
    const files = data.view.files.map((f, i) => ({ ...f, exists: i === 0 }));
    renderExcel(outlet, {
      kind: 'ready',
      view: { ...data.view, files },
      actions: { write: vi.fn(), open: vi.fn(), period: vi.fn(), toast: vi.fn(), reload: vi.fn() },
    });
    expect([...outlet.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Excel for the tenants',
      'File for the owners only',
    ]);
    expect(
      [...outlet.querySelectorAll('button:not(.info-button)')].map((b) => b.textContent),
    ).toEqual(['Open', 'Create again', 'Create']);
    expect(
      [...outlet.querySelectorAll('.excel-state')].map((p) => p.lastChild?.textContent),
    ).toEqual(['Created', 'Not created yet']);
    // The sheet names stay as they are in the file.
    expect(outlet.textContent).toContain(`Sheets: ${EXCEL_SHEETS.join(', ')}.`);
    expect(outlet.textContent).toContain('In Riservato_proprietari: never to the tenants.');
    // In the folder's «i» (choice 31).
    expect(outlet.textContent).toContain(
      'When it is made again, Robin keeps the one before in _app/excel_versioni.',
    );
    expect(infoText(outlet, 'About Excel')).toBe(
      'Two files for each period: one for the tenants, one for the owners only.\nCorrections are made in Robin: Robin does not read what is changed by hand in the Excel.',
    );
    const name = files[0]?.path.split('/').at(-1) ?? '';
    expect(infoText(outlet, `Folder of ${name}`)).toBe(
      `${files[0]?.path.slice(0, -name.length - 1) ?? ''}\nWhen it is made again, Robin keeps the one before in _app/excel_versioni.`,
    );
  });

  it('writes the same Excel as in Italian: Italian sheets, names and folders', async () => {
    const { store } = await openTrialFolder();
    const page = await loadExcelPage(store, { apartmentId: FLAT, today });
    if (page.status !== 'loaded') throw new Error(page.status);
    const [tenants] = page.view.files;
    const input = { apartmentId: FLAT, periodLabel: page.view.label, today };
    const done = await writeExcel({ store, clock }, { ...input, owners: false });
    expect(done).toEqual({ ok: true, text: `Excel saved in ${tenants?.path ?? ''}.` });
    expect(tenants?.path).toMatch(/\/Excel\/Conguaglio_[^/]+\.xlsx$/);
    const written = await store.readBytes(tenants?.path ?? '');
    // The core builds the file with no language: the bytes are the ones the command line writes.
    const core = (await conguaglioExcelCommand(store, input)).build();
    expect(written).toEqual(core.bytes);
    const text = new TextDecoder().decode(written);
    for (const sheet of EXCEL_SHEETS) expect(text).toContain(`name="${sheet}"`);
  });
});
