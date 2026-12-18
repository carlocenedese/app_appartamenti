import { beforeEach, describe, expect, it, vi } from 'vitest';
import { excludeMovement, listExclusionProposals, listMovements, recordPath } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { DEMO_TODAY, demoBalances, demoPayables } from '../src/demo-data';
import { readInbox } from '../src/inbox';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { excludedCard } from '../src/movements';
import { excludedMovement } from '../src/movements-data';
import { goToFound, openSearch } from '../src/search';
import {
  fileEntries,
  fold,
  movementEntries,
  recordEntries,
  searchEntries,
  searchIndex,
} from '../src/search-data';
import type { SearchEntry, SearchIndex } from '../src/search-data';
import { openTrialFolder } from '../src/trial-folder';

const entry = (over: Partial<SearchEntry>): SearchEntry => ({
  group: 'Scadenze',
  title: 'TARI',
  detail: '',
  href: '#/scadenze',
  ...over,
});
const sources = {
  apartments: [{ id: 'demo-1', name: 'Via dei Tigli 4' }],
  payables: () => Promise.resolve(demoPayables()),
  balances: () => Promise.resolve(demoBalances()),
};

describe('searchEntries', () => {
  const list = [
    entry({ title: 'Energia è Qui', detail: 'Via dei Tigli · € 1.234,56' }),
    entry({ title: 'Acqua', detail: 'Corso Olmo · - € 63,00' }),
  ];
  const titles = (query: string) => searchEntries(list, query).map((e) => e.title);
  it('wants every word, whatever the case and the accents', () => {
    expect(titles('TIGLI energia')).toEqual(['Energia è Qui']);
    expect(titles('e qui')).toEqual(['Energia è Qui']);
    expect(titles('tigli acqua')).toEqual([]);
    expect(fold('  Perché NO ')).toBe('perche no');
  });
  it('finds an amount with and without its dots', () => {
    for (const q of ['1.234,56', '1234,56', '€ 1234', '€1234,56'])
      expect(titles(q)).toEqual(['Energia è Qui']);
    expect(titles('63,00')).toEqual(['Acqua']);
  });
  it('finds nothing for nothing', () => {
    expect(titles('   ')).toEqual([]);
  });
});

describe('searchIndex', () => {
  it('puts together what the screens show, each with its address', async () => {
    const all = await searchIndex({ ...sources, records: () => Promise.resolve([entry({})]) });
    expect(all.partial).toBe(false);
    expect(all.entries).toContainEqual({
      group: 'Appartamenti',
      title: 'Via dei Tigli 4',
      detail: 'Affitti e pagamenti',
      href: '#/appartamenti/demo-1/affitti',
    });
    expect(new Set(all.entries.map((e) => e.group))).toEqual(
      new Set(['Appartamenti', 'Scadenze', 'Saldo tra conti']),
    );
  });
  it('keeps what can be read, and says that something is missing', async () => {
    const noDue = await searchIndex({
      ...sources,
      payables: () => Promise.resolve({ status: 'unreadable' }),
    });
    expect(noDue.partial).toBe(true);
    expect(noDue.entries[0]?.title).toBe('Via dei Tigli 4');
    expect(noDue.entries.some((e) => e.group === 'Saldo tra conti')).toBe(true);
    const bad = () => Promise.reject(new Error('x'));
    const all = await searchIndex({ ...sources, balances: bad, records: bad });
    expect(all.partial).toBe(true);
    expect(all.entries.some((e) => e.group === 'Scadenze')).toBe(true);
  });
  it('reads tenants and bills of the trial folder, without a record id in the words', async () => {
    const trial = await openTrialFolder();
    const { store, clock, newId, readPdf } = trial;
    // The bill Robin registers by itself at the opening.
    await readInbox({ store, readPdf, profileId: trial.userId, clock, newId });
    const records = await recordEntries(store, DEMO_TODAY as ISODate);
    const tenants = records.filter((e) => e.group === 'Inquilini');
    const bills = records.filter((e) => e.group === 'Bollette');
    expect(tenants.some((e) => e.title === 'Anna V.')).toBe(true);
    expect(tenants[0]?.href).toMatch(/^#\/appartamenti\/demo-\d\/inquilini\//);
    expect(bills.length).toBeGreaterThan(0);
    for (const b of bills) {
      expect(b.href).toMatch(
        b.detail.includes('apre il conguaglio') ? /\/conguaglio\/\d{4}/ : /\/bollette$/,
      );
      expect(b.detail).toContain('€');
    }
    // Two years later the same bills are of a period over: they open its settlement.
    const later = await recordEntries(store, '2028-01-15' as ISODate);
    expect(later.some((e) => e.group === 'Bollette' && e.href.includes('/conguaglio/'))).toBe(true);
    expect(records.map((e) => `${e.title} ${e.detail}`).join(' ')).not.toMatch(/demo-\d|prova-\d/);
  });
});

describe('Movimenti and File (plan 85)', () => {
  it('puts both groups in the index; the files come after the rest (review I1)', async () => {
    const one = (group: SearchEntry['group']) => () =>
      Promise.resolve([entry({ group, title: group })]);
    let give: (files: SearchEntry[]) => void = () => undefined;
    const slow = () =>
      new Promise<SearchEntry[]>((done) => {
        give = done;
      });
    // The rest is ready while the files are still being read.
    const all = await searchIndex({ ...sources, movements: one('Movimenti'), files: slow });
    expect(all.partial).toBe(false);
    expect(all.entries.filter((e) => e.group === 'Movimenti')).toHaveLength(1);
    expect(all.entries.some((e) => e.group === 'File')).toBe(false);
    give([entry({ group: 'File', title: 'luce.pdf' })]);
    expect((await all.more)?.map((e) => e.title)).toEqual(['luce.pdf']);
    const bad = () => Promise.reject(new Error('x'));
    const half = await searchIndex({ ...sources, movements: one('Movimenti'), files: bad });
    expect(await half.more).toBeUndefined();
    const noMoves = await searchIndex({ ...sources, movements: bad });
    expect(noMoves.partial).toBe(true);
  });

  it('reads the movements of the trial folder, each with the page that shows it', async () => {
    const { store } = await openTrialFolder();
    const found = await movementEntries(store);
    expect(found.length).toBeGreaterThan(0);
    for (const m of found) {
      expect(m.group).toBe('Movimenti');
      expect(m.detail).toMatch(/\d\d\/\d\d\/\d{4} · -?\s?€/);
      expect(m.href).toMatch(
        /^#\/(movimenti|saldo-tra-conti|appartamenti\/demo-\d\/(affitti|bollette))$/,
      );
    }
    // A movement nobody used waits in «Da rivedere · Movimenti».
    expect(found.some((m) => m.href === '#/movimenti')).toBe(true);
    // A debit of this account that pays another apartment's instalment opens that one (review M1).
    expect(found.some((m) => /demo-[23]\/bollette$/.test(m.href))).toBe(true);
    expect(found.map((m) => `${m.title} ${m.detail}`).join(' ')).not.toMatch(/demo-\d|tx-/);
  });

  it('leaves out a pending row a later statement left out, as «Da rivedere» does (review I2)', async () => {
    const { store } = await openTrialFolder();
    const later = (await store.readJson(recordPath('statement', 'st-demo-1'))) as {
      accountId: string;
      to: string;
    };
    const pending = {
      id: 'tx-sospeso',
      v: 1,
      rev: 1,
      accountId: later.accountId,
      apartmentId: 'demo-1',
      statementHash: 'st-vecchio',
      date: '2026-03-10',
      amount: -1234,
      description: 'PAGAMENTO IN SOSPESO',
      booked: false,
    };
    await store.writeJsonAtomic(recordPath('transaction', pending.id), pending);
    const older = {
      ...((await store.readJson(recordPath('statement', 'st-demo-1'))) as object),
      id: 'st-vecchio',
      from: '2026-03-01',
      to: '2026-03-31',
      rowCount: 1,
      transactionIds: [pending.id],
    };
    await store.writeJsonAtomic(recordPath('statement', older.id), older);
    expect((await listExclusionProposals(store)).map((p) => p.transactionId)).toEqual([
      'tx-sospeso',
    ]);
    const found = await movementEntries(store);
    expect(found.some((m) => m.title === 'PAGAMENTO IN SOSPESO')).toBe(false);
    // Not superseded any more (its statement is the latest): it is listed, and says it is pending.
    await store.writeJsonAtomic(recordPath('statement', older.id), { ...older, to: '2027-12-31' });
    const back = (await movementEntries(store)).find((m) => m.title === 'PAGAMENTO IN SOSPESO');
    expect(back?.detail).toMatch(/in attesa di contabilizzazione$/);
  });

  it('reads the files of the trial folder, each opening the tab of its apartment', async () => {
    const { store } = await openTrialFolder();
    const found = await fileEntries(store);
    const inbox = found.filter((f) => f.detail.includes('Da_smistare'));
    expect(inbox.length).toBe(2);
    for (const f of inbox) {
      expect(f.group).toBe('File');
      expect(f.title).toMatch(/\.pdf$/i);
      expect(f.href).toMatch(/^#\/appartamenti\/demo-\d\/bollette$/);
      // R518 (answer 29): a PDF opens with its own app, from its path in the group.
      expect(f.pdf).toMatch(/\/Da_smistare\/[^/]+\.pdf$/i);
      expect(f.pdf?.endsWith(f.title)).toBe(true);
      expect(f.detail).toMatch(/ · si apre con l’app di sistema$/);
    }
    // Robin's own files (not PDFs) open in the app, as before.
    expect(found.filter((f) => !/\.pdf$/i.test(f.title)).every((f) => f.pdf === undefined)).toBe(
      true,
    );
  });

  it('finds an excluded movement, says why, and opens it where it is seen and taken back (R518, I4)', async () => {
    const { store, clock, newId } = await openTrialFolder();
    const free = (await movementEntries(store)).find((m) => m.href === '#/movimenti');
    expect(free).toBeDefined();
    const tx = (await listMovements(store)).find(
      (m) => (m.counterpartyName ?? m.description) === free?.title,
    );
    const who = { profileId: 'u-1', clock, newId };
    const done = await excludeMovement(
      store,
      { transactionId: tx?.transactionId ?? '', reason: 'doppione' },
      who.profileId,
      clock,
      newId,
    );
    expect(done.status).toBe('excluded');
    const found = (await movementEntries(store)).filter((m) => m.detail.includes('escluso'));
    expect(found).toHaveLength(1);
    expect(found[0]?.detail).toMatch(/ · escluso: Doppione$/);
    const id = tx?.transactionId ?? '';
    expect(found[0]?.href).toBe(`#/movimenti/${encodeURIComponent(id)}`);
    // There: its day, amount, who and why, and «Riporta in Da rivedere», the undo of Cronologia.
    const view = await excludedMovement({ store }, id);
    const [op] = await recentOperations(store, 1);
    expect(view).toMatchObject({
      transactionId: id,
      title: free?.title,
      date: tx?.date,
      amount: tx?.amount,
      reason: 'doppione',
      operationId: op?.id,
    });
    if (view === undefined) throw new Error('not excluded');
    const bringBack = vi.fn();
    const card = excludedCard(view, bringBack);
    expect(card.querySelector('h2')?.textContent).toBe('Movimento escluso');
    expect(card.textContent).toContain('Escluso: Doppione. Non conta nei dati.');
    expect(card.textContent).toContain(free?.title ?? 'x');
    card.querySelector('button')?.click();
    expect(bringBack).toHaveBeenCalledWith(op?.id);
    expect(op?.undoable).toBe(true);
    expect(await undoAutomatic(store, op?.id ?? '', who)).toBe('undone-exclusion');
    expect(await excludedMovement({ store }, id)).toBeUndefined();
    expect((await movementEntries(store)).some((m) => m.detail.includes('escluso'))).toBe(false);
  });
});

describe('openSearch', () => {
  beforeEach(() => document.body.replaceChildren());
  const list = [
    ...Array.from({ length: 8 }, (_, i) =>
      entry({ group: 'Bollette', title: `Luce ${String(i)}`, href: `#/b${String(i)}` }),
    ),
    entry({ group: 'Inquilini', title: 'Luce Rossi', href: '#/t' }),
  ];
  const q = <T extends Element>(selector: string): T => {
    const node = document.querySelector<T>(selector);
    if (node === null) throw new Error(selector);
    return node;
  };
  const type = (text: string): void => {
    const input = q<HTMLInputElement>('.search input');
    input.value = text;
    input.dispatchEvent(new Event('input'));
  };
  const press = (key: string): void => {
    q('.search input').dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
  };
  const status = () => q('.search-status').textContent;
  const toasts = document.createElement('div');
  const settle = () => new Promise((done) => setTimeout(done));
  const open = async (load: () => Promise<SearchIndex>) => {
    const go = vi.fn();
    openSearch(document.body, load, go, toasts);
    await settle();
    return go;
  };
  const read = () => Promise.resolve<SearchIndex>({ entries: list, partial: false });

  it('shows the groups in order, six rows each, and counts the rest', async () => {
    await open(read);
    expect(status()).toContain('Scrivi un nome');
    type('luce');
    const groups = [...document.querySelectorAll('.search-group')];
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Inquilini', 'Bollette']);
    expect(document.querySelectorAll('.search-row')).toHaveLength(7);
    expect(q('.search-more').textContent).toContain('Altri 2');
    expect(status()).toBe('9 risultati, 7 mostrati');
    expect(q('.search input').getAttribute('aria-expanded')).toBe('true');
  });

  it('moves with the arrows, around, and opens with Enter', async () => {
    const go = await open(read);
    type('luce');
    press('ArrowUp');
    expect(q('[aria-selected=true] .list-title-plain').textContent).toBe('Luce 5');
    press('ArrowDown');
    press('ArrowDown');
    const chosen = q('[aria-selected=true]');
    expect(q('.search input').getAttribute('aria-activedescendant')).toBe(chosen.id);
    press('Enter');
    expect(go).toHaveBeenCalledWith('#/b0');
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('opens with a click, closes with «Esc», and opens once', async () => {
    const go = await open(read);
    openSearch(document.body, read, go, toasts);
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(toasts.parentElement?.tagName).toBe('DIALOG');
    type('rossi');
    q<HTMLElement>('.search-row').click();
    expect(go).toHaveBeenCalledWith('#/t');
    // A PDF found gives its path too (R518, answer 29).
    const pdf = vi.fn();
    openSearch(
      document.body,
      () =>
        Promise.resolve({
          entries: [entry({ group: 'File', title: 'luce.pdf', href: '#/f', pdf: 'A/luce.pdf' })],
          partial: false,
        }),
      pdf,
      toasts,
    );
    await settle();
    type('luce');
    press('Enter');
    expect(pdf).toHaveBeenCalledWith('#/f', 'A/luce.pdf');
    // Re-review N4: the shell's choice. With the app's opener the PDF opens, the page stays.
    const opened = vi.fn();
    const page = vi.fn();
    goToFound('#/f', 'A/luce.pdf', (path) => () => opened(path), page);
    expect([opened.mock.calls, page.mock.calls]).toEqual([[['A/luce.pdf']], []]);
    // Without it (the browser), its page; a result that is no PDF never asks the opener.
    const never = vi.fn(() => undefined);
    goToFound('#/f', 'A/luce.pdf', never, page);
    goToFound('#/t', undefined, never, page);
    expect([never.mock.calls, page.mock.calls]).toEqual([[['A/luce.pdf']], [['#/f'], ['#/t']]]);
    expect(toasts.parentElement).toBe(document.body);
    await open(read);
    q<HTMLButtonElement>('.search-bar button').click();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('says when it reads, when nothing is found and when the folder cannot be read', async () => {
    let ready: (v: SearchIndex) => void = () => undefined;
    await open(
      () =>
        new Promise((done) => {
          ready = done;
        }),
    );
    expect(status()).toBe('Caricamento dei dati…');
    type('xyz');
    press('Enter');
    ready({ entries: list, partial: true });
    await settle();
    expect(status()).toContain('Nessun risultato');
    expect(status()).not.toContain('File e movimenti');
    expect(status()).toContain('può mancare qualcosa');
    q<HTMLButtonElement>('.search-bar button').click();
    await open(() => Promise.reject(new Error('x')));
    expect(status()).toContain('Non è stato possibile');
  });
  it('draws the files when they come, and says they are still being read', async () => {
    let give: (files: SearchEntry[] | undefined) => void = () => undefined;
    const more = new Promise<SearchEntry[] | undefined>((done) => {
      give = done;
    });
    await open(() =>
      Promise.resolve({ entries: [entry({ title: 'luce scadenza' })], partial: false, more }),
    );
    type('luce');
    expect(status()).toBe('1 risultato Sto ancora leggendo i file delle cartelle.');
    give([entry({ group: 'File', title: 'luce.pdf', href: '#/appartamenti/a/bollette' })]);
    await settle();
    expect(status()).toBe('2 risultati');
    expect(document.querySelector('[aria-label="File"]')?.textContent).toContain('luce.pdf');
    q<HTMLButtonElement>('.search-bar button').click();
    await open(() =>
      Promise.resolve({ entries: [entry({})], partial: false, more: Promise.resolve(undefined) }),
    );
    type('tari');
    await settle();
    expect(status()).toContain('può mancare qualcosa');
    q<HTMLButtonElement>('.search-bar button').click();
  });
});
