/**
 * `TauriStore`: the `Store` of the core on the folder the user picked, through the official Tauri
 * file plugin. It does what `FsStore` (packages/store-fs) does with `node:fs`, which the webview
 * does not have. The file operations come in as an `FsBackend`, so tests use an in-memory one.
 *
 * Permissions (see docs/rules/disco-app.md): the app has no static file scope. The folder dialog
 * adds the picked folder, recursively, to the file plugin's scope at runtime, and the
 * persisted-scope plugin restores it after a restart.
 */
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  exists,
  mkdir,
  readDir,
  readFile,
  readTextFile,
  rename,
  stat,
  writeFile,
  writeTextFile,
} from '@tauri-apps/plugin-fs';
import {
  FILE_ACCESS_CODES,
  FileAccessError,
  MalformedJsonError,
  assertSafeRelPath,
} from '@bollette/core';
import type { FileAccessCode, Store } from '@bollette/core';

/**
 * The file operations `TauriStore` uses, on absolute paths. Nothing deletes: only `trashIfFiled`
 * takes a file away, into the system trash.
 */
export interface FsBackend {
  readText(path: string): Promise<string>;
  writeText(path: string, text: string): Promise<void>;
  /** Replaces `to` when it exists (Rust's `std::fs::rename` does, on Windows too). */
  rename(from: string, to: string): Promise<void>;
  readDir(path: string): Promise<{ name: string; isFile: boolean; isDirectory: boolean }[]>;
  readBytes(path: string): Promise<Uint8Array>;
  /** R1-N4: the size in bytes, from the file's metadata (an online-only file is not downloaded). */
  size(path: string): Promise<number>;
  /** Creates the folder and its missing parents. */
  mkdir(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  /** Creates the file with these bytes; fails, writing nothing, when anything is at `path`. */
  writeNew(path: string, bytes: Uint8Array): Promise<void>;
  /**
   * Plan 80 (R502): moves the PDF `from` to `to`, whose folder exists, only when its SHA-256 is
   * `fileHash`, reading and moving in one step; never over another file. `busy`: another program
   * holds `from` open (Windows); nothing is created at `to`.
   */
  moveIfHash(
    from: string,
    to: string,
    fileHash: string,
  ): Promise<'moved' | 'not-the-file' | 'file-exists' | 'reserved-left' | 'busy'>;
  /**
   * R610: puts in the system trash the PDF `from` of a Da_smistare, only when its SHA-256 is
   * `fileHash` and the file filed at `kept`, another one, has the same; checked and trashed in one
   * step. On an error the file stays.
   */
  trashIfFiled(
    from: string,
    kept: string,
    fileHash: string,
  ): Promise<'trashed' | 'not-the-file' | 'no-copy'>;
}

/** The real backend: the Tauri file plugin. */
export const tauriFsBackend: FsBackend = {
  readText: (path) => readTextFile(path),
  writeText: (path, text) => writeTextFile(path, text),
  rename: (from, to) => rename(from, to),
  readDir: (path) => readDir(path),
  readBytes: (path) => readFile(path),
  size: async (path) => (await stat(path)).size,
  mkdir: (path) => mkdir(path, { recursive: true }),
  exists: (path) => exists(path),
  // R403: opened with `create_new` (O_EXCL), never over an existing file.
  writeNew: (path, bytes) => writeFile(path, bytes, { createNew: true }),
  // The app's own command (plan 80): the file plugin cannot read and move in one step.
  moveIfHash: (from, to, fileHash) => invoke('move_pdf', { from, to, fileHash }),
  trashIfFiled: (from, kept, fileHash) => invoke('trash_pdf', { from, kept, fileHash }),
};

/**
 * Asks the user for a folder. `recursive: true` makes the dialog plugin add the whole folder, not
 * just its top level, to the file plugin's scope. `null` when the user cancels.
 */
export async function pickFolder(): Promise<string | null> {
  return open({ directory: true, recursive: true, multiple: false });
}

/**
 * True for a folder too broad to be the folder of a group: a root (`/`, `C:\`, `~`, a network
 * share `\\server\share`), a home folder (`/Users/<name>`, `/home/<name>`, `C:\Users\<name>`,
 * `/root`), a folder that holds the homes, or a mount point (`/Volumes/<disk>`, `/mnt/<x>`,
 * `/media/<x>`). The long forms `\\?\C:\…`, `\\?\UNC\…` and `/System/Volumes/Data/…` count as
 * the short ones. The dialog has already added the folder to the file scope by then
 * (persisted-scope keeps it): refusing it stops the app from using it; taking it out of the scope
 * needs a Rust command.
 * shortcut: the usual places only, by name; a home elsewhere (a renamed or network one) passes.
 */
export function isTooBroadFolder(folder: string): boolean {
  let path = folder.trim();
  if (/^~[\\/]*$/.test(path)) return true;
  path = path.replace(/^[\\/]{2}[?.][\\/](UNC[\\/])?/i, (_, unc?: string) =>
    unc === undefined ? '' : '\\\\',
  );
  let parts = path.split(/[\\/]+/).filter((part) => part !== '');
  if (/^[\\/]{2}[^\\/]/.test(path)) return parts.length <= 2; // \\server\share
  const drive = /^[A-Za-z]:$/.test(parts[0] ?? '');
  if (drive) parts = parts.slice(1);
  else if (parts.slice(0, 3).join('/').toLowerCase() === 'system/volumes/data')
    parts = parts.slice(3);
  if (parts.length === 0) return true;
  const top = (parts[0] ?? '').toLowerCase();
  const mounts = drive ? ['users'] : ['users', 'home', 'volumes', 'mnt', 'media'];
  if (parts.length <= 2 && mounts.includes(top)) return true;
  const rest = parts.join('/').toLowerCase();
  return !drive && (rest === 'root' || rest === 'var/root');
}

const TEMP_PREFIX = '.tmp-';

/** The waits before each new attempt of a rename that failed (Windows: a busy target). */
const RENAME_RETRY_MS = [20, 50, 100, 200, 400];

/**
 * The code of a failure of the file plugin. Its errors are strings with the OS error number:
 * 13 (Unix) and 5 (Windows) are a refused access, 32 and 33 a file held open by another program
 * on Windows (sharing or lock violation). shortcut: matched on the message text; to be checked on
 * a real Windows machine (revisione 2026-11-18).
 */
function accessCode(error: unknown): FileAccessCode {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && (FILE_ACCESS_CODES as readonly string[]).includes(code)) {
    return code as FileAccessCode;
  }
  const text = String(error);
  if (/os error (?:32|33)\b/.test(text)) return 'EBUSY';
  if (/os error (?:5|13)\b/.test(text)) return 'EACCES';
  return 'unknown';
}
const BYTE_ORDER_MARK = '﻿';

/**
 * A `Store` on the folder `root` (an absolute path as the dialog gives it). Same rules as
 * `FsStore`: NFC paths checked with `assertSafeRelPath`, names found in either spelling (NFC or
 * NFD), writes to a `.tmp-<uuid>` file in the same folder renamed over the target.
 *
 * shortcut: the file plugin has no fsync, so a power cut right after the rename may leave an
 * empty or old file on some file systems; a Rust command with `sync_all` would close that.
 * A failed rename leaves its `.tmp-*` file (the app has no permission to delete); `list` hides it.
 */
export class TauriStore implements Store {
  private readonly root: string;
  private readonly sep: string;

  constructor(
    root: string,
    private readonly fs: FsBackend,
  ) {
    // A Windows path (drive or UNC) gets backslashes, like the dialog returns it.
    this.sep = /^(?:[A-Za-z]:\\|\\\\)/.test(root) ? '\\' : '/';
    this.root = root.length > 1 && root.endsWith(this.sep) ? root.slice(0, -1) : root;
  }

  async readJson(path: string): Promise<unknown | undefined> {
    const { rel, file } = await this.locate(path);
    if (!(await this.fs.exists(file))) return undefined;
    let text: string;
    try {
      text = await this.fs.readText(file);
    } catch (error) {
      // The file is there but cannot be read now (permissions, held open, offline Dropbox file).
      // Text that is not UTF-8 is a damaged file, not one that cannot be reached.
      if (/utf-?8/i.test(String(error))) throw new MalformedJsonError(rel);
      // No `cause`: the plugin's message has the absolute path, which can hold the user's name.
      throw new FileAccessError(rel, accessCode(error));
    }
    try {
      return JSON.parse(text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text);
    } catch (error) {
      throw new MalformedJsonError(rel, { cause: error });
    }
  }

  async writeJsonAtomic(path: string, value: unknown): Promise<void> {
    // Serialise first: a value that cannot be written must not create folders or files.
    const json = JSON.stringify(value, null, 2);
    if (json === undefined) throw new TypeError('Value cannot be written as JSON');

    const { rel, file } = await this.locate(path);
    const dir = file.slice(0, file.lastIndexOf(this.sep));
    await this.fs.mkdir(dir);
    const temp = `${dir}${this.sep}${TEMP_PREFIX}${crypto.randomUUID()}`;
    await this.fs.writeText(temp, `${json}\n`);
    await this.renameOver(temp, file, rel);
  }

  /**
   * Plan 90 (R516): writes `bytes` in place of the file `path` through a new `.tmp-<uuid>` file
   * (`createNew`) in the folder `tempDir`, renamed over it. Only for an Excel Robin made, once its
   * old bytes are kept; `tempDir` is its folder of versions in `_app`, so a `.tmp-` file left by a
   * failure is never in the person's folders (the same picked folder, so the rename stays one
   * step). Fails with `FileAccessError` or a `RangeError` for an unsafe path.
   */
  async replaceFile(path: string, bytes: Uint8Array, tempDir: string): Promise<void> {
    const temp = `${tempDir}/${TEMP_PREFIX}${crypto.randomUUID()}`;
    const written = await this.writeNewFile(temp, bytes);
    const { rel, file } = await this.locate(path);
    if (written !== 'written') throw new FileAccessError(rel, 'unknown');
    await this.renameOver((await this.locate(temp)).file, file, rel);
  }

  private async renameOver(temp: string, file: string, rel: string): Promise<void> {
    // Windows refuses a rename over a file that Dropbox, an antivirus or Excel holds open: try
    // again a few times over about a second before giving up (revisione 2026-11-18, G8).
    for (let attempt = 0; ; attempt++) {
      try {
        await this.fs.rename(temp, file);
        return;
      } catch (error) {
        const wait = RENAME_RETRY_MS[attempt];
        if (wait === undefined) throw new FileAccessError(rel, accessCode(error));
        await new Promise((done) => setTimeout(done, wait));
      }
    }
  }

  async list(dir: string): Promise<string[]> {
    // `''` is refused here as by every other operation: only `listFolders` reads the root.
    if (dir === '') assertSafeRelPath(dir);
    return this.names(dir, (entry) => entry.isFile);
  }

  /** The folders in `dir` (plan 74); `''` is the folder of the group itself. */
  async listFolders(dir: string): Promise<string[]> {
    return this.names(dir, (entry) => entry.isDirectory);
  }

  /** `absolute` as a path of the group, or `undefined` outside it (plan 74). */
  relativePath(absolute: string): string | undefined {
    // The dialog may give NFD (macOS) or another case of the drive and folders (Windows).
    const fold = (p: string): string =>
      this.sep === '\\' ? p.normalize('NFC').toLowerCase() : p.normalize('NFC');
    const path = absolute.normalize('NFC');
    const prefix = `${this.root.normalize('NFC')}${this.sep}`;
    if (!fold(path).startsWith(fold(prefix))) return undefined;
    const rel = path.slice(prefix.length).split(this.sep).join('/');
    return rel === '' ? undefined : rel;
  }

  private async names(
    dir: string,
    keep: (entry: { isFile: boolean; isDirectory: boolean }) => boolean,
  ): Promise<string[]> {
    let file = this.root;
    if (dir !== '') {
      ({ file } = await this.locate(dir));
      if (!(await this.fs.exists(file))) return [];
      // `file` is below the root, so it has a parent; a file instead of a folder gives [].
      const cut = file.lastIndexOf(this.sep);
      const self = (await this.fs.readDir(file.slice(0, cut))).find(
        (entry) => entry.name === file.slice(cut + 1),
      );
      if (!self?.isDirectory) return [];
    }
    const names = (await this.fs.readDir(file))
      .filter(keep)
      .map((entry) => entry.name.normalize('NFC'))
      .filter((name) => !name.startsWith(TEMP_PREFIX));
    return [...new Set(names)].sort();
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const { file } = await this.locate(path);
    return this.fs.readBytes(file);
  }

  /** R1-N4: the size in bytes of the file at `path`, without reading it. */
  async fileSize(path: string): Promise<number> {
    const { file } = await this.locate(path);
    return this.fs.size(file);
  }

  /**
   * Plan 26 (R406): why a new file cannot go at `path`, or nothing. `file-exists` for anything at
   * the path, in either spelling (NFC or NFD), a dangling link included; `bad-default-folder` for a
   * link or a file in place of one of its folders (`readDir` does not follow links).
   */
  async newFileProblem(path: string): Promise<'file-exists' | 'bad-default-folder' | undefined> {
    const segments = path.normalize('NFC').split('/');
    assertSafeRelPath(segments.join('/'));
    let current = this.root;
    for (const [index, segment] of segments.entries()) {
      let entries;
      try {
        entries = await this.fs.readDir(current);
      } catch {
        return undefined; // A missing folder; a folder out of reach fails at the write.
      }
      const entry = entries
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
        .find((e) => e.name.normalize('NFC') === segment);
      if (entry === undefined) return undefined;
      if (index === segments.length - 1) return 'file-exists';
      if (!entry.isDirectory) return 'bad-default-folder';
      current = `${current}${this.sep}${entry.name}`;
    }
    return undefined;
  }

  /**
   * Plan 73 (R494): makes the folder `path` with its missing parents. `exists` when a folder is
   * already there (nothing written); `bad-default-folder` for a file or a link in its place.
   */
  async makeFolder(path: string): Promise<'made' | 'exists' | 'bad-default-folder'> {
    const problem = await this.newFileProblem(path);
    if (problem === 'bad-default-folder') return problem;
    const { rel, file } = await this.locate(path);
    if (problem === 'file-exists') {
      const cut = file.lastIndexOf(this.sep);
      const name = file.slice(cut + 1).normalize('NFC');
      const self = (await this.fs.readDir(file.slice(0, cut))).find(
        (entry) => entry.name.normalize('NFC') === name,
      );
      return self?.isDirectory === true ? 'exists' : 'bad-default-folder';
    }
    try {
      await this.fs.mkdir(file);
    } catch (error) {
      // No `cause`: the plugin's message has the absolute path.
      throw new FileAccessError(rel, accessCode(error));
    }
    return 'made';
  }

  /**
   * Plan 26 (R403): writes `bytes` to the new file `path`, creating its folders; never over
   * anything already there. `file-exists` only for the plugin's EEXIST (`os error 17`, or 80 and
   * 183 on Windows); a write that failed after creating the file is `write-interrupted`: the
   * partial file stays (the app cannot delete) and the user must remove it.
   * shortcut: no temporary file (the plugin has no hard links and its rename replaces).
   */
  async writeNewFile(
    path: string,
    bytes: Uint8Array,
  ): Promise<'written' | 'file-exists' | 'bad-default-folder' | 'write-interrupted'> {
    const problem = await this.newFileProblem(path);
    if (problem !== undefined) return problem;
    const { rel, file } = await this.locate(path);
    try {
      await this.fs.mkdir(file.slice(0, file.lastIndexOf(this.sep)));
    } catch (error) {
      if ((await this.newFileProblem(path)) === 'bad-default-folder') return 'bad-default-folder';
      // No `cause`: the plugin's message has the absolute path.
      throw new FileAccessError(rel, accessCode(error));
    }
    try {
      await this.fs.writeNew(file, bytes);
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === 'EEXIST' || /os error (?:17|80|183)\b/.test(String(error))) return 'file-exists';
      if ((await this.newFileProblem(path)) === 'file-exists') return 'write-interrupted';
      throw new FileAccessError(rel, accessCode(error));
    }
    return 'written';
  }

  /**
   * Plan 31: moves the file `from` to `to` (paths relative to the root), creating the folders of
   * `to`; never over anything already there (`file-exists`), never from a missing file
   * (`missing`). R315: the PDF of a registered bill goes to its folder, an undo brings it back.
   * The name `to` is first taken with an empty file created only if nothing is there (the
   * plugin's `createNew`), then the rename replaces that empty file: what another program puts
   * at `to` before is never overwritten. `reserved-left`: the rename failed after the name was
   * taken, and the empty file stays (the app cannot delete).
   * shortcut: something written into the empty file between the two steps would be replaced; a
   * rename without replace needs a Rust command.
   */
  async moveFile(
    from: string,
    to: string,
  ): Promise<'moved' | 'missing' | 'file-exists' | 'bad-default-folder' | 'reserved-left'> {
    const source = await this.locate(from);
    if (!(await this.fs.exists(source.file))) return 'missing';
    const reserved = await this.writeNewFile(to, new Uint8Array());
    if (reserved === 'write-interrupted') return 'reserved-left';
    if (reserved !== 'written') return reserved;
    const { file } = await this.locate(to);
    try {
      await this.fs.rename(source.file, file);
    } catch {
      return 'reserved-left';
    }
    return 'moved';
  }

  /**
   * Plan 80 (R502): as `moveFile`, for the PDF of a bill: moved only when the file at `from` is
   * the PDF of `fileHash` (`not-the-file` otherwise), read and moved in one step by the backend.
   * The folders of `to` are made first, so a refused move may leave a new empty folder.
   * `busy`: another program holds the PDF open (Windows): it stays at `from`, nothing is at `to`.
   */
  async moveFiled(
    from: string,
    to: string,
    fileHash: string,
  ): Promise<
    | 'moved'
    | 'missing'
    | 'not-the-file'
    | 'file-exists'
    | 'bad-default-folder'
    | 'reserved-left'
    | 'busy'
  > {
    const source = await this.locate(from);
    if (!(await this.fs.exists(source.file))) return 'missing';
    const problem = await this.newFileProblem(to);
    if (problem !== undefined) return problem;
    const { rel, file } = await this.locate(to);
    try {
      await this.fs.mkdir(file.slice(0, file.lastIndexOf(this.sep)));
    } catch (error) {
      if ((await this.newFileProblem(to)) === 'bad-default-folder') return 'bad-default-folder';
      // No `cause`: the plugin's message has the absolute path.
      throw new FileAccessError(rel, accessCode(error));
    }
    return this.fs.moveIfHash(source.file, file, fileHash);
  }

  /**
   * R610: puts in the system trash the leftover `from` of a Da_smistare whose PDF is filed at
   * `kept` with the same bytes (`fileHash`); every check is made by the backend, right before.
   * `no-copy`: nothing at `kept`, or not this PDF. Any other failure throws; the file stays.
   */
  async trashFiled(
    from: string,
    kept: string,
    fileHash: string,
  ): Promise<'trashed' | 'missing' | 'not-the-file' | 'no-copy'> {
    const source = await this.locate(from);
    const copy = await this.locate(kept);
    if (!(await this.fs.exists(source.file))) return 'missing';
    if (!(await this.fs.exists(copy.file))) return 'no-copy';
    return this.fs.trashIfFiled(source.file, copy.file, fileHash);
  }

  /** The absolute path of `path`, for the PDF reader (it accepts only paths inside the folder). */
  async absolutePath(path: string): Promise<string> {
    return (await this.locate(path)).file;
  }

  /** As `FsStore.locate`: existing names in whatever spelling, then the rest as requested. */
  private async locate(path: string): Promise<{ rel: string; file: string }> {
    const rel = path.normalize('NFC');
    assertSafeRelPath(rel);

    const segments = rel.split('/');
    let current = this.root;
    for (const [index, segment] of segments.entries()) {
      const exact = `${current}${this.sep}${segment}`;
      if (await this.fs.exists(exact)) {
        current = exact;
        continue;
      }
      const onDisk = await this.findByNfcName(current, segment);
      if (onDisk === undefined) {
        // Nothing of this segment exists, so nothing below it does either.
        return { rel, file: [current, ...segments.slice(index)].join(this.sep) };
      }
      current = `${current}${this.sep}${onDisk}`;
    }
    return { rel, file: current };
  }

  private async findByNfcName(dir: string, name: string): Promise<string | undefined> {
    // A folder that is missing or is a file has no entries to match. A path outside the scope
    // has already failed in `exists`, so the catch below only meets "not a folder".
    if (!(await this.fs.exists(dir))) return undefined;
    let entries;
    try {
      entries = await this.fs.readDir(dir);
    } catch {
      return undefined;
    }
    return entries
      .map((entry) => entry.name)
      .sort()
      .find((entry) => entry.normalize('NFC') === name);
  }
}
