import { hashBytes } from '@bollette/core';
import type { FsBackend } from './tauri-store';

/**
 * An in-memory file system with absolute `/` paths that tells NFC and NFD names apart (like ext4
 * and NTFS), and that fails the way the Tauri file plugin does: with an error for a missing file.
 */
export class MemoryFs implements FsBackend {
  readonly files = new Map<string, Uint8Array>();
  readonly dirs = new Set<string>(['/']);
  /** The system trash, by the path each file had. */
  readonly trash = new Map<string, Uint8Array>();

  private parent(path: string): string {
    return path.slice(0, path.lastIndexOf('/')) || '/';
  }

  /** Puts a file on "disk" directly, creating its folders (tests, and the trial folder). */
  put(path: string, content: string | Uint8Array): void {
    this.mkdirSync(this.parent(path));
    this.files.set(path, typeof content === 'string' ? new TextEncoder().encode(content) : content);
  }

  /** The names directly inside `dir`, sorted, NFC-normalised. */
  names(dir: string): string[] {
    return [...this.files.keys(), ...this.dirs]
      .filter((path) => path !== '/' && this.parent(path) === dir)
      .map((path) => path.slice(path.lastIndexOf('/') + 1).normalize('NFC'))
      .sort();
  }

  private mkdirSync(path: string): void {
    if (this.files.has(path)) throw new Error(`File exists: ${path}`);
    if (path !== '/') this.mkdirSync(this.parent(path));
    this.dirs.add(path);
  }

  private file(path: string): Uint8Array {
    const bytes = this.files.get(path);
    if (bytes === undefined) throw new Error(`failed to open file at path: ${path}`);
    return bytes;
  }

  async readText(path: string): Promise<string> {
    // The plugin decodes with TextDecoder, which drops a byte order mark.
    return new TextDecoder().decode(this.file(path));
  }

  async writeText(path: string, text: string): Promise<void> {
    if (!this.dirs.has(this.parent(path)) || this.dirs.has(path)) {
      throw new Error(`failed to open file at path: ${path}`);
    }
    this.files.set(path, new TextEncoder().encode(text));
  }

  async rename(from: string, to: string): Promise<void> {
    const bytes = this.file(from);
    this.files.delete(from);
    this.files.set(to, bytes);
  }

  async readDir(path: string): Promise<{ name: string; isFile: boolean; isDirectory: boolean }[]> {
    if (!this.dirs.has(path)) throw new Error(`failed to read directory at path: ${path}`);
    const entries = [...this.files.keys(), ...this.dirs].filter(
      (entry) => entry !== '/' && this.parent(entry) === path,
    );
    return entries.map((entry) => ({
      name: entry.slice(entry.lastIndexOf('/') + 1),
      isFile: this.files.has(entry),
      isDirectory: this.dirs.has(entry),
    }));
  }

  async readBytes(path: string): Promise<Uint8Array> {
    return this.file(path);
  }

  async size(path: string): Promise<number> {
    return this.file(path).length;
  }

  async mkdir(path: string): Promise<void> {
    this.mkdirSync(path);
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.dirs.has(path);
  }

  async moveIfHash(
    from: string,
    to: string,
    fileHash: string,
  ): Promise<'moved' | 'not-the-file' | 'file-exists'> {
    if (!this.dirs.has(this.parent(to))) throw new Error(`failed to open file at path: ${to}`);
    if ((await hashBytes(this.file(from))) !== fileHash) return 'not-the-file';
    if (await this.exists(to)) return 'file-exists';
    await this.rename(from, to);
    return 'moved';
  }

  /** The same checks as `trash_checked` (trash_pdf.rs); there are no links in memory. */
  async trashIfFiled(
    from: string,
    kept: string,
    fileHash: string,
  ): Promise<'trashed' | 'not-the-file' | 'no-copy'> {
    const [bytes, copy] = [this.file(from), this.file(kept)];
    const group = this.parent(this.parent(this.parent(from)));
    const [source, target] = [from, kept].map((p) =>
      p
        .slice(group.length + 1)
        .toLowerCase()
        .split('/'),
    );
    if (
      !kept.startsWith(`${group}/`) ||
      source?.[1] !== 'da_smistare' ||
      target?.[1] !== 'bollette' ||
      ![from, kept].every((p) => p.toLowerCase().endsWith('.pdf')) ||
      [...source, ...target].some((p) => p === '_app' || p === 'riservato_proprietari')
    ) {
      throw new Error('path-forbidden');
    }
    if (copy.length === 0 || (await hashBytes(copy)) !== fileHash) return 'no-copy';
    if ((await hashBytes(bytes)) !== fileHash) return 'not-the-file';
    this.files.delete(from);
    this.trash.set(from, bytes);
    return 'trashed';
  }

  async writeNew(path: string, bytes: Uint8Array): Promise<void> {
    if (!this.dirs.has(this.parent(path)) || (await this.exists(path))) {
      throw new Error(`failed to open file at path: ${path}: File exists (os error 17)`);
    }
    this.files.set(path, bytes);
  }
}
