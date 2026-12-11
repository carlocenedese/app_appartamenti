import { describe, expect, it } from 'vitest';
import { outsideSubset, renderMarkdown } from '../src/guide-markdown';

const html = (text: string): string => {
  const box = document.createElement('div');
  box.append(...renderMarkdown(text, (slug) => `#/guida/${slug}`));
  return box.innerHTML;
};

describe('renderMarkdown, the subset of the guide', () => {
  it('draws headings, paragraphs, lists, tables and folder trees', () => {
    expect(
      html(
        [
          '# Bollette',
          '',
          'Una riga',
          'che continua.',
          '',
          '## Aggiungere',
          '',
          '1. Premi **Aggiungi bolletta**.',
          '2. Scegli `Da_smistare`.',
          '',
          '- uno',
          '- due',
          '',
          '| Cosa | Dove |',
          '| --- | --- |',
          '| PDF | Da_smistare |',
          '',
          '```text',
          'Appartamento A/',
          '  Da_smistare/',
          '```',
        ].join('\n'),
      ),
    ).toBe(
      '<h1>Bollette</h1><p>Una riga che continua.</p><h2>Aggiungere</h2>' +
        '<ol><li>Premi <strong>Aggiungi bolletta</strong>.</li><li>Scegli <code>Da_smistare</code>.</li></ol>' +
        '<ul><li>uno</li><li>due</li></ul>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Cosa</th><th>Dove</th></tr></thead>' +
        '<tbody><tr><td>PDF</td><td>Da_smistare</td></tr></tbody></table></div>' +
        '<pre><code>Appartamento A/\n  Da_smistare/</code></pre>',
    );
  });

  it('goes on numbering a list cut by a folder tree (review I1)', () => {
    expect(html('1. Metti il PDF:\n\n```text\nA/\n```\n\n2. Aspetta.\n3. Apri Robin.')).toBe(
      '<ol><li>Metti il PDF:</li></ol><pre><code>A/</code></pre>' +
        '<ol start="2"><li>Aspetta.</li><li>Apri Robin.</li></ol>',
    );
  });

  it('turns the links between pages into addresses of the guide and hides the comments', () => {
    expect(
      html('Vedi [Bollette](05-bollette.md).\n<!-- IMMAGINE: 05-bollette/01.png | La cartella -->'),
    ).toBe('<p>Vedi <a href="#/guida/05-bollette">Bollette</a>.</p>');
    expect(html('<!-- su\npiù righe -->\n## Dopo')).toBe('<h2>Dopo</h2>');
  });

  it('never makes markup of the text: what looks like HTML stays words', () => {
    expect(html('<img src=x onerror=alert(1)> e **<b>**')).toBe(
      '<p>&lt;img src=x onerror=alert(1)&gt; e <strong>&lt;b&gt;</strong></p>',
    );
    // A link that is not to a page of the guide is not a link.
    expect(html('[fuori](https://example.com)')).toBe('<p>[fuori](https://example.com)</p>');
  });
});

describe('outsideSubset', () => {
  it('names what the guide does not draw', () => {
    expect(outsideSubset('# T\n\nTesto **ok** e `ok` e [B](05-bollette.md).\n')).toEqual([]);
    expect(
      outsideSubset(
        [
          '![figura](immagini/a.png)',
          '[web](https://example.com)',
          '[ancora](05-bollette.md#sopra)',
          '> citazione',
          '---',
          '  - annidato',
          '#### quarto',
          'un _corsivo_ qui',
          '<b>html</b>',
          '* stella',
          '+ più',
          '1) parentesi',
          'un __grassetto__ diverso',
        ].join('\n'),
      ),
    ).toHaveLength(13);
    // A block never closed would take the rest of the page as code (review I2).
    expect(outsideSubset('```text\nA/\n\n## Dopo')).toEqual(['```text']);
  });
});
