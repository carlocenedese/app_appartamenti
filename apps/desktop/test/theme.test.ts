import { beforeEach, describe, expect, it } from 'vitest';
import type { SettingsBackend } from '../src/machine-settings';
import { renderAppearanceCard, setTextSize, watchTheme } from '../src/theme';
import { infoText } from './helpers/info';

function fakeMedia(matches: boolean) {
  let listeners: (() => void)[] = [];
  return {
    matches,
    addEventListener: (_type: 'change', listener: () => void) => void listeners.push(listener),
    removeEventListener: (_type: 'change', listener: () => void) => {
      listeners = listeners.filter((known) => known !== listener);
    },
    change(next: boolean) {
      this.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

function memorySettings(initial = '{}'): SettingsBackend & { text: string } {
  return {
    text: initial,
    exists: () => Promise.resolve(true),
    readText() {
      return Promise.resolve(this.text);
    },
    writeText(text: string) {
      this.text = text;
      return Promise.resolve();
    },
  };
}

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
});
const radio = (card: HTMLElement, value: string) =>
  card.querySelector(`input[value="${value}"]`) as HTMLInputElement;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('watchTheme', () => {
  it('sets the chosen theme on the root', () => {
    const theme = watchTheme(root, fakeMedia(true));
    theme.set('light');
    expect(root.dataset.theme).toBe('light');
    theme.set('dark');
    expect(root.dataset.theme).toBe('dark');
  });

  it('follows the computer only with «Come il computer», also when the computer changes', () => {
    const media = fakeMedia(true);
    const theme = watchTheme(root, media);
    theme.set('system');
    expect(root.dataset.theme).toBe('dark');
    media.change(false);
    expect(root.dataset.theme).toBe('light');
    theme.set('dark');
    media.change(false);
    expect(root.dataset.theme).toBe('dark');
  });

  it('stops following the computer once stopped', () => {
    const media = fakeMedia(true);
    const theme = watchTheme(root, media);
    theme.set('system');
    theme.stop();
    root.dataset.theme = 'light';
    media.change(true);
    expect(root.dataset.theme).toBe('light');
  });
});

describe('renderAppearanceCard', () => {
  it('shows the three choices with the current one checked', () => {
    const card = document.createElement('section');
    const theme = watchTheme(root, fakeMedia(false));
    theme.set('dark');
    renderAppearanceCard(card, { settings: memorySettings(), theme });
    expect(card.querySelector('h2')?.textContent).toBe('Aspetto');
    expect(
      [...card.querySelectorAll('fieldset')].map((f) => f.querySelector('legend')?.textContent),
    ).toEqual(['Tema', 'Dimensione del testo']);
    expect(
      [...(card.querySelector('fieldset')?.querySelectorAll('label') ?? [])].map(
        (l) => l.textContent,
      ),
    ).toEqual(['Chiaro', 'Scuro', 'Come il computer']);
    expect(radio(card, 'dark').checked).toBe(true);
    expect(card.querySelector('fieldset legend')?.textContent).toBe('Tema');
    // What the theme is for goes behind the «i» beside «Tema» (R574).
    expect(infoText(card, 'Informazioni su Tema')).toBe(
      'Vale solo per questo computer. «Come il computer» segue il tema di macOS o Windows.',
    );
    expect(card.querySelector('.setting-help')).toBeNull();
  });

  it('«Dimensione del testo»: four sizes, «Normale» unless chosen, applied at once and saved (R574)', async () => {
    const card = document.createElement('section');
    const settings = memorySettings('{"folder":"/x","theme":"dark"}');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)), root });
    const sizes = card.querySelectorAll('fieldset')[1] as HTMLElement;
    expect([...sizes.querySelectorAll('label')].map((l) => l.textContent)).toEqual([
      'Piccolo',
      'Normale',
      'Grande',
      'Molto grande',
    ]);
    expect(radio(sizes, 'normal').checked).toBe(true);
    // Its own group: choosing a size leaves the theme checked.
    expect(radio(sizes, 'large').name).not.toBe(radio(card, 'dark').name);
    radio(sizes, 'large').checked = true;
    radio(sizes, 'large').dispatchEvent(new Event('change'));
    expect(root.dataset.textSize).toBe('large');
    await flush();
    expect(JSON.parse(settings.text)).toEqual({ folder: '/x', theme: 'dark', textSize: 'large' });
    // Drawn again, the card shows the size in force.
    setTextSize(root, 'xlarge');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)), root });
    expect(radio(card, 'xlarge').checked).toBe(true);
  });

  it('applies the choice at once and saves it without losing the other settings', async () => {
    const settings = memorySettings('{"folder":"/cartella","checkUpdates":false}');
    const card = document.createElement('section');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)) });
    radio(card, 'dark').checked = true;
    radio(card, 'dark').dispatchEvent(new Event('change', { bubbles: true }));
    expect(root.dataset.theme).toBe('dark');
    await flush();
    expect(JSON.parse(settings.text)).toEqual({
      folder: '/cartella',
      checkUpdates: false,
      theme: 'dark',
    });
  });

  it('leaves alone settings that do not read, instead of writing over them', async () => {
    const broken = '{"folder":"/cartella","checkUpdates":"no"}';
    const settings = memorySettings(broken);
    const card = document.createElement('section');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)) });
    radio(card, 'dark').checked = true;
    radio(card, 'dark').dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(settings.text).toBe(broken);
    expect(root.dataset.theme).toBe('dark');
    expect(card.querySelector('[role="alert"]')?.textContent).not.toBe('');
  });

  it('leaves alone a settings file that is there but cannot be read', async () => {
    const settings = memorySettings('{"folder":"/cartella"}');
    settings.readText = () => Promise.reject(new Error('no access'));
    const card = document.createElement('section');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)) });
    radio(card, 'dark').checked = true;
    radio(card, 'dark').dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(settings.text).toBe('{"folder":"/cartella"}');
    expect(card.querySelector('[role="alert"]')?.textContent).not.toBe('');
  });

  it('keeps a setting written by a newer version', async () => {
    const settings = memorySettings('{"folder":"/cartella","nuovo":{"a":1}}');
    const card = document.createElement('section');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)) });
    radio(card, 'dark').checked = true;
    radio(card, 'dark').dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(JSON.parse(settings.text)).toEqual({
      folder: '/cartella',
      nuovo: { a: 1 },
      theme: 'dark',
    });
  });

  it('saves the first choice when there is no settings file yet', async () => {
    const settings = memorySettings();
    settings.exists = () => Promise.resolve(false);
    settings.readText = () => Promise.reject(new Error('not found'));
    const card = document.createElement('section');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)) });
    radio(card, 'system').checked = true;
    radio(card, 'system').dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(JSON.parse(settings.text)).toEqual({ theme: 'system' });
  });

  it('keeps the theme and says so when the choice cannot be saved', async () => {
    const settings = memorySettings();
    settings.writeText = () => Promise.reject(new Error('/percorso/segreto'));
    const card = document.createElement('section');
    renderAppearanceCard(card, { settings, theme: watchTheme(root, fakeMedia(false)) });
    radio(card, 'dark').checked = true;
    radio(card, 'dark').dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(root.dataset.theme).toBe('dark');
    const problem = card.querySelector('[role="alert"]');
    expect(problem?.textContent).toBe(
      'Non è stato possibile salvare la scelta: vale fino alla chiusura di Robin.',
    );
  });

  it('«Lingua» is not there unless asked for (the installed app, plan 106)', () => {
    const card = document.createElement('section');
    renderAppearanceCard(card, {
      settings: memorySettings(),
      theme: watchTheme(root, fakeMedia(false)),
    });
    expect(card.textContent).not.toContain('Lingua');
    expect(card.querySelector('input[name="language"]')).toBeNull();
  });

  it('«Lingua»: Italiano and English, Italian checked, the choice handed over and nothing else saved', async () => {
    const card = document.createElement('section');
    const settings = memorySettings('{"folder":"/x"}');
    const chosen: string[] = [];
    renderAppearanceCard(card, {
      settings,
      theme: watchTheme(root, fakeMedia(false)),
      onLanguage: (next) => Promise.resolve(void chosen.push(next)),
    });
    const legends = [...card.querySelectorAll('fieldset')].map(
      (f) => f.querySelector('legend')?.textContent,
    );
    expect(legends).toEqual(['Tema', 'Dimensione del testo', 'Lingua']);
    const languages = card.querySelectorAll('fieldset')[2] as HTMLElement;
    expect([...languages.querySelectorAll('label')].map((l) => l.textContent)).toEqual([
      'Italiano',
      'English',
    ]);
    expect(radio(languages, 'it').checked).toBe(true);
    radio(languages, 'en').checked = true;
    radio(languages, 'en').dispatchEvent(new Event('change'));
    await flush();
    expect(chosen).toEqual(['en']);
    expect(settings.text).toBe('{"folder":"/x"}');
    expect(card.querySelector('[role="alert"]')?.textContent).toBe('');
  });

  it('«Lingua» says so when the choice cannot be saved', async () => {
    const card = document.createElement('section');
    renderAppearanceCard(card, {
      settings: memorySettings(),
      theme: watchTheme(root, fakeMedia(false)),
      onLanguage: () => Promise.reject(new Error('/percorso/segreto')),
    });
    radio(card, 'en').dispatchEvent(new Event('change'));
    await flush();
    expect(card.querySelector('[role="alert"]')?.textContent).toBe(
      'Non è stato possibile salvare la lingua. Riprova tra poco.',
    );
  });
});
