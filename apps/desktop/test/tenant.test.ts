import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OlderFormatError, formatEuro } from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { demoTenant } from '../src/demo-data';
import { forgetChosenTabs, renderTenant } from '../src/tenant';
import type { FileFixActions } from '../src/tenant';
import type { FormLine } from '../src/folder-files-data';
import type { TenantPage } from '../src/tenant-data';
import type { RentPayment } from '../src/payment-data';
import { infoText } from './helpers/info';

let outlet: HTMLElement;
beforeEach(() => {
  forgetChosenTabs();
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const page = (tenantId: string): TenantPage => {
  const data = demoTenant('demo-1', tenantId);
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.page;
};
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('renderTenant', () => {
  it('shows the way back, who the tenant is and what goes back at the exit', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t4') });
    const crumbs = outlet.querySelector('nav.breadcrumbs');
    expect(crumbs?.getAttribute('aria-label')).toBe('Percorso');
    expect([...(crumbs?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'))).toEqual([
      '#/appartamenti',
      '#/appartamenti/demo-1/affitti',
      '#/appartamenti/demo-1/inquilini',
    ]);
    expect(crumbs?.querySelector('[aria-current="page"]')?.textContent).toBe('Anna V.');
    expect(outlet.querySelector('h1')?.textContent).toBe('Anna V.');
    expect(texts('.tenant-title .status')).toEqual(['In uscita il 31/12/2026']);
    expect(outlet.querySelector('.tenant-title .sign-soon')).not.toBeNull();
    expect(texts('.tenant-head-text .muted').map((t) => t.replace(/\u00a0/g, ' '))).toEqual([
      'Camera 4 · Via dei Tigli 4 · da ottobre 2025 · affitto € 450,00 + forfait € 30,00',
    ]);
    const exit = outlet.querySelector('.tenant-exit');
    expect(exit?.querySelector('.figure-label')?.textContent).toBe("All'uscita, il 31/12/2026");
    expect(exit?.querySelector('.figure-value')?.textContent).toBe(
      formatEuro(page('t4').exitTotal ?? (0 as Cents)),
    );
    expect(exit?.textContent).toContain(
      'da bonificare ad Anna V., secondo il prospetto della caparra a oggi.',
    );
    // The way to add deductions is the statement's own (audit A17).
    expect(exit?.textContent).not.toContain('Altre trattenute');
    // Owed by the tenant: said, with the figure without its sign.
    renderTenant(outlet, { kind: 'ready', page: { ...page('t4'), exitTotal: -1250 as Cents } });
    expect(outlet.querySelector('.tenant-exit .figure-value')?.textContent).toBe('€ 12,50');
    expect(outlet.querySelector('.tenant-exit')?.textContent).toContain('da ricevere da Anna V.');
  });

  it('has «Modifica» only with a folder to write to (plan 72)', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t4') });
    expect(outlet.querySelector('.tenant-head .icon-action')).toBeNull();
    const onEdit = vi.fn();
    renderTenant(outlet, { kind: 'ready', page: page('t4'), onEdit });
    // The pencil, as for an apartment (R602).
    const edit = outlet.querySelector<HTMLButtonElement>('.tenant-head .icon-action');
    expect(edit?.querySelector('.icon-pencil')).not.toBeNull();
    expect(edit?.getAttribute('aria-label')).toBe('Modifica Anna V.');
    edit?.click();
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it('shows the folder of the stay, or makes it, and opens the form of the deposit (plan 73)', async () => {
    const folder = {
      make: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Cartella pronta.' })),
      prepare: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
    };
    renderTenant(outlet, { kind: 'ready', page: page('t4'), folder });
    const card = outlet.querySelector('.tenant-folder');
    expect(card?.querySelector('h2')?.textContent).toBe('Cartella e moduli');
    expect(card?.textContent).toContain('Robin non ha ancora creato la cartella');
    const make = [...(card?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent === 'Crea la cartella',
    );
    make?.click();
    expect(make?.disabled).toBe(true);
    await vi.waitFor(() => expect(folder.reload).toHaveBeenCalled());
    expect(folder.toast).toHaveBeenCalledWith('Cartella pronta.');
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, path: 'Casa/2026-27/Inquilini/Anna' },
    });
    expect(outlet.querySelector('.tenant-folder code')?.textContent).toBe(
      'Casa/2026-27/Inquilini/Anna',
    );
    [...outlet.querySelectorAll<HTMLButtonElement>('.tenant-folder button')]
      .find((b) => b.textContent === 'Prepara il modulo caparra')
      ?.click();
    expect(folder.prepare).toHaveBeenCalledOnce();
    renderTenant(outlet, { kind: 'ready', page: page('t4') });
    expect(outlet.querySelector('.tenant-folder')).toBeNull();
  });

  const folderBase = () => ({
    path: 'Casa/2026-27/Inquilini/Anna',
    make: vi.fn(),
    prepare: vi.fn(),
    toast: vi.fn(),
    reload: vi.fn(),
  });
  const FORM = {
    kind: 'conferma-cauzione' as const,
    file: '20261103_Anna__cauzione_conferma.docx',
    on: '2026-11-03' as ISODate,
    needsSignature: true,
  };

  it('has one row per form, with its own «Firmato ricevuto» (plan 76)', async () => {
    const markSigned = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Segnato.' }));
    const folder = { ...folderBase(), markSigned };
    const render = (forms: FormLine[]) =>
      renderTenant(outlet, { kind: 'ready', page: page('t4'), folder: { ...folder, forms } });
    const rows = () => [...outlet.querySelectorAll('.tenant-docs li')].map((li) => li.textContent);
    const price = {
      kind: 'aumento-prezzi' as const,
      file: '20261201_Anna__aumento_prezzi.pdf',
      on: '2026-12-01' as ISODate,
      needsSignature: false,
    };
    render([FORM, price]);
    expect(rows()).toEqual([
      'Cauzione o conferma: 20261103_Anna__cauzione_conferma.docxFirmato: manca Firmato ricevuto',
      'Comunicazione aumento prezzi: 20261201_Anna__aumento_prezzi.pdf',
    ]);
    const boxes = outlet.querySelectorAll<HTMLInputElement>('.tenant-docs input[type=checkbox]');
    expect(boxes).toHaveLength(1);
    boxes[0]?.click();
    await vi.waitFor(() => expect(folder.reload).toHaveBeenCalled());
    expect(markSigned).toHaveBeenCalledWith('conferma-cauzione', true);
    render([{ ...FORM, signedOn: '2026-11-20' as ISODate }]);
    expect(rows()[0]).toContain('Firmato: sì (ricevuto il 20/11/2026)');
    expect(outlet.querySelector<HTMLInputElement>('.tenant-docs input')?.checked).toBe(true);
    render([{ ...FORM, signedFile: 'Caparra firmato.pdf' }]);
    expect(rows()[0]).toContain('Firmato: sì (Caparra firmato.pdf)');
    expect(outlet.querySelector('.tenant-docs input')).toBeNull();
    const refused = vi.fn(() => Promise.resolve({ ok: false as const, text: 'No.' }));
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, forms: [FORM], markSigned: refused },
    });
    const again = outlet.querySelector<HTMLInputElement>('.tenant-docs input');
    again?.click();
    await vi.waitFor(() => expect(folder.toast).toHaveBeenCalledWith('No.'));
    expect(again?.checked).toBe(false);
  });

  it('says when the folder cannot be read, not that it has no form (I6)', () => {
    const docs = (over: object) => {
      renderTenant(outlet, {
        kind: 'ready',
        page: page('t4'),
        folder: { ...folderBase(), forms: [], ...over },
      });
      return outlet.querySelector('.tenant-docs')?.textContent;
    };
    expect(docs({ unreachable: true })).toBe(
      'La cartella ora non si legge: forse è stata spostata o rinominata, oppure Dropbox non è raggiungibile.',
    );
    expect(docs({})).toBe('Nessun modulo nella cartella.');
  });

  const files = (over: Partial<FileFixActions> = {}): FileFixActions => ({
    names: ['scansione 12.pdf'],
    suggest: vi.fn(() =>
      Promise.resolve({
        readable: true,
        suggestions: [
          {
            label: 'È «Conferma cauzione» firmato',
            name: '20261103_Anna__cauzione_conferma_firmato.pdf',
          },
          {
            label: 'È «Conferma cauzione» (da firmare)',
            name: '20261103_Anna__cauzione_conferma.pdf',
          },
        ],
      }),
    ),
    rename: vi.fn(() => Promise.resolve({ ok: true as const, text: 'File rinominato.' })),
    dismiss: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Fatto.' })),
    ...over,
  });
  const renderFiles = (f: FileFixActions) => {
    const folder = { ...folderBase(), forms: [FORM], files: f };
    renderTenant(outlet, { kind: 'ready', page: page('t4'), folder });
    return folder;
  };

  it('shows «File da sistemare» with reading state, then the choices (plan 76)', async () => {
    const f = files();
    renderFiles(f);
    const box = outlet.querySelector('.tenant-files-fix');
    expect(box?.textContent).toContain('File da sistemare');
    expect(box?.textContent).toContain('scansione 12.pdf');
    expect(box?.textContent).toContain('Sto leggendo il file…');
    await vi.waitFor(() => expect(box?.querySelectorAll('input[type=radio]')).toHaveLength(3));
    const labels = [...(box?.querySelectorAll('label') ?? [])].map((l) => l.textContent?.trim());
    expect(labels).toEqual([
      'È «Conferma cauzione» firmato',
      'È «Conferma cauzione» (da firmare)',
      'Non è un modulo',
    ]);
    expect(box?.textContent).not.toContain('Sto leggendo');
    expect(box?.textContent).toContain(
      'Nome giusto: AAAAMMGG_Nome__modulo.pdf, e _firmato alla fine per la copia firmata. Moduli: promessa, subentro, cauzione_conferma, impegno_canone, aumento_prezzi, conferma_disdetta, restituzione.',
    );
  });

  it('gives the naming rules once, behind the «i» of «File da sistemare» (audit A1)', async () => {
    renderFiles(files({ names: ['scansione 12.pdf', 'scansione 13.pdf'] }));
    const box = outlet.querySelector('.tenant-files-fix');
    await vi.waitFor(() => expect(box?.querySelectorAll('input[type=radio]')).toHaveLength(6));
    expect(box?.textContent?.split('Nome giusto:')).toHaveLength(2);
    expect(box?.querySelector('.title-info [role=tooltip]')?.textContent).toContain('Nome giusto:');
    expect(box?.querySelector('.tenant-file-fix')?.textContent).not.toContain('Nome giusto:');
  });

  it('«Rinomina» calls the action with the chosen name, then toasts and reloads', async () => {
    const f = files();
    const folder = renderFiles(f);
    const radios = await vi.waitFor(() => {
      const r = outlet.querySelectorAll<HTMLInputElement>('.tenant-files-fix input[type=radio]');
      expect(r).toHaveLength(3);
      return r;
    });
    radios[1]?.click();
    const go = outlet.querySelector<HTMLButtonElement>('.tenant-file-fix button');
    expect(go?.textContent).toBe('Rinomina');
    go?.click();
    await vi.waitFor(() => expect(folder.reload).toHaveBeenCalled());
    expect(f.rename).toHaveBeenCalledWith(
      'scansione 12.pdf',
      '20261103_Anna__cauzione_conferma.pdf',
    );
    expect(folder.toast).toHaveBeenCalledWith('File rinominato.');
  });

  it('«Non è un modulo» is confirmed with «Conferma» and dismisses the file', async () => {
    const f = files();
    const folder = renderFiles(f);
    await vi.waitFor(() =>
      expect(outlet.querySelectorAll('.tenant-files-fix input[type=radio]')).toHaveLength(3),
    );
    const radios = outlet.querySelectorAll<HTMLInputElement>('.tenant-files-fix input[type=radio]');
    radios[2]?.click();
    const go = outlet.querySelector<HTMLButtonElement>('.tenant-file-fix button');
    expect(go?.textContent).toBe('Conferma');
    go?.click();
    await vi.waitFor(() => expect(folder.reload).toHaveBeenCalled());
    expect(f.dismiss).toHaveBeenCalledWith('scansione 12.pdf');
    expect(f.rename).not.toHaveBeenCalled();
  });

  it('«È la ricevuta di registrazione» dismisses the file and NAMING ends with _archivio (plan 77)', async () => {
    const f = files({
      suggest: vi.fn(() =>
        Promise.resolve({
          readable: true,
          suggestions: [{ label: 'È la ricevuta di registrazione', dismiss: true as const }],
        }),
      ),
    });
    const folder = renderFiles(f);
    const radios = await vi.waitFor(() => {
      const r = outlet.querySelectorAll<HTMLInputElement>('.tenant-files-fix input[type=radio]');
      expect(r).toHaveLength(2);
      return r;
    });
    expect(outlet.querySelector('.tenant-files-fix')?.textContent).toContain(
      'Per conservare un file senza che Robin lo legga: _archivio alla fine del nome.',
    );
    radios[0]?.click();
    const go = outlet.querySelector<HTMLButtonElement>('.tenant-file-fix button');
    expect(go?.textContent).toBe('Conferma');
    go?.click();
    await vi.waitFor(() => expect(folder.reload).toHaveBeenCalled());
    expect(f.dismiss).toHaveBeenCalledWith('scansione 12.pdf');
  });

  it('keeps the card and the file on a refused rename', async () => {
    const f = files({
      rename: vi.fn(() => Promise.resolve({ ok: false as const, text: 'Già c’è.' })),
    });
    const folder = renderFiles(f);
    await vi.waitFor(() =>
      expect(outlet.querySelectorAll('.tenant-files-fix input[type=radio]')).toHaveLength(3),
    );
    outlet.querySelector<HTMLInputElement>('.tenant-files-fix input[type=radio]')?.click();
    const go = outlet.querySelector<HTMLButtonElement>('.tenant-file-fix button');
    go?.click();
    await vi.waitFor(() => expect(folder.toast).toHaveBeenCalledWith('Già c’è.'));
    expect(folder.reload).not.toHaveBeenCalled();
    expect(go?.disabled).toBe(false);
  });

  it('ticks nothing at first: the button waits for a choice', async () => {
    renderFiles(files());
    const box = outlet.querySelector('.tenant-files-fix');
    await vi.waitFor(() => expect(box?.querySelectorAll('input[type=radio]')).toHaveLength(3));
    const radios = [...(box?.querySelectorAll<HTMLInputElement>('input[type=radio]') ?? [])];
    const go = box?.querySelector<HTMLButtonElement>('.tenant-file-fix button');
    expect(radios.some((r) => r.checked)).toBe(false);
    expect(go?.disabled).toBe(true);
    radios[0]?.click();
    expect(go?.disabled).toBe(false);
  });

  it('readable with no suggestion: only «Non è un modulo», nothing ticked', async () => {
    renderFiles(
      files({ suggest: vi.fn(() => Promise.resolve({ readable: true, suggestions: [] })) }),
    );
    const box = outlet.querySelector('.tenant-files-fix');
    await vi.waitFor(() => expect(box?.querySelectorAll('input[type=radio]')).toHaveLength(1));
    const radio = box?.querySelector<HTMLInputElement>('input[type=radio]');
    expect(box?.textContent).toContain('Nome giusto:');
    expect(box?.textContent).not.toContain('non è riuscito');
    expect(radio?.checked).toBe(false);
    expect(box?.querySelector<HTMLButtonElement>('.tenant-file-fix button')?.disabled).toBe(true);
  });

  it('says it could not read the file, with only the instructions and «Non è un modulo»', async () => {
    const f = files({
      suggest: vi.fn(() =>
        Promise.resolve({
          readable: false,
          suggestions: [{ label: 'È «Conferma cauzione»', name: 'x.pdf' }],
        }),
      ),
    });
    renderFiles(f);
    const box = outlet.querySelector('.tenant-files-fix');
    await vi.waitFor(() =>
      expect(box?.textContent).toContain('Robin non è riuscito a leggere il file.'),
    );
    expect(box?.querySelectorAll('input[type=radio]')).toHaveLength(1);
    expect(box?.textContent).toContain('Non è un modulo');
    expect(box?.textContent).toContain('Nome giusto:');
    expect(box?.textContent).not.toContain('È «Conferma cauzione»');
    expect(box?.querySelector<HTMLInputElement>('input[type=radio]')?.checked).toBe(false);
    const go = box?.querySelector<HTMLButtonElement>('.tenant-file-fix button');
    expect(go?.disabled).toBe(true);
    box?.querySelector<HTMLInputElement>('input[type=radio]')?.click();
    expect(go?.disabled).toBe(false);
  });

  it('treats a rejected suggestion read as a failed read', async () => {
    renderFiles(files({ suggest: vi.fn(() => Promise.reject(new Error('x'))) }));
    await vi.waitFor(() =>
      expect(outlet.querySelector('.tenant-files-fix')?.textContent).toContain(
        'Robin non è riuscito a leggere il file.',
      ),
    );
  });

  it("shows a folder of old data in the owners' folders, never asking for a rent folder (plan 94)", () => {
    const OLD = 'Casa [user1]/04.Affitti e contratti/2026-2027/Inquilini/Anna';
    const folder = { make: vi.fn(), prepare: vi.fn(), toast: vi.fn(), reload: vi.fn() };
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, ownersPath: OLD },
    });
    const card = outlet.querySelector('.tenant-folder');
    expect(card?.querySelector('code')?.textContent).toBe(OLD);
    expect(card?.textContent).toContain('Robin non la legge più');
    expect(card?.querySelector('select')).toBeNull();
    expect(texts('.tenant-folder button')).toContain('Crea la cartella');
    renderTenant(outlet, { kind: 'ready', page: page('t4'), folder });
    expect(outlet.querySelector('.tenant-folder')?.textContent).toContain(
      'Robin non ha ancora creato la cartella di questa presenza.',
    );
  });

  it('«Crea la cartella» refused by an older data format says to update the data (review)', async () => {
    const toast = vi.fn();
    const folder = {
      make: vi.fn(() => Promise.reject(new OlderFormatError())),
      prepare: vi.fn(),
      toast,
      reload: vi.fn(),
    };
    renderTenant(outlet, { kind: 'ready', page: page('t4'), folder });
    [...outlet.querySelectorAll<HTMLButtonElement>('.tenant-folder button')]
      .find((b) => b.textContent === 'Crea la cartella')
      ?.click();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        'La cartella è in sola lettura: premi «Aggiorna i dati» nell’avviso in alto, poi riprova.',
      ),
    );
  });

  it('draws a row of twelve months for each year, each with its sign and its day', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t4') });
    expect(outlet.querySelector('.tenant-months h2')?.textContent).toBe('Mesi di Anna V.');
    expect(texts('.tenant-year-label .list-title-plain')).toEqual(['2025-26', '2026-27']);
    expect(texts('.tenant-year-label .list-detail')).toEqual([
      '€ 480,00 al mese',
      '€ 480,00 al mese',
    ]);
    const second = [...outlet.querySelectorAll('.month-tiles')][1];
    expect(second?.getAttribute('aria-label')).toBe("Mesi dell'annualità 2026-27");
    const tiles = [...(second?.querySelectorAll('li') ?? [])];
    expect(tiles).toHaveLength(12);
    const tell = (li: Element | undefined) => [
      li?.querySelector('.month-name')?.textContent,
      li?.querySelector('[role=img]')?.getAttribute('aria-label'),
      li?.querySelector('.month-detail')?.textContent,
    ];
    expect(tell(tiles[0])).toEqual(['ott', 'Incassato', '03/10']);
    // Not due yet is «—», as in «Affitti» (signs.ts).
    expect(tell(tiles[2])).toEqual(['dic', 'Non ancora dovuto', '']);
    expect(tiles[2]?.querySelector('[role=img]')?.className).toBe('dash');
    // Who takes the room: the first name in the tile, the whole name on hover.
    expect(tell(tiles[3])).toEqual(['gen', "Dopo l'uscita", 'Chiara']);
    expect(tiles[3]?.querySelector('.month-detail')?.getAttribute('title')).toBe('Chiara M.');
    // The signs have no word beside them: their legend in the «i» of the title (R548), one entry
    // a shape; nothing in view under the months.
    expect(outlet.querySelector('.tenant-months .rent-legend')).toBeNull();
    const title = outlet.querySelector('.tenant-months .title-info');
    expect(title?.querySelector('h2')?.textContent).toBe('Mesi di Anna V.');
    expect(title?.querySelector('.info-button')?.getAttribute('aria-label')).toBe(
      'Legenda dei mesi',
    );
    const legend = [...(title?.querySelectorAll('#tenant-months-legend .legend-item') ?? [])];
    expect(legend.map((li) => li.textContent)).toEqual([
      'Incassato',
      'Parziale',
      'Non incassato',
      'Da verificare',
      "—Non ancora dovuto · Dopo l'uscita · Non presente",
    ]);
  });

  it('lists the settlements with the legend of their states and a link to each', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t2') });
    expect(outlet.querySelector('.tenant-exit')).toBeNull();
    expect(outlet.querySelector('.tenant-title .status')).toBeNull();
    const rows = [...outlet.querySelectorAll('.tenant-settlements tbody tr')];
    expect(rows.map((r) => r.querySelector('th')?.textContent)).toEqual([
      '2025-26inviato il 15/10/2026',
      '2026-27calcolo provvisorio',
    ]);
    expect(rows[0]?.querySelector('a')?.getAttribute('href')).toBe(
      '#/appartamenti/demo-1/conguaglio/2025-26',
    );
    expect([...(rows[0]?.querySelectorAll('td') ?? [])].map((td) => td.textContent)).toEqual([
      '€ 42,15',
      '€ 20,00',
      '€ 22,15',
      '',
    ]);
    expect(rows.map((r) => r.querySelector('[role=img]')?.getAttribute('aria-label'))).toEqual([
      'Parziale',
      'Provvisorio',
    ]);
    const shapes = [...outlet.querySelectorAll('#tenant-legend .legend-item > *:first-child')].map(
      (s) => s.className,
    );
    expect(new Set(shapes).size).toBe(shapes.length);
    expect(outlet.querySelector('#tenant-legend')?.textContent).toContain('Provvisorio');
    // #68: the state of a settlement still to be collected says «Da incassare».
    expect(outlet.querySelector('#tenant-legend')?.textContent).toContain('Da incassare');
    expect(outlet.querySelector('#tenant-legend')?.textContent).not.toContain('Da pagare');
    expect(outlet.querySelector('.tenant-settlements')?.getAttribute('aria-labelledby')).toBe(
      'conguagli-inquilino',
    );
  });

  it('says a period that cannot be computed, with the way to it', () => {
    renderTenant(outlet, {
      kind: 'ready',
      page: { ...page('t2'), settlements: [], uncomputed: ['2025-26'] },
    });
    const row = outlet.querySelector('.tenant-settlements tbody tr');
    expect(row?.querySelector('th')?.textContent).toBe('2025-26non si può calcolare ora');
    expect(row?.querySelector('a')?.getAttribute('href')).toBe(
      '#/appartamenti/demo-1/conguaglio/2025-26',
    );
  });

  it('says who has left and who came with a takeover', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t7') });
    expect(texts('.tenant-title .status')).toEqual(['Uscito il 30/11/2025']);
    renderTenant(outlet, { kind: 'ready', page: page('t3') });
    expect(texts('.tenant-title .status')).toEqual(['Cessionario']);
    renderTenant(outlet, { kind: 'ready', page: { ...page('t3'), situation: 'arrivo' } });
    expect(texts('.tenant-title .status')).toEqual(['In arrivo']);
    expect(outlet.querySelector('.tenant-title .sign-soon')).not.toBeNull();
  });

  it('says which movements may be the tenant’s, with the way to them (plan 82, #23)', () => {
    renderTenant(outlet, {
      kind: 'ready',
      page: {
        ...page('t2'),
        reminder: {
          months: [],
          proposals: [
            { transactionId: 'tx-1', date: '2026-11-05' as ISODate, amount: 96000 as Cents },
            {
              transactionId: 'tx-2',
              date: '2026-11-06' as ISODate,
              amount: 48000 as Cents,
              others: true,
            },
          ],
        },
      },
    });
    const notice = outlet.querySelector('.tenant-maybe');
    const items = [...(notice?.querySelectorAll('li') ?? [])].map((li) => li.textContent);
    expect(items[0]).toMatch(
      /^Un bonifico di € 960,00 del 05\/11\/2026 potrebbe essere di Sofia B\.$/,
    );
    expect(items[1]).toMatch(
      /^Un bonifico di € 480,00 del 06\/11\/2026 potrebbe essere di Sofia B\. o di un altro inquilino\.$/,
    );
    expect(notice?.querySelector('a')?.getAttribute('href')).toBe('#/movimenti');
    expect(texts('button').includes('Prepara messaggio')).toBe(false);
  });

  it('«Prepara messaggio» shows the reminder to copy, nothing is sent (plan 82, #22)', async () => {
    const copy = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Testo copiato.' }));
    const toast = vi.fn();
    renderTenant(outlet, {
      kind: 'ready',
      page: {
        ...page('t2'),
        reminder: {
          months: [
            { month: '2026-10' as YearMonth, amount: 48000 as Cents },
            { month: '2026-11' as YearMonth, amount: 48000 as Cents },
          ],
          proposals: [],
        },
      },
      reminder: { copy, toast },
    });
    // In the months it is about, as a secondary action (audit A14).
    const open = [...outlet.querySelectorAll('.tenant-months button')].find(
      (b) => b.textContent === 'Prepara messaggio',
    ) as HTMLButtonElement | undefined;
    expect(open?.className).toBe('btn btn-secondary');
    expect(outlet.querySelector('.tenant-head button.btn-small')).toBeNull();
    open?.click();
    const panel = outlet.querySelector('.tenant-reminder');
    expect(panel?.getAttribute('role')).toBe('dialog');
    // Inline: no «×» (choice 9, R601); «Chiudi» before the action, what Robin does in the «i».
    expect(panel?.querySelector('.settle-head button[aria-label="Chiudi"]')).toBeNull();
    expect(
      [...(panel?.querySelectorAll('.deposit-actions button') ?? [])].map((b) => b.textContent),
    ).toEqual(['Chiudi', 'Copia il testo']);
    expect(panel?.querySelector(':scope > p.muted')).toBeNull();
    expect(infoText(panel ?? outlet, 'Informazioni su Sollecito · affitti non incassati')).toBe(
      'Robin prepara solo il testo: l’invio lo fai tu.',
    );
    const text = panel?.querySelector('textarea')?.value ?? '';
    expect(text).toContain('ottobre 2026 (€ 480,00) e novembre 2026 (€ 480,00)');
    expect(text).toContain('in tutto € 960,00');
    expect(panel?.textContent).toContain('l’invio lo fai tu');
    const copyButton = [...(panel?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent === 'Copia il testo',
    );
    copyButton?.click();
    expect(copy).toHaveBeenCalledWith(text);
    // Said in a message, as everywhere else; the button keeps its word (L-3).
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Testo copiato.'));
    expect(copyButton?.textContent).toBe('Copia il testo');
    [...(panel?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Chiudi')?.click();
    expect(outlet.querySelector('.tenant-reminder')).toBeNull();
    expect(document.activeElement).toBe(open);
  });

  it('has the tabs Pagamenti, Documenti, Note and Dati, and keeps the one chosen (plan 82, #19)', () => {
    const t = {
      ...page('t2'),
      notes: [{ text: 'Chiede la ricevuta.', by: 'user1', at: '2026-11-03T10:00:00.000Z' }],
      language: 'en' as const,
      card: { birthPlace: 'Città di prova' },
    };
    renderTenant(outlet, { kind: 'ready', page: t });
    const tabs = [...outlet.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    expect(tabs.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      'Pagamenti',
      'Documenti',
      'Note 1',
      'Dati',
    ]);
    expect(tabs.map((b) => b.className)).toEqual(['', '', '', '']);
    expect(tabs.map((b) => b.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
    const shown = () =>
      [...outlet.querySelectorAll<HTMLElement>('[role=tabpanel]')]
        .filter((p) => !p.hidden)
        .map((p) => p.getAttribute('aria-labelledby'));
    expect(shown()).toEqual(['scheda-pagamenti']);
    tabs[2]?.click();
    expect(shown()).toEqual(['scheda-note']);
    expect(document.activeElement).toBe(tabs[2]);
    const notes = outlet.querySelector('[aria-labelledby=scheda-note]');
    expect(notes?.textContent).toContain('Chiede la ricevuta.');
    expect(notes?.textContent).toContain('user1 · 03/11/2026');
    // Drawn again (a reload): the tab chosen stays.
    renderTenant(outlet, { kind: 'ready', page: t });
    expect(shown()).toEqual(['scheda-note']);
    [...outlet.querySelectorAll<HTMLButtonElement>('[role=tab]')][3]?.click();
    const data = outlet.querySelector('[aria-labelledby=scheda-dati]');
    expect(data?.textContent).toContain('Lingua dei moduliInglese');
    expect(data?.textContent).toContain('Luogo di nascitaCittà di prova');
    // «Modifica» is in the head already (audit A17).
    expect(data?.textContent).not.toContain('Si cambiano');
    // Arrow keys move along the tabs.
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(shown()).toEqual(['scheda-pagamenti']);
  });

  it('«Vedi il prospetto» opens Pagamenti and goes to the statement', () => {
    const statement = {
      state: 'computed' as const,
      lines: [{ label: 'Caparra', amount: 90000 as Cents }],
      total: 90000 as Cents,
      toCheck: [],
      waiting: 0,
      missing: [],
    };
    const takeover = {
      data: { statement },
      actions: {
        register: vi.fn(),
        check: vi.fn(),
        statement: vi.fn(),
        keepDeposit: vi.fn(),
        today: '2026-12-02' as ISODate,
        toast: vi.fn(),
        reload: vi.fn(),
      },
    };
    renderTenant(outlet, { kind: 'ready', page: page('t4'), takeover });
    // The figure is in the statement only (choice 6): the box says where it is.
    const exit = outlet.querySelector('.tenant-exit');
    expect(exit?.querySelector('.figure-label')?.textContent).toBe("All'uscita, il 31/12/2026");
    expect(exit?.querySelector('.figure-value')).toBeNull();
    // No direction: deductions added in the statement may turn it (R602 round 1).
    expect(exit?.querySelector('.list-detail')?.textContent).toBe(
      'Il saldo è nel prospetto della caparra.',
    );
    // A statement refused draws no total: the box keeps the figure (R602 round 1).
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      takeover: {
        ...takeover,
        data: { statement: { state: 'refused' as const, text: 'No.', toRequest: [] } },
      },
    });
    expect(outlet.querySelector('.tenant-exit .figure-value')).not.toBeNull();
    renderTenant(outlet, { kind: 'ready', page: page('t4'), takeover });
    [...outlet.querySelectorAll<HTMLButtonElement>('[role=tab]')][1]?.click();
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Vedi il prospetto')
      ?.click();
    expect(
      [...outlet.querySelectorAll<HTMLElement>('[role=tabpanel]')].find((p) => !p.hidden)?.id,
    ).toBe('pannello-pagamenti');
    expect(document.activeElement?.textContent).toBe('Prospetto della caparra');
  });

  it('shows loading, the error with Riprova and who is not there', () => {
    renderTenant(outlet, { kind: 'loading', apartment: { id: 'a 1', name: 'Appartamento Uno' } });
    // The way back and a heading also while the page is read.
    expect(
      [...outlet.querySelectorAll('nav.breadcrumbs a')].map((a) => a.getAttribute('href')),
    ).toEqual(['#/appartamenti', '#/appartamenti/a%201/affitti', '#/appartamenti/a%201/inquilini']);
    expect(outlet.querySelector('nav.breadcrumbs')?.lastElementChild?.tagName).toBe('A');
    expect(outlet.querySelector('h1')?.textContent).toBe('Scheda inquilino');
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    expect(outlet.querySelector('[role=status]')?.textContent).toBe('Caricamento dei dati…');
    const onRetry = vi.fn();
    renderTenant(outlet, { kind: 'error', reason: 'failed', onRetry });
    expect(outlet.hasAttribute('aria-busy')).toBe(false);
    [...outlet.querySelectorAll('button')].find((b) => b.textContent === 'Riprova')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
    renderTenant(outlet, { kind: 'missing', apartmentId: 'a 1' });
    expect(outlet.querySelector('h1')?.textContent).toBe('Inquilino non trovato');
    expect(outlet.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti/a%201/inquilini');
  });
});

describe('«Pagina da completare» (R518, answer 17)', () => {
  it('says it in the head of the page, beside the situation', () => {
    renderTenant(outlet, { kind: 'ready', page: { ...page('t4'), incomplete: true } });
    expect(texts('.tenant-title .status')).toEqual([
      'In uscita il 31/12/2026',
      'Pagina da completare',
    ]);
    expect(outlet.querySelector('.tenant-title .status-todo:last-child .sign-todo')).not.toBeNull();
  });
});

describe('quick confirmation of a month not paid (R556)', () => {
  const register = vi.fn(() => Promise.resolve({ ok: true, text: 'Pagamento registrato.' }));
  const grid = (): TenantPage => {
    const base = page('t4');
    return {
      ...base,
      years: [
        {
          label: '2026-27',
          monthly: 48000 as Cents,
          months: [
            { month: '2026-08' as YearMonth, state: 'unchecked' },
            { month: '2026-09' as YearMonth, state: 'unchecked' },
            { month: '2026-10' as YearMonth, state: 'paid', paidOn: '2026-10-03' as ISODate },
            { month: '2026-11' as YearMonth, state: 'unpaid' },
            { month: '2026-12' as YearMonth, state: 'not-due' },
            { month: '2027-01' as YearMonth, state: 'absent' },
          ],
        },
      ],
    };
  };
  const draw = (more: RentPayment[] = []): TenantPage => {
    const p = grid();
    register.mockClear();
    renderTenant(outlet, {
      kind: 'ready',
      page: p,
      payments: {
        payers: [
          {
            id: p.tenantId,
            name: p.name,
            months: ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08'] as YearMonth[],
            // No due for August: nothing to propose, so no quick confirmation.
            due: { '2026-09': 46000, '2026-10': 46000, '2026-11': 48000 } as Partial<
              Record<YearMonth, Cents>
            >,
          },
        ],
        payments: [
          {
            id: 'p1',
            tenantId: p.tenantId,
            month: '2026-10' as YearMonth,
            date: '2026-10-03' as ISODate,
            amount: 46000 as Cents,
            onMovement: false,
          },
          ...more,
        ],
        today: '2026-11-30' as ISODate,
        actions: {
          register,
          correct: vi.fn(),
          detach: vi.fn(),
          toast: vi.fn(),
          reload: vi.fn(),
        },
      },
    });
    return p;
  };
  const tileOf = (name: string) =>
    [...outlet.querySelectorAll<HTMLElement>('.month-tile')].find(
      (t) => t.querySelector('.month-name')?.textContent === name,
    );
  const value = (id: string) => outlet.querySelector<HTMLInputElement>(`#${id}`)?.value;

  it('a month not paid opens the confirmation with rent plus forfait and the 5th', () => {
    const p = draw();
    const nov = tileOf('nov');
    expect(nov?.tagName).toBe('BUTTON');
    expect(nov?.getAttribute('aria-label')).toBe(
      'novembre 2026, Non incassato: conferma il pagamento',
    );
    nov?.click();
    // R589 (user1, 20 Dec 2026, P3): under the tiles of its year, not at the end of the card.
    const panel = outlet.querySelector('.tenant-year + .month-pop-slot .settle-panel');
    expect(panel?.classList.contains('month-pop')).toBe(true);
    expect(panel?.querySelector('h2')?.textContent).toBe('Pagamento di novembre 2026');
    expect(outlet.querySelector('#pagamento-chi')).toBeNull();
    expect(panel?.querySelector(':scope > .field-help')).toBeNull();
    expect(infoText(panel ?? outlet, 'Informazioni su Pagamento di novembre 2026')).toBe(
      'Se il bonifico arriva con un estratto, confermalo in Da rivedere: registrarlo anche qui lo conterebbe due volte.\nIn un mese di un conguaglio chiuso conta nel supplementare.',
    );
    // «* Campo obbligatorio» stays in sight (user1, 20 Dec 2026).
    expect(panel?.querySelector('form > .field-help')?.textContent).toBe('* Campo obbligatorio');
    expect([value('pagamento-data'), value('pagamento-importo')]).toEqual(['05/11/2026', '480,00']);
    panel?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(register).toHaveBeenCalledWith({
      tenantId: p.tenantId,
      forMonth: '2026-11',
      date: '2026-11-05',
      amount: 48000,
    });
  });

  it('a month to check too; the amount can be changed before confirming', () => {
    const p = draw();
    tileOf('set')?.click();
    expect([value('pagamento-data'), value('pagamento-importo')]).toEqual(['05/09/2026', '460,00']);
    const amount = outlet.querySelector<HTMLInputElement>('#pagamento-importo');
    if (amount !== null) amount.value = '400,00';
    outlet.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(register).toHaveBeenCalledWith({
      tenantId: p.tenantId,
      forMonth: '2026-09',
      date: '2026-09-05',
      amount: 40000,
    });
  });

  it('«Quale pagamento?» closes with «Annulla», no «×» (R601)', () => {
    const p = draw();
    draw([
      {
        id: 'p2',
        tenantId: p.tenantId,
        month: '2026-10' as YearMonth,
        date: '2026-10-20' as ISODate,
        amount: 2000 as Cents,
        onMovement: false,
      },
    ]);
    const oct = tileOf('ott');
    oct?.click();
    const panel = outlet.querySelector('[aria-labelledby=quale-pagamento]');
    expect(panel?.querySelector('h2')?.textContent).toBe('Quale pagamento?');
    // Inline: «Annulla», no «×» (choice 9, R601).
    expect(panel?.querySelector('.settle-head button')).toBeNull();
    [...(panel?.querySelectorAll('button') ?? [])]
      .find((b) => b.textContent === 'Annulla')
      ?.click();
    expect(outlet.querySelector('[aria-labelledby=quale-pagamento]')).toBeNull();
    expect(document.activeElement).toBe(oct);
  });

  it('a paid month still opens the correction; «—» and a month with no rent known do nothing', () => {
    draw();
    tileOf('ott')?.click();
    expect(outlet.querySelector('#pagamento-motivo')).not.toBeNull();
    for (const name of ['ago', 'dic', 'gen']) expect(tileOf(name)?.tagName).toBe('DIV');
    // R596 (user1, 20 Dec 2026): the hint is first in the «i» of the months, not in sight.
    expect(texts('.tenant-months > .field-help')).toEqual([]);
    expect(infoText(outlet, 'Legenda dei mesi')).toBe(
      'Clicca un mese per registrarne o correggerne il pagamento.',
    );
  });
});
