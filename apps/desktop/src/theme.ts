/**
 * Light and dark theme (REGOLE-FRONTEND §2): the choice lives in the settings of this machine, a
 * missing choice is «Chiaro», «Come il computer» follows `prefers-color-scheme`. The themes differ
 * only in the values of the tokens, selected by `data-theme` on the root element.
 */
import { language } from './i18n';
import type { Language } from './i18n';
import { updateMachineSettings } from './machine-settings';
import type { MachineSettings, SettingsBackend } from './machine-settings';
import { withInfo } from './info-tip';
import { TEXT } from './theme.text';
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

const THEMES = (['light', 'dark', 'system'] as const).map((v) => [v, TEXT.themes[v]] as const);
const SIZES = (['small', 'normal', 'large', 'xlarge'] as const).map(
  (v) => [v, TEXT.sizes[v]] as const,
);
const LANGUAGES = (['it', 'en'] as const).map((v) => [v, TEXT.languages[v]] as const);

/**
 * The «Aspetto» card of the settings (screen 18): a change is immediate, then saved. «Lingua»
 * is there only with `onLanguage` (plan 106: development builds, until every screen is
 * translated), which saves the choice and loads the window again.
 */
export function renderAppearanceCard(
  card: HTMLElement,
  input: {
    settings: SettingsBackend;
    theme: ThemeWatch;
    root?: HTMLElement;
    onLanguage?: (next: Language) => Promise<void>;
  },
): void {
  card.classList.add('card', 'appearance');
  const root = input.root ?? document.documentElement;
  const problem = el('p', 'setting-problem');
  problem.setAttribute('role', 'alert');
  /** A row: its name and a segmented control; `change` applies a choice and saves it for this computer. */
  const row = <T extends string>(
    name: string,
    group: string,
    choices: readonly (readonly [T, string])[],
    current: T,
    change: (value: T) => Promise<void>,
    // A fixed message: the error may hold paths.
    failed: string = TEXT.notSaved,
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
        problem.textContent = '';
        change(value).catch(() => {
          problem.textContent = failed;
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
  const { onLanguage } = input;
  card.replaceChildren(
    el('h2', '', TEXT.title),
    row(
      TEXT.theme,
      'theme',
      THEMES,
      input.theme.choice,
      (theme) => {
        input.theme.set(theme);
        return updateMachineSettings(input.settings, { theme });
      },
      TEXT.notSaved,
      withInfo(el('p', 'setting-name', TEXT.theme), 'tema-info', [TEXT.themeInfo]),
    ),
    row(TEXT.textSize, 'text-size', SIZES, size, (textSize) => {
      setTextSize(root, textSize);
      return updateMachineSettings(input.settings, { textSize });
    }),
    ...(onLanguage === undefined
      ? []
      : [row(TEXT.language, 'language', LANGUAGES, language(), onLanguage, TEXT.languageNotSaved)]),
    problem,
  );
}
