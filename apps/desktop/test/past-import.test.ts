// Plan 95: «Importa annualità conclusa» in Storico. Invented workbooks, apartments and tenants.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PastAnnualitaSchema, WORKSPACE_PATH, loadAll, recordPath } from '@bollette/core';
import type { StatementCell, YearMonth } from '@bollette/core';
import { renderHistory } from '../src/history';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { pastImportPanel } from '../src/past-import';
import {
  importPastFile,
  loadPastRows,
  missingText,
  pastImportText,
  readPastFile,
} from '../src/past-import-data';
import type { PastChoice, PastFile } from '../src/past-import-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';
import { infoText } from './helpers/info';

const s = (v: string): StatementCell => ({ t: 's', v });
const n = (v: string): StatementCell => ({ t: 'n', v });
const ym = (m: string) => m as YearMonth;
const TABLE = {
  v: 1,
  sheets: [
    {
      name: 'RegistroBollette 2022-2023',
      rows: [
        [
          s('Bolletta'),
          s('Tipo bolletta'),
          s('Importo'),
          s('Importo finale'),
          s('Periodo bolletta'),
        ],
        [s('F-1'), s('Gas'), n('90'), n('90.8'), s('Ott - Nov 2022')],
        [s('F-2'), s('Internet'), n('25'), _(), s('Set 2023')],
        [_(), s('Acqua'), s('n.a.')],
      ],
    },
    {
      name: 'Conguagli',
      rows: [
        [
          s('Inquilini'),
          s('Camera'),
          s('Quota forfettaria versata tot.'),
          s('Conguaglio da versare'),
        ],
        [s('Mario Prova'), s('Singola'), n('300'), n('-12.5')],
        [_(), _(), n('300')],
      ],
    },
    { name: 'Affitti Versati', rows: [] },
  ],
};
function _(): StatementCell {
  return null;
}

let store: TauriStore;
let ids: number;
const io = () => ({
  store,
  profileId: 'u-1',
  clock: () => '2026-12-10T09:00:00.000Z',
  newId: () => `id-${String(ids++)}`,
});
beforeEach(async () => {
  const fs = new MemoryFs();
  fs.dirs.add('/Gruppo');
  store = new TauriStore('/Gruppo', fs);
  ids = 0;
  await store.writeJsonAtomic(recordPath('apartment', 'apt-1'), {
    id: 'apt-1',
    v: 1,
    rev: 1,
    name: 'Appartamento Uno',
    locatore: 'user1',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  await store.writeJsonAtomic(recordPath('contract', 'c-1'), {
    id: 'c-1',
    v: 1,
    rev: 1,
    apartmentId: 'apt-1',
    type: '4+4',
    start: '2025-10',
    end: '2029-09',
    settlement: 'annuale',
  });
  document.body.replaceChildren();
});

const file = (): PastFile =>
  readPastFile('Lista bollette e conguagli_2023.xlsx', TABLE) as PastFile;
const choice = (more: Partial<PastChoice> = {}): PastChoice => ({
  label: '2022-23',
  from: ym('2022-10'),
  to: ym('2023-09'),
  leaveOut: { bills: new Set(), settlements: new Set([3]) },
  ...more,
});

describe('the old Excel read for the review (plan 95)', () => {
  it('reads the register and the settlements, and refuses a file with neither', () => {
    const read = file().read;
    expect(read.bills).toHaveLength(3);
    expect(read.settlements).toHaveLength(2);
    expect(read.proposal).toEqual({ label: '2022-23', from: '2022-10', to: '2023-09' });
    expect(
      readPastFile('x.xlsx', { v: 1, sheets: [{ name: 'Foglio1', rows: [] }] }),
    ).toBeUndefined();
    expect(readPastFile('x.xlsx', { v: 2 })).toBeUndefined();
  });

  it('shows each sheet, the proposal, the rows with what is missing, and sends the choice', async () => {
    const run = vi.fn((choice: PastChoice) =>
      Promise.resolve({ ok: true as const, text: `Fatto ${choice.label}.` }),
    );
    const panel = pastImportPanel(file(), { run, toast: vi.fn(), reload: vi.fn() }, vi.fn());
    document.body.append(panel);
    expect(panel.classList.contains('wide')).toBe(true);
    expect(infoText(panel, 'Informazioni su Importa annualità conclusa')).toBe(
      'Robin la tiene chiusa e in sola lettura: non entra in nessun conguaglio né calcolo, solo nello Storico e nel confronto dei consumi. Si annulla da Cronologia.',
    );
    const sheets = [...panel.querySelectorAll('.past-sheets li')].map((li) => li.textContent);
    expect(sheets).toEqual([
      'RegistroBollette 2022-2023: 3 bollette lette',
      'Conguagli: 2 righe di conguaglio lette',
      'Affitti Versati: non letto',
    ]);
    expect(panel.querySelector<HTMLInputElement>('#passata-nome')?.value).toBe('2022-23');
    // Where the name shows is in its «i» (UI audit B 5).
    expect(infoText(panel, 'Informazioni su Annualità')).toBe(
      'Il nome con cui compare nello Storico.',
    );
    expect(panel.querySelector('#passata-nome-aiuto')).toBeNull();
    // Each tick in a target of 32 px (UI audit B 33); amounts on the right (34).
    expect(
      [...panel.querySelectorAll('input[type="checkbox"]')].every(
        (t) => t.parentElement?.matches('label.check-target') === true,
      ),
    ).toBe(true);
    const numeric = (table: Element | undefined) =>
      [...(table?.querySelectorAll('thead th') ?? [])].map((th) => th.classList.contains('num'));
    const [bills, settlements] = [...panel.querySelectorAll('table')];
    expect(numeric(bills)).toEqual([false, false, false, false, true, true, false, false, false]);
    expect(numeric(settlements)).toEqual([false, false, false, false, false, true, true, true]);
    expect(
      bills?.querySelector('tbody tr td .amount')?.parentElement?.classList.contains('num'),
    ).toBe(true);
    expect(panel.querySelector<HTMLInputElement>('#passata-da')?.value).toBe('10/2022');
    expect(panel.querySelector<HTMLInputElement>('#passata-a')?.value).toBe('09/2023');
    const water = [...panel.querySelectorAll('tbody tr')][2];
    expect(water?.textContent).toContain('non letto');
    expect(water?.textContent).toContain('non nel file');
    // The row without a tenant is left out unless the person keeps it: «Tieni» unticked
    // (C-L9, R603).
    const ticks = [...panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(ticks.map((t) => t.checked)).toEqual([true, true, true, true, false]);
    ticks[1]?.click();
    panel.querySelector<HTMLFormElement>('form')?.requestSubmit();
    await Promise.resolve();
    expect(run).toHaveBeenCalledTimes(1);
    const sent = run.mock.calls[0]?.[0];
    expect(sent?.label).toBe('2022-23');
    expect([...(sent?.leaveOut.bills ?? [])]).toEqual([3]);
    expect([...(sent?.leaveOut.settlements ?? [])]).toEqual([3]);
  });

  it('C-L9 (R603): untouched, «Tieni» sends the rows left out as «Lascia fuori» did', async () => {
    const run = vi.fn((choice: PastChoice) =>
      Promise.resolve({ ok: true as const, text: `Fatto ${choice.label}.` }),
    );
    const panel = pastImportPanel(file(), { run, toast: vi.fn(), reload: vi.fn() }, vi.fn());
    document.body.append(panel);
    expect(panel.querySelector('thead th')?.textContent).toBe('Tieni');
    expect(panel.querySelector('tbody input')?.getAttribute('aria-label')).toMatch(
      /^Tieni la riga /,
    );
    panel.querySelector<HTMLFormElement>('form')?.requestSubmit();
    await Promise.resolve();
    // The payload of before the inverted tick (the row without a tenant pre-ticked «Lascia fuori»).
    const sent = run.mock.calls[0]?.[0];
    expect([[...(sent?.leaveOut.bills ?? [])], [...(sent?.leaveOut.settlements ?? [])]]).toEqual([
      [],
      [3],
    ]);
    // Ticked, a row Robin left out is kept (round 1, m10).
    const ticks = [...panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    ticks.at(-1)?.click();
    panel.querySelector<HTMLFormElement>('form')?.requestSubmit();
    await Promise.resolve();
    expect([...(run.mock.calls[1]?.[0].leaveOut.settlements ?? [])]).toEqual([]);
  });

  it('marks every field not read, shows negatives in red, leaves out a row of only an amount', () => {
    const odd = readPastFile('x.xlsx', {
      v: 1,
      sheets: [
        {
          name: 'R',
          rows: [
            [s('Tipo bolletta'), s('Importo'), s('Commissione banca'), s('Data scad.')],
            [s('Gas'), n('-4'), s('molta'), s('da vedere')],
            [_(), n('115')],
          ],
        },
      ],
    }) as PastFile;
    const panel = pastImportPanel(odd, { run: vi.fn(), toast: vi.fn(), reload: vi.fn() }, vi.fn());
    const heads = [...panel.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(heads).toContain('Scadenza');
    const [gas, total] = [...panel.querySelectorAll('tbody tr')];
    expect(gas?.querySelector('.amount.negative')?.textContent).toBe('- € 4,00');
    expect(gas?.textContent).toContain('non letto: commissione');
    const cells = [...(gas?.querySelectorAll('td.past-missing') ?? [])].map((c) => c.textContent);
    expect(cells).toContain('non letto');
    // A row with an amount and neither kind nor code is often a total: left out to start with.
    const ticks = [...panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(ticks.map((t) => t.checked)).toEqual([true, false]);
    expect(total?.textContent).toContain('€ 115,00');
  });

  it('asks the months when it read none, and refuses them backwards', async () => {
    const plain = readPastFile('x.xlsx', {
      v: 1,
      sheets: [
        {
          name: 'R',
          rows: [
            [s('Tipo bolletta'), s('Importo')],
            [s('Gas'), n('1')],
          ],
        },
      ],
    }) as PastFile;
    const run = vi.fn();
    const toast = vi.fn();
    const panel = pastImportPanel(plain, { run, toast, reload: vi.fn() }, vi.fn());
    document.body.append(panel);
    expect(panel.textContent).toContain('Robin non ha letto i mesi nel file');
    const set = (id: string, value: string) => {
      const input = panel.querySelector<HTMLInputElement>(id);
      if (input !== null) input.value = value;
    };
    set('#passata-nome', '2020');
    set('#passata-da', '12/2020');
    set('#passata-a', '01/2020');
    panel.querySelector<HTMLFormElement>('form')?.requestSubmit();
    await new Promise((r) => setTimeout(r, 0));
    expect(run).not.toHaveBeenCalled();
    // Said under the last month, as any error of a field (UI audit B 35).
    expect(toast).not.toHaveBeenCalled();
    expect(panel.querySelector('#passata-a-errore')?.textContent).toBe(
      'Il mese finale viene prima di quello iniziale.',
    );
    expect(panel.querySelector('#passata-a')?.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('the import and Storico (plan 95)', () => {
  it('imports the rows kept, says it with «Annulla», and Storico shows it read only', async () => {
    const outcome = await importPastFile(io(), 'apt-1', file(), choice());
    expect(outcome).toEqual({
      ok: true,
      text: 'Annualità importata: 3 bollette, 1 riga di conguaglio.',
      undo: ['id-0'],
    });
    const [record] = (await loadAll(store, 'pastAnnualita', PastAnnualitaSchema)).records;
    expect(record?.fileName).toBe('Lista bollette e conguagli_2023.xlsx');
    expect(record?.settlements).toEqual([
      { row: 2, tenant: 'Mario Prova', room: 'Singola', forfait: 30000, due: -1250 },
    ]);
    const rows = await loadPastRows(store, 'apt-1');
    expect(rows[0]?.missing).toBe(
      'Non nel file: l’importo in 1 bolletta, l’importo finale in 2 bollette, la data di emissione in tutte, i mesi in 1 bolletta.',
    );
    const outlet = document.createElement('div');
    document.body.append(outlet);
    renderHistory(outlet, { kind: 'ready', apartmentId: 'apt-1', rows: [], past: rows });
    const section = outlet.querySelector('.past-annualita');
    expect(section?.querySelector('h2')?.textContent).toBe('Annualità importate');
    const cells = [...(section?.querySelectorAll('tbody td') ?? [])].map((c) => c.textContent);
    expect(cells).toEqual(['3', '€ 115,00', '€ 90,80', '€ 300,00', '€ 0,00', '- € 12,50']);
    expect(section?.querySelector('tbody th')?.textContent).toContain('importata');
    // Cronologia offers «Annulla», and it takes the annualità away.
    const [operation] = await recentOperations(store, 5);
    expect(operation?.undoable).toBe(true);
    const who = { profileId: 'u-1', clock: io().clock, newId: io().newId };
    expect(await undoAutomatic(store, 'id-0', who)).toBe('undone-record');
    expect(await loadPastRows(store, 'apt-1')).toEqual([]);
  });

  it('says each refusal in Italian', async () => {
    expect((await importPastFile(io(), 'apt-1', file(), choice({ to: ym('2025-12') }))).text).toBe(
      'Questi mesi sono già nei periodi che Robin gestisce (2025-26): scegli mesi che finiscono prima.',
    );
    await importPastFile(io(), 'apt-1', file(), choice());
    // The water row has no code, issue date nor months: never taken for one imported before.
    const told = choice({ leaveOut: { bills: new Set([4]), settlements: new Set([3]) } });
    expect((await importPastFile(io(), 'apt-1', file(), told)).text).toBe(
      'Queste righe sono già tutte importate: niente di nuovo.',
    );
    const leaveAll = { bills: new Set([2, 3, 4]), settlements: new Set([2, 3]) };
    expect((await importPastFile(io(), 'apt-1', file(), choice({ leaveOut: leaveAll }))).text).toBe(
      'Non resta nessuna riga da importare.',
    );
    expect((await importPastFile(io(), 'apt-9', file(), choice())).ok).toBe(false);
    await store.writeJsonAtomic(WORKSPACE_PATH, { schemaVersion: 999 });
    expect((await importPastFile(io(), 'apt-1', file(), choice({ label: 'altra' }))).text).toBe(
      'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    );
    expect(pastImportText({ status: 'refused', reason: 'invalid' }).text).toBe(
      'Controlla il nome e i mesi dell’annualità.',
    );
    expect(pastImportText({ status: 'refused', reason: 'inconsistent-store' }).ok).toBe(false);
    expect(pastImportText({ status: 'refused', reason: 'contracts' }).text).toBe(
      'Prima vanno controllati i contratti dell’appartamento: Robin non sa quali mesi gestisce.',
    );
    expect(
      pastImportText({
        status: 'imported',
        operationId: 'o',
        recordId: 'r',
        bills: 1,
        settlements: 0,
        skipped: 2,
      }).text,
    ).toBe(
      'Annualità importata: 1 bolletta, 0 righe di conguaglio. 2 righe erano già importate e sono state lasciate fuori.',
    );
  });

  it('says what the file lacks, and the button opens the panel in its place', () => {
    expect(
      missingText({
        bills: 2,
        amount: 0 as never,
        finalAmount: 0 as never,
        missing: { issueDate: 2 },
      }),
    ).toBe('Non nel file: la data di emissione in tutte, nessun foglio Conguagli.');
    const outlet = document.createElement('div');
    document.body.append(outlet);
    const importPast = vi.fn((slot: HTMLElement) => slot.append(document.createElement('section')));
    renderHistory(outlet, { kind: 'ready', apartmentId: 'apt-1', rows: [], importPast });
    const open = [...outlet.querySelectorAll('button')].find(
      (b) => b.textContent === 'Importa annualità conclusa',
    );
    open?.click();
    open?.click();
    expect(importPast).toHaveBeenCalledTimes(1);
    expect(outlet.querySelector('.past-annualita')).toBeNull();
    // A Storico that cannot compute its settlements still imports and shows what was imported.
    const summary = { bills: 1, amount: 100 as never, finalAmount: 100 as never, missing: {} };
    const past = [
      {
        id: 'p',
        label: '2020',
        from: ym('2020-01'),
        to: ym('2020-12'),
        summary,
        bills: [],
        byCategory: [],
      },
    ];
    renderHistory(outlet, { kind: 'not-computable', past, importPast });
    expect(outlet.textContent).toContain('I conguagli non si possono calcolare');
    expect(outlet.querySelector('.past-annualita tbody th')?.textContent).toContain('importata');
    expect(outlet.querySelector('button:not(.info-button)')?.textContent).toBe(
      'Importa annualità conclusa',
    );
  });
});
