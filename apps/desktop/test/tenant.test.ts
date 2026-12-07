import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { demoTenant } from '../src/demo-data';
import { renderTenant } from '../src/tenant';
import type { TenantPage } from '../src/tenant-data';

let outlet: HTMLElement;
beforeEach(() => {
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
    expect(texts('.tenant-head-text .muted').map((t) => t.replace(/\u00a0/g, ' '))).toEqual([
      'Camera 4 · Via dei Tigli 4 · da ottobre 2025 · affitto € 450,00 + forfait € 30,00',
    ]);
    const exit = outlet.querySelector('.tenant-exit');
    expect(exit?.querySelector('.figure-label')?.textContent).toBe("All'uscita, il 31/12/2026");
    expect(exit?.querySelector('.figure-value')?.textContent).toBe(
      formatEuro(page('t4').exitTotal ?? (0 as Cents)),
    );
    expect(exit?.textContent).toContain(
      'da bonificare ad Anna, secondo il prospetto della caparra a oggi.',
    );
    // Owed by the tenant: said, with the figure without its sign.
    renderTenant(outlet, { kind: 'ready', page: { ...page('t4'), exitTotal: -1250 as Cents } });
    expect(outlet.querySelector('.tenant-exit .figure-value')?.textContent).toBe('€ 12,50');
    expect(outlet.querySelector('.tenant-exit')?.textContent).toContain('da ricevere da Anna');
  });

  it('has «Modifica» only with a folder to write to (plan 72)', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t4') });
    expect(outlet.querySelector('.apartment-edit')).toBeNull();
    const onEdit = vi.fn();
    renderTenant(outlet, { kind: 'ready', page: page('t4'), onEdit });
    const edit = outlet.querySelector<HTMLButtonElement>('.tenant-head .apartment-edit');
    expect(edit?.textContent).toBe('Modifica');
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

  it('lists the form of the deposit and the signed one, with «Firmato ricevuto» (plan 73b)', async () => {
    const markSigned = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Segnato.' }));
    const folder = {
      path: 'Casa/2026-27/Inquilini/Anna',
      make: vi.fn(),
      prepare: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
      markSigned,
    };
    renderTenant(outlet, { kind: 'ready', page: page('t4'), folder });
    const rows = () => [...outlet.querySelectorAll('.tenant-docs li')].map((li) => li.textContent);
    expect(rows()).toEqual(['Modulo caparra: da preparare', 'Modulo firmato: manca']);
    const box = outlet.querySelector<HTMLInputElement>('.tenant-docs input[type=checkbox]');
    expect(box?.checked).toBe(false);
    box?.click();
    await vi.waitFor(() => expect(folder.reload).toHaveBeenCalled());
    expect(markSigned).toHaveBeenCalledWith(true);
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, formFile: '2026-11-03_conferma-cauzione.docx', signedOn: '2026-11-20' },
    });
    expect(rows()).toEqual([
      'Modulo caparra: 2026-11-03_conferma-cauzione.docx',
      'Modulo firmato: ricevuto il 20/11/2026',
    ]);
    expect(outlet.querySelector<HTMLInputElement>('.tenant-docs input')?.checked).toBe(true);
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, signedFile: 'Caparra firmato.pdf' },
    });
    expect(rows()[1]).toBe('Modulo firmato: Caparra firmato.pdf');
    expect(outlet.querySelector('.tenant-docs input')).toBeNull();
    const refused = vi.fn(() => Promise.resolve({ ok: false as const, text: 'No.' }));
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, markSigned: refused },
    });
    const again = outlet.querySelector<HTMLInputElement>('.tenant-docs input');
    again?.click();
    await vi.waitFor(() => expect(folder.toast).toHaveBeenCalledWith('No.'));
    expect(again?.checked).toBe(false);
  });

  it('asks where the rents are before any folder, then shows it with «Cambia» (plan 74)', async () => {
    const choose = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Scelta.' }));
    const rent = {
      choices: () =>
        Promise.resolve(['Casa [user1]/04.Affitti e contratti', 'Casa [user1]/03.Contratti']),
      choose,
      toast: vi.fn(),
      reload: vi.fn(),
    };
    const folder = { make: vi.fn(), prepare: vi.fn(), toast: vi.fn(), reload: vi.fn(), rent };
    renderTenant(outlet, { kind: 'ready', page: page('t4'), folder });
    const card = outlet.querySelector('.tenant-folder');
    expect(card?.textContent).toContain('Dove tieni gli affitti di questo appartamento?');
    expect(card?.textContent).not.toContain('Crea la cartella');
    const select = card?.querySelector('select');
    await vi.waitFor(() => expect(select?.options).toHaveLength(2));
    expect(card?.querySelector('label')?.htmlFor).toBe(select?.id);
    [...(card?.querySelectorAll('button') ?? [])]
      .find((b) => b.textContent === 'Usa questa cartella')
      ?.click();
    expect(choose).toHaveBeenCalledWith('Casa [user1]/04.Affitti e contratti');
    await vi.waitFor(() => expect(rent.reload).toHaveBeenCalled());
    renderTenant(outlet, {
      kind: 'ready',
      page: page('t4'),
      folder: { ...folder, rent: { ...rent, current: 'Casa [user1]/03.Contratti' } },
    });
    expect(outlet.querySelector('.rent-folder code')?.textContent).toBe(
      'Casa [user1]/03.Contratti',
    );
    expect(outlet.textContent).toContain('Crea la cartella');
    [...outlet.querySelectorAll<HTMLButtonElement>('.rent-folder button')]
      .find((b) => b.textContent === 'Cambia')
      ?.click();
    await vi.waitFor(() =>
      expect(outlet.querySelector<HTMLSelectElement>('.rent-folder select')?.value).toBe(
        'Casa [user1]/03.Contratti',
      ),
    );
    expect(document.activeElement).toBe(outlet.querySelector('.rent-folder select'));
    [...outlet.querySelectorAll<HTMLButtonElement>('.rent-folder button')]
      .find((b) => b.textContent === 'Annulla')
      ?.click();
    expect(outlet.querySelector('.rent-folder code')?.textContent).toBe(
      'Casa [user1]/03.Contratti',
    );
    expect(document.activeElement?.textContent).toBe('Cambia');
  });

  it('draws a row of twelve months for each year, each with its sign and its day', () => {
    renderTenant(outlet, { kind: 'ready', page: page('t4') });
    expect(outlet.querySelector('.tenant-months h2')?.textContent).toBe('Mesi di Anna');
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
    // The signs have no word beside them: their legend under the months, one entry a shape.
    const legend = [...outlet.querySelectorAll('.tenant-months .rent-legend li')];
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
