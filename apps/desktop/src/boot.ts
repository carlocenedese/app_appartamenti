/**
 * Which view the window opens (plan 97): pure, so the rules are tested without a window. The
 * demos (`#utenze-demo`, `#primo-avvio`, the frame in the browser) are of development builds only;
 * the installed app always goes through the first start, which checks the saved folder.
 */
export type BootView = 'shell' | 'first-run' | 'first-run-other' | 'utenze-demo' | 'version';

export function bootView(input: { dev: boolean; tauri: boolean; hash: string }): BootView {
  const { dev, tauri, hash } = input;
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
  // The installed app reaches the frame only through the first start, which checks the folder and
  // keeps the page of the address (a reload of the window). Development builds go straight there.
  if (frame && dev) return 'shell';
  return 'first-run';
}

/** `run` on the first call only: the frame is mounted once, however often `onReady` comes. */
export function once<A extends unknown[]>(run: (...args: A) => void): (...args: A) => void {
  let done = false;
  return (...args) => {
    if (done) return;
    done = true;
    run(...args);
  };
}
