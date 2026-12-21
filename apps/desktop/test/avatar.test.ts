import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AVATAR_PHOTO_MAX, TRADES, loadAvatars, readJournal } from '@bollette/core';
import type { AvatarLook } from '@bollette/core';
import {
  PHOTO_REFUSED,
  avatarNode,
  avatarPicker,
  makeAvatarOf,
  photoDataUrl,
  refreshAvatars,
} from '../src/avatar';
import type { PhotoTools, PickerIo } from '../src/avatar';
import { removeAvatarLook, saveAvatarLook } from '../src/avatar-data';
import { renderApartments } from '../src/apartments';
import { renderCondo } from '../src/condo';
import { demoCondo } from '../src/demo-data';
import { recentOperations, renderNotifications, undoAutomatic } from '../src/notifications';
import { renderSettings } from '../src/settings';
import type { SettingsState } from '../src/settings';
import { renderShell } from '../src/shell';
import shellCss from '../src/shell.css?raw';
import { openTrialFolder } from '../src/trial-folder';

// R566: a synthetic «photo»: letters of base64, not a picture.
const SMALL = `data:image/jpeg;base64,${'A'.repeat(200)}`;
const BIG = `data:image/jpeg;base64,${'A'.repeat(AVATAR_PHOTO_MAX)}`;

const fake = (sizes: Record<string, string>, fail = false): PhotoTools & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    decode: () =>
      fail ? Promise.reject(new Error('no')) : Promise.resolve({ width: 4, height: 3 }),
    encode: (_image, size, quality) => {
      calls.push(`${String(size)}@${String(quality)}`);
      return sizes[`${String(size)}@${String(quality)}`] ?? BIG;
    },
  };
};

describe('photoDataUrl (R566)', () => {
  it('takes the first JPEG short enough: 256 at 0.85, then 0.7, then 192', async () => {
    const first = fake({ '256@0.85': SMALL });
    expect(await photoDataUrl(new Blob(['x']), first)).toBe(SMALL);
    expect(first.calls).toEqual(['256@0.85']);
    const last = fake({ '160@0.6': SMALL });
    expect(await photoDataUrl(new Blob(['x']), last)).toBe(SMALL);
    expect(last.calls).toEqual(['256@0.85', '256@0.7', '192@0.7', '160@0.6']);
    expect(AVATAR_PHOTO_MAX).toBe(60_000);
  });

  it('refuses a file over 20 MB before decoding it', async () => {
    const tools = fake({ '256@0.85': SMALL });
    const decode = vi.spyOn(tools, 'decode');
    const huge = { size: 20 * 1024 * 1024 + 1 } as Blob;
    expect(await photoDataUrl(huge, tools)).toBeUndefined();
    expect(decode).not.toHaveBeenCalled();
    expect(await photoDataUrl({ size: 20 * 1024 * 1024 } as Blob, tools)).toBe(SMALL);
  });

  it('gives nothing when every try is too long, or the image does not decode', async () => {
    expect(await photoDataUrl(new Blob(['x']), fake({}))).toBeUndefined();
    expect(await photoDataUrl(new Blob(['x']), fake({}, true))).toBeUndefined();
    // A canvas that cannot make a JPEG gives a PNG: refused too.
    expect(
      await photoDataUrl(new Blob(['x']), fake({ '256@0.85': 'data:image/png;base64,AAAA' })),
    ).toBeUndefined();
  });
});

describe('avatarNode (R566)', () => {
  it('draws the initial, the bird in its colour, or the photo, hidden from screen readers', () => {
    const target = { kind: 'user', id: 'u-1' } as const;
    const initial = avatarNode(target, { kind: 'initial' }, 'elena', 'extra');
    expect(initial.textContent).toBe('E');
    expect(initial.getAttribute('aria-hidden')).toBe('true');
    expect(initial.classList.contains('extra')).toBe(true);
    const bird = avatarNode(target, { kind: 'robin', color: 'salvia' }, 'Elena');
    expect(bird.classList.contains('avatar-salvia')).toBe(true);
    expect(bird.querySelector('svg .petto')).not.toBeNull();
    const photo = avatarNode(target, { kind: 'photo', dataUrl: SMALL }, 'Elena');
    expect(photo.querySelector('img')?.getAttribute('src')).toBe(SMALL);
    expect(photo.querySelector('img')?.getAttribute('alt')).toBe('');
    // A change repaints every avatar of the target, keeping its own classes.
    document.body.replaceChildren(initial, bird);
    refreshAvatars(document, target, { kind: 'robin', color: 'cielo' });
    expect(initial.classList.contains('avatar-cielo')).toBe(true);
    expect(initial.classList.contains('extra')).toBe(true);
    expect(bird.classList.contains('avatar-salvia')).toBe(false);
  });
});

function picker(look: AvatarLook, kind: 'user' | 'apartment' = 'apartment', tools?: PhotoTools) {
  const saves: AvatarLook[] = [];
  const io: PickerIo = {
    save: vi.fn((next: AvatarLook) => {
      saves.push(next);
      return Promise.resolve({ ok: true as const, text: 'Immagine cambiata.', undo: ['op-1'] });
    }),
    remove: vi.fn(() =>
      Promise.resolve({ ok: true as const, text: 'Foto tolta.', undo: ['op-2'] }),
    ),
    toast: vi.fn(),
    remember: vi.fn(),
    ...(tools === undefined ? {} : { photo: tools }),
  };
  const host = avatarPicker({ kind, id: 'x-1' }, look, 'Casa prova', '', io);
  document.body.replaceChildren(host);
  const open = host.querySelector('button') as HTMLButtonElement;
  open.click();
  const panel = host.querySelector<HTMLElement>('[role="dialog"]') as HTMLElement;
  return { host, open, panel, io, saves };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('avatarPicker (R566)', () => {
  it('opens a panel named after the target, with nine birds and the current one marked', () => {
    const { open, panel } = picker({ kind: 'robin', color: 'laguna' });
    expect(open.getAttribute('aria-label')).toBe('Cambia l’immagine di Casa prova');
    expect(open.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    expect(panel.getAttribute('aria-label')).toBe('Immagine di Casa prova');
    const birds = [...panel.querySelectorAll<HTMLButtonElement>('.avatar-choice')];
    expect(birds.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Indaco',
      'Pettirosso',
      'Salvia',
      'Cielo',
      'Prugna',
      'Senape',
      'Ciliegia',
      'Ardesia',
      'Laguna',
    ]);
    const group = panel.querySelector('.avatar-grid');
    expect(group?.getAttribute('role')).toBe('group');
    expect(group?.getAttribute('aria-label')).toBe('Colore del pettirosso');
    expect(birds.filter((b) => b.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    expect(birds[8]?.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(birds[8]);
    // No initial for an apartment, no «Togli la foto» without a photo.
    expect(panel.textContent).not.toContain('Iniziale');
    expect(panel.textContent).not.toContain('Togli la foto');
    expect(panel.textContent).toContain('Carica foto');
  });

  it('saves a colour at once, says it with «Annulla», and closes', async () => {
    const { panel, io, saves, open } = picker({ kind: 'robin', color: 'laguna' });
    panel.querySelector<HTMLButtonElement>('[aria-label="Prugna"]')?.click();
    await flush();
    expect(saves).toEqual([{ kind: 'robin', color: 'prugna' }]);
    expect(io.toast).toHaveBeenCalledWith('Immagine cambiata.', ['op-1']);
    expect(io.remember).toHaveBeenCalledWith({ kind: 'robin', color: 'prugna' });
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(open);
    expect(open.querySelector('.avatar-prugna')).not.toBeNull();
  });

  it('the current one saves nothing; Esc and a press outside close the panel', () => {
    const { panel, io, open, host } = picker({ kind: 'robin', color: 'laguna' });
    panel.querySelector<HTMLButtonElement>('[aria-label="Laguna"]')?.click();
    expect(io.save).not.toHaveBeenCalled();
    expect(panel.hidden).toBe(true);
    open.click();
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(open);
    open.click();
    const elsewhere = document.createElement('p');
    document.body.append(elsewhere);
    elsewhere.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(panel.hidden).toBe(true);
    expect(host.isConnected).toBe(true);
  });

  it('a person also has «Iniziale»; a photo can be taken away', async () => {
    const { panel, io } = picker({ kind: 'photo', dataUrl: SMALL }, 'user');
    const initial = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Iniziale');
    expect(initial?.getAttribute('aria-pressed')).toBe('false');
    [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Togli la foto')?.click();
    await flush();
    expect(io.remove).toHaveBeenCalled();
    expect(io.toast).toHaveBeenCalledWith('Foto tolta.', ['op-2']);
    // Back to the default of a person: the initial.
    expect(io.remember).toHaveBeenCalledWith({ kind: 'initial' });
  });

  it('a photo is shown cropped before «Usa questa foto»; one that does not fit is said', async () => {
    const { panel, saves } = picker({ kind: 'robin', color: 'cielo' }, 'apartment', fake({}));
    const input = panel.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toBe('image/png,image/jpeg,image/webp');
    Object.defineProperty(input, 'files', { value: [new Blob(['x'])], configurable: true });
    // The system dialog closed the panel meanwhile: the message opens it again.
    panel.hidden = true;
    input.dispatchEvent(new Event('change'));
    await flush();
    expect(panel.querySelector('[role="alert"]')?.textContent).toBe(PHOTO_REFUSED);
    expect(panel.hidden).toBe(false);
    expect(saves).toEqual([]);

    const good = picker(
      { kind: 'robin', color: 'cielo' },
      'apartment',
      fake({ '256@0.85': SMALL }),
    );
    const file = good.panel.querySelector<HTMLInputElement>(
      'input[type="file"]',
    ) as HTMLInputElement;
    Object.defineProperty(file, 'files', { value: [new Blob(['x'])], configurable: true });
    file.dispatchEvent(new Event('change'));
    await flush();
    expect(good.panel.querySelector('.avatar-preview img')?.getAttribute('src')).toBe(SMALL);
    // «Annulla» first, then the action, as in every panel (audit A11).
    expect(
      [...good.panel.querySelectorAll('.avatar-preview-actions button')].map((b) => b.textContent),
    ).toEqual(['Annulla', 'Usa questa foto']);
    const use = [...good.panel.querySelectorAll('button')].find(
      (b) => b.textContent === 'Usa questa foto',
    );
    use?.click();
    await flush();
    expect(good.saves).toEqual([{ kind: 'photo', dataUrl: SMALL }]);
  });
});

describe('the panel and the focus (R566)', () => {
  it('a focus leaving the panel closes it; the window losing it (file dialog) does not', () => {
    const { panel, host } = picker({ kind: 'robin', color: 'laguna' });
    const away = document.createElement('button');
    document.body.append(away);
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    host.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null }));
    expect(panel.hidden).toBe(false);
    hasFocus.mockReturnValue(true);
    host.dispatchEvent(new FocusEvent('focusout', { relatedTarget: away }));
    expect(panel.hidden).toBe(true);
    hasFocus.mockRestore();
  });

  it('a save refused keeps the panel open, its buttons usable again', async () => {
    // The window has the focus: only the write keeps the panel open.
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    let finish: (o: { ok: false; text: string }) => void = () => undefined;
    const toast = vi.fn();
    const host = avatarPicker(
      { kind: 'apartment', id: 'x-1' },
      { kind: 'robin', color: 'cielo' },
      'Casa prova',
      '',
      {
        save: () => new Promise((resolve) => (finish = resolve)),
        remove: () => Promise.resolve({ ok: true, text: '' }),
        toast,
        remember: vi.fn(),
      },
    );
    document.body.replaceChildren(host);
    (host.querySelector('button') as HTMLButtonElement).click();
    const panel = host.querySelector<HTMLElement>('[role="dialog"]') as HTMLElement;
    panel.querySelector<HTMLButtonElement>('[aria-label="Salvia"]')?.click();
    // The button pressed is turned off: the focus falls out of the panel, which stays.
    host.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null }));
    expect(panel.hidden).toBe(false);
    finish({ ok: false, text: 'La cartella va controllata: per ora non si può scrivere.' });
    await flush();
    expect(panel.hidden).toBe(false);
    expect(toast).toHaveBeenCalledWith(
      'La cartella va controllata: per ora non si può scrivere.',
      undefined,
    );
    expect([...panel.querySelectorAll('button')].every((b) => !b.disabled)).toBe(true);
    expect(document.activeElement).toBe(panel);
    hasFocus.mockRestore();
  });
});

describe('two panels of one target (R566)', () => {
  it('each reads the look of now when it opens', () => {
    let now: AvatarLook = { kind: 'robin', color: 'laguna' };
    const io = (): PickerIo => ({
      save: (next) => {
        now = next;
        return Promise.resolve({ ok: true, text: 'Immagine cambiata.' });
      },
      remove: () => Promise.resolve({ ok: true, text: 'Foto tolta.' }),
      toast: vi.fn(),
      remember: vi.fn(),
      current: () => now,
    });
    const target = { kind: 'contact', id: 'c-1' } as const;
    const one = avatarPicker(target, now, 'Idraulico prova', '', io());
    const two = avatarPicker(target, now, 'Idraulico prova', '', io());
    document.body.replaceChildren(one, two);
    now = { kind: 'robin', color: 'prugna' };
    (two.querySelector('button') as HTMLButtonElement).click();
    const pressed = two.querySelector('[aria-pressed="true"]');
    expect(pressed?.getAttribute('aria-label')).toBe('Prugna');
  });
});

describe('saveAvatarLook and removeAvatarLook (R566)', () => {
  it('a save is undone from Cronologia, newest first, back to the default', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    const target = { kind: 'apartment', id: 'demo-1' } as const;
    const first = await saveAvatarLook(io, target, { kind: 'robin', color: 'cielo' });
    const second = await saveAvatarLook(io, target, { kind: 'photo', dataUrl: SMALL });
    const ids = [first, second].map((o) => ('undo' in o ? (o.undo?.[0] ?? '') : ''));
    expect(await undoAutomatic(folder.store, ids[1] ?? '', io)).toBe('undone-change');
    expect((await loadAvatars(folder.store)).get('apartment:demo-1')).toEqual({
      kind: 'robin',
      color: 'cielo',
    });
    await undoAutomatic(folder.store, ids[0] ?? '', io);
    expect((await loadAvatars(folder.store)).has('apartment:demo-1')).toBe(false);
  });

  it('write one operation each, undone from Cronologia like the other writes', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    const target = { kind: 'apartment', id: 'demo-1' } as const;
    const saved = await saveAvatarLook(io, target, { kind: 'photo', dataUrl: SMALL });
    expect(saved).toMatchObject({ ok: true, text: 'Immagine cambiata.' });
    expect((await loadAvatars(folder.store)).get('apartment:demo-1')?.kind).toBe('photo');
    const removed = await removeAvatarLook(io, target);
    expect(removed).toMatchObject({ ok: true, text: 'Foto tolta.' });
    const rows = await recentOperations(folder.store, 10);
    const row = rows.find((r) => 'undo' in removed && r.id === removed.undo?.[0]);
    expect(row).toMatchObject({ undoable: true, icon: 'icon-settings' });
    expect(
      await saveAvatarLook(
        io,
        { kind: 'apartment', id: 'nessuno' },
        { kind: 'robin', color: 'cielo' },
      ),
    ).toEqual({ ok: false, text: 'Non è più nel gruppo: ricarica la pagina.' });
    expect(await saveAvatarLook(io, target, { kind: 'photo', dataUrl: BIG })).toEqual({
      ok: false,
      text: PHOTO_REFUSED,
    });
    expect((await readJournal(folder.store)).operations.length).toBeGreaterThan(0);
  });
});

describe('where the avatars show (R566)', () => {
  const looks = new Map<string, AvatarLook>([
    ['user:u-1', { kind: 'robin', color: 'senape' }],
    ['apartment:a1', { kind: 'robin', color: 'ciliegia' }],
  ]);
  const writes = {
    save: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Immagine cambiata.' })),
    remove: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Foto tolta.' })),
    toast: vi.fn(),
  };
  const writable = makeAvatarOf(
    () => looks,
    () => writes,
  );
  const readOnly = makeAvatarOf(
    () => looks,
    () => undefined,
  );
  let outlet: HTMLElement;
  beforeEach(() => {
    outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
  });
  const changers = () =>
    [...document.querySelectorAll('.avatar-button')].map((b) => b.getAttribute('aria-label'));

  it('the side bar shows the person; the head of an apartment changes its image', () => {
    renderShell(outlet, {
      route: { page: 'appartamento', apartmentId: 'a1', tab: 'affitti' },
      apartments: [{ id: 'a1', name: 'Casa prova' }],
      userName: 'Elena',
      userId: 'u-1',
      avatarOf: writable,
      onApartment: () => undefined,
    });
    expect(outlet.querySelector('.account .avatar-senape')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(changers()).toEqual(['Cambia l’immagine di Casa prova']);
    expect(outlet.querySelector('.apartment-head .avatar-ciliegia')).not.toBeNull();
    renderShell(outlet, {
      route: { page: 'appartamento', apartmentId: 'a1', tab: 'affitti' },
      apartments: [{ id: 'a1', name: 'Casa prova' }],
      avatarOf: readOnly,
      onApartment: () => undefined,
    });
    expect(changers()).toEqual([]);
    expect(outlet.querySelector('.apartment-head .avatar-ciliegia')).not.toBeNull();
  });

  it('the cards of «Appartamenti» show it, inside their link', () => {
    renderApartments(outlet, {
      state: {
        kind: 'ready',
        model: {
          rows: [],
          reviewCount: 0,
          cards: [
            {
              apartmentId: 'a1',
              name: 'Casa prova',
              level: 'ok',
              label: 'Tutto a posto',
              href: '#/x',
            },
          ],
        },
      },
      facts: [],
      view: 'card',
      onView: () => undefined,
      avatarOf: writable,
    });
    expect(outlet.querySelector('.apartment-card .avatar-ciliegia')).not.toBeNull();
    expect(changers()).toEqual([]);
  });

  it('Impostazioni changes the image of each person, not while read-only', () => {
    const state = (avatarOf: typeof writable, ok: boolean): SettingsState => ({
      kind: 'ready',
      view: {
        groupName: 'Gruppo di prova',
        people: [
          { id: 'u-1', name: 'user1', you: true },
          { id: 'u-2', name: 'user2', you: false },
        ],
        imuTolerance: { bp: 100, isDefault: true },
        thresholds: [],
        rates: [],
        rules: [],
      },
      writable: ok,
      avatarOf,
      actions: {} as never,
    });
    renderSettings(outlet, state(writable, true), []);
    expect(changers()).toEqual(['Cambia l’immagine di user1', 'Cambia l’immagine di user2']);
    expect(outlet.querySelector('.avatar-senape')).not.toBeNull();
    renderSettings(outlet, state(readOnly, false), []);
    expect(changers()).toEqual([]);
    expect(outlet.querySelectorAll('.settings-cards [aria-hidden="true"].avatar')).toHaveLength(2);
  });

  it('a supplier of «Fornitori» has its image instead of the trade icon', () => {
    const data = demoCondo('demo-1');
    if (data.status !== 'loaded') throw new Error(data.status);
    const supplier = data.view.suppliers[0];
    if (supplier === undefined) throw new Error('no supplier');
    renderCondo(outlet, {
      kind: 'ready',
      view: data.view,
      actions: {} as never,
      avatarOf: writable,
    });
    expect(changers()).toEqual(data.view.suppliers.map((s) => `Cambia l’immagine di ${s.name}`));
    expect(outlet.textContent).toContain(TRADES[supplier.trade]);
    renderCondo(outlet, {
      kind: 'ready',
      view: data.view,
      actions: {} as never,
      writable: false,
      avatarOf: readOnly,
    });
    expect(changers()).toEqual([]);
    expect(outlet.querySelectorAll('.condo-avatar')).toHaveLength(data.view.suppliers.length);
  });

  it('Cronologia puts who made it before their name; Robin has the bird', () => {
    renderNotifications(outlet, {
      today: '2026-11-30',
      onUndo: () => Promise.resolve('undone'),
      toast: vi.fn(),
      avatarOf: readOnly,
      operations: [
        {
          id: 'op-1',
          at: '2026-11-30T10:00:00.000Z',
          who: 'Elena',
          whoId: 'u-1',
          summary: 'Fatto a mano',
          automatic: false,
          undoable: false,
        },
        {
          id: 'op-2',
          at: '2026-11-30T10:30:00.000Z',
          who: 'Robin',
          whoId: 'auto',
          summary: 'Fatto da Robin',
          automatic: true,
          undoable: false,
        },
      ],
    });
    const faces = [...outlet.querySelectorAll('.list-detail .log-avatar')];
    // A person with the initial has a circle too (the base style of `.avatar`).
    expect(shellCss).toMatch(
      /\.avatar:where\(:not\(\.avatar-robin, \.avatar-photo\)\) \{[^}]*--secondario-tenue[^}]*--testo-primario/,
    );
    const colours = ['avatar-senape', 'avatar-indaco'];
    expect(colours.map((c) => faces.some((f) => f.classList.contains(c)))).toEqual([true, true]);
    expect(faces.every((f) => f.getAttribute('aria-hidden') === 'true')).toBe(true);
    // A change of a person never repaints Robin's bird.
    refreshAvatars(document, { kind: 'user', id: 'auto' }, { kind: 'robin', color: 'cielo' });
    refreshAvatars(document, { kind: 'user', id: 'u-1' }, { kind: 'initial' });
    const robin = faces.find((f) => f.classList.contains('avatar-indaco'));
    expect(robin?.classList.contains('avatar-indaco')).toBe(true);
    const person = faces.find((f) => f !== robin);
    expect(person?.textContent).toBe('E');
    expect([...(person?.classList ?? [])].some((c) => c.startsWith('avatar-r'))).toBe(false);
  });
});
