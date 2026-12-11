/**
 * Which view the window opens (plan 97): pure, so the rules are tested without a window. The
 * demos (`#utenze-demo`, `#primo-avvio`, the frame in the browser) are of development builds only;
 * the installed app always goes through the first start, which checks the saved folder.
 */
export type BootView = 'shell' | 'first-run' | 'first-run-other' | 'utenze-demo' | 'version';

export function bootView(input: {
  dev: boolean;
  tauri: boolean;
  hash: string;
  folder: string | undefined;
}): BootView {
  const { dev, tauri, hash, folder } = input;
  const frame = hash.startsWith('#/');
  if (dev && hash === '#utenze-demo') return 'utenze-demo';
  // «Scegli un'altra cartella» of the Home: also in the installed app.
  if (hash === '#primo-avvio-altra' && (tauri || dev)) return 'first-run-other';
  if (!tauri) {
    // Outside the app there is no folder: only invented data, of development builds only.
    if (dev && frame) return 'shell';
    if (dev && hash === '#primo-avvio') return 'first-run';
    return 'version';
  }
  // The return from the first start (`onReady`). Without a folder the frame would show invented
  // data: never in the installed app.
  if (frame && (folder !== undefined || dev)) return 'shell';
  return 'first-run';
}
