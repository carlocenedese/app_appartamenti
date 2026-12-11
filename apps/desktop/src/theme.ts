/**
 * Light and dark theme (REGOLE-FRONTEND §2): the choice lives in the settings of this machine, a
 * missing choice is «Chiaro», «Come il computer» follows `prefers-color-scheme`. The themes differ
 * only in the values of the tokens, selected by `data-theme` on the root element.
 */
import { loadMachineSettings, updateMachineSettings } from './machine-settings';
import type { MachineSettings, SettingsBackend } from './machine-settings';
import { el } from './view-util';

export type ThemeChoice = NonNullable<MachineSettings['theme']>;

/** The part of `matchMedia('(prefers-color-scheme: dark)')` the theme needs. */
export interface DarkSchemeQuery {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
}

export interface ThemeWatch {
  /** The choice in force, not the theme it resolves to. */
  readonly choice: ThemeChoice;
  set(choice: ThemeChoice): void;
  /** No longer follows the computer: a screen that goes away leaves the theme to the next one. */
  stop(): void;
}

/** Keeps `data-theme` of `root` on the chosen theme; with `system` also when the computer changes. */
export function watchTheme(root: HTMLElement, media: DarkSchemeQuery): ThemeWatch {
  let choice: ThemeChoice = 'light';
  const apply = (): void => {
    root.dataset.theme = choice === 'system' ? (media.matches ? 'dark' : 'light') : choice;
  };
  media.addEventListener('change', apply);
  return {
    get choice() {
      return choice;
    },
    set(next) {
      choice = next;
      apply();
    },
    stop() {
      media.removeEventListener('change', apply);
    },
  };
}

/** The saved choice; «Chiaro» when there is none or the settings do not read. */
export async function loadTheme(settings: SettingsBackend): Promise<ThemeChoice> {
  return (await loadMachineSettings(settings)).theme ?? 'light';
}

const CHOICES: readonly (readonly [ThemeChoice, string])[] = [
  ['light', 'Chiaro'],
  ['dark', 'Scuro'],
  ['system', 'Come il computer'],
];

/** The «Aspetto» card of the settings (screen 18): the change is immediate, then saved. */
export function renderAppearanceCard(
  card: HTMLElement,
  input: { settings: SettingsBackend; theme: ThemeWatch },
): void {
  card.classList.add('card', 'appearance');
  const text = el('div', 'setting-text');
  text.append(
    el('p', 'setting-name', 'Tema'),
    el(
      'p',
      'setting-help',
      'Vale solo per questo computer. «Come il computer» segue il tema di macOS o Windows.',
    ),
  );
  const group = el('fieldset', 'segmented');
  group.append(el('legend', 'visually-hidden', 'Tema'));
  const problem = el('p', 'setting-problem');
  problem.setAttribute('role', 'alert');

  for (const [value, label] of CHOICES) {
    const option = el('label');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'theme';
    radio.value = value;
    radio.checked = input.theme.choice === value;
    radio.addEventListener('change', () => {
      input.theme.set(value);
      problem.textContent = '';
      updateMachineSettings(input.settings, { theme: value }).catch(() => {
        // A fixed message: the error may hold paths.
        problem.textContent =
          'Non è stato possibile salvare la scelta: vale fino alla chiusura di Robin.';
      });
    });
    option.append(radio, el('span', '', label));
    group.append(option);
  }

  const row = el('div', 'setting');
  row.append(text, group);
  card.replaceChildren(el('h2', '', 'Aspetto'), row, problem);
}
