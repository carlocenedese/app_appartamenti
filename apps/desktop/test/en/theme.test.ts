import { describe, expect, it } from 'vitest';
import type { SettingsBackend } from '../../src/machine-settings';
import { renderAppearanceCard, watchTheme } from '../../src/theme';

const media = {
  matches: false,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
};
const failing: SettingsBackend = {
  exists: () => Promise.resolve(true),
  readText: () => Promise.resolve('{}'),
  writeText: () => Promise.reject(new Error('disk')),
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('«Aspetto» in English', () => {
  const draw = (onLanguage?: () => Promise<void>) => {
    const card = document.createElement('section');
    const root = document.createElement('div');
    renderAppearanceCard(card, {
      settings: failing,
      theme: watchTheme(root, media),
      root,
      ...(onLanguage === undefined ? {} : { onLanguage }),
    });
    return card;
  };
  const labels = (group: Element | undefined) =>
    [...(group?.querySelectorAll('label') ?? [])].map((l) => l.textContent);

  it('title, rows and choices', () => {
    const card = draw(() => Promise.resolve());
    expect(card.querySelector('h2')?.textContent).toBe('Appearance');
    const groups = [...card.querySelectorAll('fieldset')];
    expect(groups.map((g) => g.querySelector('legend')?.textContent)).toEqual([
      'Theme',
      'Text size',
      'Language',
    ]);
    expect(labels(groups[0])).toEqual(['Light', 'Dark', 'Same as the computer']);
    expect(labels(groups[1])).toEqual(['Small', 'Normal', 'Large', 'Very large']);
    // Each language in its own words; the one in force is checked.
    expect(labels(groups[2])).toEqual(['Italiano', 'English']);
    expect((groups[2]?.querySelector('input[value="en"]') as HTMLInputElement).checked).toBe(true);
    expect(card.querySelector('[role="tooltip"]')?.textContent).toBe(
      'For this computer only. «Same as the computer» follows the theme of macOS or Windows.',
    );
  });

  it('the messages of a choice that is not saved', async () => {
    const card = draw(() => Promise.reject(new Error('disk')));
    const alert = () => card.querySelector('[role="alert"]')?.textContent;
    (card.querySelector('input[value="dark"]') as HTMLInputElement).dispatchEvent(
      new Event('change'),
    );
    await flush();
    expect(alert()).toBe('The choice could not be saved: it applies until Robin is closed.');
    (card.querySelector('input[value="it"]') as HTMLInputElement).dispatchEvent(
      new Event('change'),
    );
    await flush();
    expect(alert()).toBe('The language could not be saved. Try again in a moment.');
  });
});
