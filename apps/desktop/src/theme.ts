/**
 * Light and dark theme (REGOLE-FRONTEND §2): the choice lives in the settings of this machine, a
 * missing choice is «Chiaro», «Come il computer» follows `prefers-color-scheme`. The themes differ
 * only in the values of the tokens, selected by `data-theme` on the root element.
 */
import { updateMachineSettings } from './machine-settings';
import type { MachineSettings, SettingsBackend } from './machine-settings';
import { withInfo } from './info-tip';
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

/** «Dimensione del testo» (R574): tokens.css multiplies every size of type by its scale. */
export type TextSize = NonNullable<MachineSettings['textSize']>;
export function setTextSize(root: HTMLElement, size: TextSize): void {
  root.dataset.textSize = size;
}

const THEMES: readonly (readonly [ThemeChoice, string])[] = [
  ['light', 'Chiaro'],
  ['dark', 'Scuro'],
  ['system', 'Come il computer'],
];
const SIZES: readonly (readonly [TextSize, string])[] = [
  ['small', 'Piccolo'],
  ['normal', 'Normale'],
  ['large', 'Grande'],
  ['xlarge', 'Molto grande'],
];

/** The «Aspetto» card of the settings (screen 18): a change is immediate, then saved. */
export function renderAppearanceCard(
  card: HTMLElement,
  input: { settings: SettingsBackend; theme: ThemeWatch; root?: HTMLElement },
): void {
  card.classList.add('card', 'appearance');
  const root = input.root ?? document.documentElement;
  const problem = el('p', 'setting-problem');
  problem.setAttribute('role', 'alert');
  /** A row: its name and a segmented control; a choice is applied, then saved for this computer. */
  const row = <T extends string>(
    name: string,
    group: string,
    choices: readonly (readonly [T, string])[],
    current: T,
    apply: (value: T) => void,
    patch: (value: T) => MachineSettings,
    title: HTMLElement = el('p', 'setting-name', name),
  ): HTMLElement => {
    const control = el('fieldset', 'segmented');
    control.append(el('legend', 'visually-hidden', name));
    for (const [value, label] of choices) {
      const option = el('label');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = group;
      radio.value = value;
      radio.checked = current === value;
      radio.addEventListener('change', () => {
        apply(value);
        problem.textContent = '';
        updateMachineSettings(input.settings, patch(value)).catch(() => {
          // A fixed message: the error may hold paths.
          problem.textContent =
            'Non è stato possibile salvare la scelta: vale fino alla chiusura di Robin.';
        });
      });
      option.append(radio, el('span', '', label));
      control.append(option);
    }
    const text = el('div', 'setting-text');
    text.append(title);
    const line = el('div', 'setting');
    line.append(text, control);
    return line;
  };
  const size = SIZES.find(([value]) => value === root.dataset.textSize)?.[0] ?? 'normal';
  card.replaceChildren(
    el('h2', '', 'Aspetto'),
    row(
      'Tema',
      'theme',
      THEMES,
      input.theme.choice,
      (value) => input.theme.set(value),
      (theme) => ({ theme }),
      withInfo(el('p', 'setting-name', 'Tema'), 'tema-info', [
        'Vale solo per questo computer. «Come il computer» segue il tema di macOS o Windows.',
      ]),
    ),
    row(
      'Dimensione del testo',
      'text-size',
      SIZES,
      size,
      (value) => setTextSize(root, value),
      (textSize) => ({ textSize }),
    ),
    problem,
  );
}
