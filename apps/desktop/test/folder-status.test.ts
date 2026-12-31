import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadOnlyCode, ReadOnlyReason } from '@bollette/core';
import { localTime, renderFolderStatus } from '../src/folder-status';
import type { FolderActions, ForkVersion } from '../src/folder-status';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const reason = (code: ReadOnlyCode, paths = ['_app/dati/bill/b1.json']): ReadOnlyReason => ({
  code,
  paths,
});
const versions: ForkVersion[] = [
  { opId: 'op-a', who: 'Elena', at: '2026-11-23T10:02:00.000Z', summary: 'Canone cambiato.' },
  { opId: 'op-b', who: 'paolo', at: '2026-11-23T10:05:00.000Z', summary: 'Canone corretto.' },
];

const makeActions = () => ({
  recheck: vi.fn<() => void>(),
  raise: vi.fn<() => Promise<void>>(() => Promise.resolve()),
  repair: vi.fn<(paths: readonly string[]) => Promise<'repaired' | 'refused' | 'failed' | 'both'>>(
    () => Promise.resolve('repaired'),
  ),
  canKeep: true,
  versions: vi.fn<(path: string) => Promise<ForkVersion[]>>(() => Promise.resolve(versions)),
  keep: vi.fn<(path: string, opId: string) => Promise<void>>(() => Promise.resolve()),
  setAside: vi.fn<() => Promise<'set-aside' | 'none' | 'not-safe' | 'not-moved'>>(() =>
    Promise.resolve('set-aside'),
  ),
});

let root: HTMLElement;
let actions: ReturnType<typeof makeActions>;
let toast: ReturnType<typeof vi.fn<(text: string) => void>>;
beforeEach(() => {
  root = document.createElement('div');
  actions = makeActions();
  toast = vi.fn();
});
function render(...reasons: ReadOnlyReason[]) {
  renderFolderStatus(root, { reasons, actions, toast });
}
const button = (name: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === name) as HTMLButtonElement;
const titles = () => [...root.querySelectorAll('.banner-title')].map((p) => p.textContent);

describe('localTime', () => {
  it('writes day and time of this computer', () => {
    // 10:00 UTC is the same day from Los Angeles to Auckland.
    expect(localTime('2026-11-23T10:00:00.000Z')).toMatch(/^23\/11\/2026 \d\d:\d\d$/);
  });
});

describe('renderFolderStatus', () => {
  it('draws nothing for a writable folder', () => {
    render();
    expect(root.children).toHaveLength(0);
  });

  it('draws one banner per reason, in the order given, with its tone', () => {
    render(
      reason('newer-format', ['_app/workspace.json']),
      reason('conflict-copies'),
      reason('diverged'),
    );
    expect(titles()).toEqual([
      'Questa cartella usa un formato più nuovo: Robin la apre in sola lettura.',
      'Dropbox ha creato delle copie in conflitto.',
      'Alcuni dati non sono ancora come dice il registro.',
    ]);
    expect([...root.querySelectorAll('.banner')].map((b) => b.className)).toEqual([
      'banner banner-neutral',
      'banner banner-problem',
      'banner banner-attention',
    ]);
    // Never the text of the command line.
    expect(root.textContent).not.toContain('pnpm');
  });

  it('counts the files and lists them for who fixes them by hand', () => {
    render(reason('conflict-copies', ['_app/dati/a (copia).json', '_app/dati/b (copia).json']));
    expect(root.querySelector('.banner-detail')?.textContent).toMatch(/^2 copie in _app/);
    expect([...root.querySelectorAll('.banner-files li')].map((li) => li.textContent)).toEqual([
      '_app/dati/a (copia).json',
      '_app/dati/b (copia).json',
    ]);
    button('Ricontrolla').click();
    expect(actions.recheck).toHaveBeenCalledOnce();
  });

  it('sends to the settings to update the app', () => {
    render(reason('newer-data'));
    const update = root.querySelector('a.btn') as HTMLAnchorElement;
    expect(update.textContent).toBe('Aggiorna');
    expect(update.getAttribute('href')).toBe('#/impostazioni');
  });

  it('raises the data format only when it is the one reason', async () => {
    render(reason('older-format', ['_app/workspace.json']), reason('diverged'));
    expect(button('Aggiorna i dati')).toBeUndefined();
    render(reason('older-format', ['_app/workspace.json']));
    button('Aggiorna i dati').click();
    expect(button('Aggiorna i dati').disabled).toBe(true);
    await flush();
    expect(actions.raise).toHaveBeenCalledOnce();
    expect(toast).toHaveBeenCalledWith('Dati della cartella aggiornati.');
    expect(actions.recheck).toHaveBeenCalledOnce();
  });

  it('repairs the diverged records, and says so when some cannot be repaired', async () => {
    render(reason('diverged', ['p1', 'p2']));
    button('Ripara').click();
    await flush();
    expect(actions.repair).toHaveBeenCalledWith(['p1', 'p2']);
    expect(toast).toHaveBeenCalledWith('Cartella riparata.');
    expect(actions.recheck).toHaveBeenCalledOnce();

    actions.repair.mockResolvedValueOnce('refused');
    toast.mockClear();
    render(reason('diverged'));
    button('Ripara').click();
    await flush();
    expect(toast).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')?.textContent).toMatch(/non si possono riparare/);
    expect(button('Ripara').disabled).toBe(false);
  });

  it('shows a fixed message when an action fails, never the error', async () => {
    actions.repair.mockRejectedValueOnce(new Error('/percorso/segreto'));
    render(reason('diverged'));
    button('Ripara').click();
    await flush();
    expect(root.textContent).not.toContain('segreto');
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      'Non è stato possibile riparare la cartella. Riprova tra poco.',
    );
  });

  describe('a damaged file of the change log (STORE-4)', () => {
    const FILE = '_app/journal/20261102T100000000Z-u9-zzz.json';
    const damaged = (canSetAside: boolean): ReadOnlyReason => ({
      code: 'damaged-journal',
      paths: [FILE],
      ...(canSetAside ? { canSetAside } : {}),
    });
    const buttons = () => [...root.querySelectorAll('button')].map((b) => b.textContent);
    /** The buttons on the right of the banner: at most one (REGOLE §4 «Avvisi»). */
    const onTheRight = () => [...root.querySelectorAll('.banner > .btn')].map((b) => b.textContent);
    const files = () => root.querySelector<HTMLDetailsElement>('details.banner-files');
    const NOT_MOVED = 'Non è stato possibile mettere da parte il file. Riprova tra poco.';

    it('stays with «Ricontrolla» alone when it is not safe to set aside, in words true without Dropbox', () => {
      render(damaged(false));
      expect(buttons()).toEqual(['Ricontrolla']);
      expect(files()?.open).toBe(false);
      expect(root.querySelector('.banner-detail')?.textContent).toBe(
        'Aspetta che finisca la sincronizzazione e ricontrolla. Se resta, ripristinalo, senza cancellarlo, da una versione precedente (per esempio dalla cronologia delle versioni di Dropbox) o da una copia di sicurezza.',
      );
      button('Ricontrolla').click();
      expect(actions.recheck).toHaveBeenCalledOnce();
      expect(actions.setAside).not.toHaveBeenCalled();
    });

    it('offers «Metti da parte» under the name of the file, and says before the click what follows', async () => {
      render(damaged(true));
      // One button on the right; the other in the text, in view under the file it moves.
      expect(onTheRight()).toEqual(['Ricontrolla']);
      expect(files()?.open).toBe(true);
      expect([...(files()?.children ?? [])].map((part) => part.tagName)).toEqual([
        'SUMMARY',
        'UL',
        'BUTTON',
      ]);
      expect([...root.querySelectorAll('.banner-files li')].map((li) => li.textContent)).toEqual([
        FILE,
      ]);
      expect(files()?.querySelector('button')?.textContent).toBe('Metti da parte');
      // Tied to the list of the files it moves, for the screen reader.
      expect(button('Metti da parte').getAttribute('aria-describedby')).toBe(
        files()?.querySelector('ul')?.id,
      );
      expect(files()?.querySelector('ul')?.id).not.toBe('');
      expect(root.querySelector('.banner-detail')?.textContent).toBe(
        "Aspetta che finisca la sincronizzazione e ricontrolla. Se resta, mettilo da parte: Robin lo sposta fuori dal registro senza cancellarlo; poi controlla l'ultima modifica che avevi fatto e, se manca, rifalla.",
      );
      button('Metti da parte').click();
      expect(button('Metti da parte').disabled).toBe(true);
      await flush();
      expect(actions.setAside).toHaveBeenCalledOnce();
      expect(toast).toHaveBeenCalledWith('File messo da parte.');
      expect(actions.recheck).toHaveBeenCalledOnce();
    });

    it('counts the files in its words when they are several', async () => {
      const two: ReadOnlyReason = { ...damaged(true), paths: [FILE, '_app/journal/b.json'] };
      render(two);
      expect(root.querySelector('.banner-detail')?.textContent).toBe(
        'Aspetta che finisca la sincronizzazione e ricontrolla. Se restano, mettili da parte: Robin li sposta fuori dal registro senza cancellarli; poi controlla le ultime modifiche che avevi fatto e, se ne manca una, rifalla.',
      );
      // One button for all: they move all or none.
      expect(buttons().filter((label) => label === 'Metti da parte')).toHaveLength(1);
      button('Metti da parte').click();
      await flush();
      expect(toast).toHaveBeenCalledWith('2 file messi da parte.');

      actions.setAside.mockResolvedValueOnce('not-moved');
      render(two);
      button('Metti da parte').click();
      await flush();
      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        'Non è stato possibile mettere da parte tutti i file. Riprova tra poco.',
      );
    });

    it('only checks again when nothing was moved: the file is sound now, or no longer safe to move', async () => {
      for (const result of ['none', 'not-safe'] as const) {
        actions.setAside.mockResolvedValueOnce(result);
        render(damaged(true));
        button('Metti da parte').click();
        await flush();
      }
      expect(toast).not.toHaveBeenCalled();
      expect(actions.recheck).toHaveBeenCalledTimes(2);
    });

    it('says under the banner when the file could not be moved, never the error', async () => {
      actions.setAside.mockResolvedValueOnce('not-moved');
      render(damaged(true));
      button('Metti da parte').click();
      await flush();
      expect(root.querySelector('[role="alert"]')?.textContent).toBe(NOT_MOVED);
      expect(button('Metti da parte').disabled).toBe(false);

      actions.setAside.mockRejectedValueOnce(new Error('/percorso/segreto'));
      button('Metti da parte').click();
      await flush();
      expect(root.querySelector('[role="alert"]')?.textContent).toBe(NOT_MOVED);
      expect(root.textContent).not.toContain('segreto');
      expect(toast).not.toHaveBeenCalled();
      expect(actions.recheck).not.toHaveBeenCalled();
    });

    it('does not offer it where the folder has no way to move files', () => {
      const plain: FolderActions = { ...actions };
      delete plain.setAside;
      renderFolderStatus(root, { reasons: [damaged(true)], actions: plain, toast });
      expect(buttons()).toEqual(['Ricontrolla']);
      expect(files()?.open).toBe(false);
      expect(root.querySelector('.banner-detail')?.textContent).toContain('ripristinalo');
    });
  });

  it('lets the person choose the version to keep of a record changed in two places', async () => {
    document.body.append(root);
    render(reason('forked', ['_app/dati/contract/c1.json', '_app/dati/bill/b2.json']));
    expect(root.querySelector('.banner-detail')?.textContent).toMatch(/^2 dati: scegli/);
    button('Scegli la versione').click();
    await flush();
    expect(actions.versions).toHaveBeenCalledWith('_app/dati/contract/c1.json');
    expect(button('Scegli la versione')).toBeUndefined();
    expect(root.querySelector('.fork-panel h2')?.textContent).toBe('Scegli la versione da tenere');
    expect(root.querySelector<HTMLElement>('.fork-panel h2')?.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(root.querySelector('.fork-panel h2'));
    const cards = [...root.querySelectorAll('.fork-version')];
    expect(cards.map((c) => c.querySelector('.fork-who')?.textContent)).toEqual([
      'EElena',
      'Ppaolo',
    ]);
    expect(cards[1]?.querySelector('.fork-summary')?.textContent).toBe('Canone corretto.');
    const keep = cards[1]?.querySelector('button') as HTMLButtonElement;
    expect(keep.getAttribute('aria-label')).toMatch(
      /^Tieni questa: la versione di paolo del 23\/11\/2026 /,
    );
    keep.click();
    await flush();
    expect(actions.keep).toHaveBeenCalledWith('_app/dati/contract/c1.json', 'op-b');
    expect(toast).toHaveBeenCalledWith('Versione tenuta.');
    expect(actions.recheck).toHaveBeenCalledOnce();
    root.remove();
  });

  it('tells a folder that does not answer from a refusal of the core', async () => {
    actions.repair.mockResolvedValueOnce('failed');
    render(reason('diverged'));
    button('Ripara').click();
    await flush();
    expect(root.querySelector('[role="alert"]')?.textContent).toMatch(/^Robin non è riuscito/);
  });

  it('says both things when some data were refused and some could not be written', async () => {
    actions.repair.mockResolvedValueOnce('both');
    render(reason('diverged'));
    button('Ripara').click();
    await flush();
    const text = root.querySelector('[role="alert"]')?.textContent ?? '';
    expect(text).toMatch(/^Robin non è riuscito a completare/);
    expect(text).toContain('serve sistemarli a mano');
  });

  it('ignores the versions that arrive after «Ricontrolla»', async () => {
    let answer: (v: ForkVersion[]) => void = () => undefined;
    actions.versions.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    render(reason('forked'));
    button('Scegli la versione').click();
    button('Ricontrolla').click();
    answer([]);
    await flush();
    expect(actions.recheck).toHaveBeenCalledOnce();
  });

  it('writes the singular for one file or one copy', () => {
    render(reason('conflict-copies'), reason('unreadable-files'));
    const details = [...root.querySelectorAll('.banner-detail')].map((d) => d.textContent);
    expect(details[0]).toMatch(/^1 copia in _app: Robin non la usa\. Confrontala/);
    expect(details[1]).toMatch(/^1 file\. Chiudi i programmi che possono tenere aperti i file /);
  });

  it('keeps the choice open when it could not be saved', async () => {
    actions.keep.mockRejectedValueOnce(new Error('rev'));
    render(reason('forked'));
    button('Scegli la versione').click();
    await flush();
    (root.querySelector('.fork-version button') as HTMLButtonElement).click();
    await flush();
    expect(actions.recheck).not.toHaveBeenCalled();
    expect(root.querySelector('.fork-panel [role="alert"]')?.textContent).toMatch(/^Non è stato/);
    expect(
      [...root.querySelectorAll('.fork-version button')].every(
        (b) => !(b as HTMLButtonElement).disabled,
      ),
    ).toBe(true);
  });

  it('says so when the versions cannot be read', async () => {
    actions.versions.mockRejectedValueOnce(new Error('x'));
    render(reason('forked'));
    button('Scegli la versione').click();
    await flush();
    expect(root.querySelector('.fork-panel [role="alert"]')?.textContent).toBe(
      'Non è stato possibile leggere le versioni. Usa «Ricontrolla».',
    );
    button('Ricontrolla').click();
    expect(actions.recheck).toHaveBeenCalledOnce();
  });

  it('keeps the focus on the button when an action fails', async () => {
    actions.repair.mockRejectedValueOnce(new Error('x'));
    document.body.append(root);
    render(reason('diverged'));
    button('Ripara').focus();
    button('Ripara').click();
    await flush();
    expect(document.activeElement).toBe(button('Ripara'));
    root.remove();
  });

  it('never shows the command line, also for a record changed in two places', () => {
    render(reason('forked'), reason('older-format', ['_app/workspace.json']));
    expect(root.textContent).not.toContain('pnpm');
    // With other reasons the data are raised later: no button, and the text says so.
    expect(button('Aggiorna i dati')).toBeUndefined();
    expect(root.textContent).toContain('dopo aver sistemato gli altri avvisi');
  });

  it('offers no choice when nobody is chosen on this computer, and says why', async () => {
    const blind = { ...actions, canKeep: false };
    renderFolderStatus(root, { reasons: [reason('forked')], actions: blind, toast });
    button('Scegli la versione').click();
    await flush();
    expect(button('Tieni questa')).toBeUndefined();
    expect(root.textContent).toContain('Robin deve sapere chi sei');
  });

  it('rechecks when the record was chosen meanwhile on another computer', async () => {
    actions.versions.mockResolvedValueOnce([]);
    render(reason('forked'));
    button('Scegli la versione').click();
    await flush();
    expect(actions.recheck).toHaveBeenCalledOnce();
  });

  it('says so when the folder could not be checked', () => {
    renderFolderStatus(root, { reasons: [], assessFailed: true, actions, toast });
    expect(titles()).toEqual(['Non riesco a controllare la cartella.']);
    button('Ricontrolla').click();
    expect(actions.recheck).toHaveBeenCalledOnce();
  });
});
