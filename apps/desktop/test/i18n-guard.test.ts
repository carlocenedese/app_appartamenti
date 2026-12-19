import { describe, expect, it } from 'vitest';
import { humanTexts } from './helpers/human-texts';

/**
 * The guard of plan 106: a file of `src` holds no text for a person, which belongs in the
 * catalogue beside it (`x.text.ts`, in two languages). The files not converted yet are listed
 * here; every phase takes its files off the list.
 */
const PENDING: readonly string[] = [
  'apartment-new-data.ts',
  'apartment-new.ts',
  'apartments.ts',
  'avatar-data.ts',
  'avatar.ts',
  'balances-data.ts',
  'balances.ts',
  'bill-add-data.ts',
  'bill-add.ts',
  'bills.ts',
  'closed-note.ts',
  'condo-data.ts',
  'condo.ts',
  'demo.ts',
  'documents.ts',
  'excel.ts',
  'first-run.ts',
  'folder-data.ts',
  'folder-files-data.ts',
  'folder-status.ts',
  'group-folders.ts',
  'guide.ts',
  'history.ts',
  'home-model.ts',
  'home.ts',
  'import-pdfs-data.ts',
  'inbox.ts',
  'info-tip.ts',
  'modules-data.ts',
  'modules.ts',
  'movements-data.ts',
  'movements.ts',
  'notifications.ts',
  'open-file.ts',
  'past-import-data.ts',
  'past-import.ts',
  'payables-data.ts',
  'payables.ts',
  'payment-data.ts',
  'payment-panel.ts',
  'pdf-reader-tauri.ts',
  'period-change-box.ts',
  'period-title.ts',
  'ready.ts',
  'registration-data.ts',
  'removals-data.ts',
  'rent.ts',
  'review-data.ts',
  'review-model.ts',
  'review.ts',
  'row-menu.ts',
  'search-data.ts',
  'search.ts',
  'settings-data.ts',
  'settings.ts',
  'settlement-data.ts',
  'settlement.ts',
  'setup-steps.ts',
  'shell-demo.ts',
  'shell.ts',
  'statement-import-data.ts',
  'statement-import.ts',
  'supplies-view.ts',
  'supply-link-view.ts',
  'takeover-data.ts',
  'takeover.ts',
  'taxes-data.ts',
  'taxes.ts',
  'tenant-data.ts',
  'tenant-folder-data.ts',
  'tenant.ts',
  'tenants-data.ts',
  'tenants.ts',
  'trial-folder.ts',
  'updates.ts',
  'view-util.ts',
  'welcome.ts',
];

/** Never converted, and why. */
const EXCEPTIONS: Readonly<Record<string, string>> = {
  'main.ts':
    'its two sentences are needed before the language and the catalogues are loaded: written there in both languages',
  'demo-data.ts':
    'invented data, as a person would write them in the folder: they stay as they are',
};

const sources = import.meta.glob<string>('../src/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const textsByFile = new Map(
  Object.entries(sources)
    .map(([path, source]) => [path.slice('../src/'.length), source] as const)
    .filter(([name]) => !name.endsWith('.text.ts') && !name.endsWith('.d.ts'))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, source]) => [name, humanTexts(name, source)] as const),
);

describe('texts for a person live in the catalogues (plan 106)', () => {
  it('a converted file has none outside its .text.ts', () => {
    const offending = [...textsByFile]
      .filter(
        ([name, texts]) => texts.length > 0 && !PENDING.includes(name) && !(name in EXCEPTIONS),
      )
      .map(([name, texts]) => `${name}: ${texts.slice(0, 3).join(' | ')}`);
    expect(offending).toEqual([]);
    expect(textsByFile.size).toBeGreaterThan(90);
  });

  it('the list of files to convert holds only files that still have texts', () => {
    // A file converted, renamed or removed leaves the list in the same PR.
    const done = [...PENDING, ...Object.keys(EXCEPTIONS)].filter(
      (name) => (textsByFile.get(name) ?? []).length === 0,
    );
    expect(done).toEqual([]);
  });
});

describe('humanTexts', () => {
  const found = (source: string) => humanTexts('x.ts', source);

  it('finds words, sentences and composed phrases', () => {
    expect(found(`button('Salva', save);`)).toEqual(['Salva']);
    expect(found('toast(`Copiate le stime del ${year}.`);')).toEqual(['Copiate le stime del {}.']);
    expect(found(`el('p', 'muted', "è l'ultima versione");`)).toEqual(["è l'ultima versione"]);
    expect(found(`const text = n === 1 ? 'una bolletta da pagare' : 'niente';`)).toEqual([
      'una bolletta da pagare',
    ]);
    // A text inside the value of a template.
    expect(found('x(`${n} ${n === 1 ? "Bolletta" : "Bollette"}`);')).toEqual([
      'Bolletta',
      'Bollette',
    ]);
    expect(found(`node.setAttribute('aria-label', 'Chiudi');`)).toEqual(['Chiudi']);
  });

  it('leaves code alone', () => {
    expect(
      found(`
        import { el } from './view-util';
        import type { Thing } from './Thing';
        type Mode = 'Light' | 'Dark';
        const card = el('section', 'card empty-state wide');
        card.className = 'card settings wide';
        card.classList.add('card', 'appearance');
        card.querySelector('fieldset legend span');
        card.setAttribute('role', 'alert');
        card.dataset.textSize = 'xlarge';
        if (event.key === 'Enter' || event.key === 'ArrowDown') go('#/impostazioni');
        const kind = { 'Content-Type': 1 }['Content-Type'];
        const locale = 'it-IT';
        window.matchMedia('(prefers-color-scheme: dark)');
        const sigle = ['IMU', 'TARI', 'PDF'];
        throw new Error('Not a folder of Robin');
      `),
    ).toEqual([]);
  });
});
