import { describe, expect, it } from 'vitest';
import { renderGuide } from '../../src/guide';

describe('the frame of «Guida» in English', () => {
  const pages = [
    { slug: '01-inizio', title: 'Inizio', topic: '', text: '# Inizio\n\nTesto.' },
    { slug: '02-bollette', title: 'Bollette', topic: 'Bollette', text: '# Bollette\n\nTesto.' },
  ];
  it('the index and a page', () => {
    const outlet = document.createElement('div');
    renderGuide(outlet, 'nessuna', pages);
    expect(outlet.querySelector('h1')?.textContent).toBe('Guide');
    expect(outlet.querySelector('p.muted')?.textContent).toBe(
      'This page of the guide does not exist: here is the index.',
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('How to');
    expect([...outlet.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Other',
      'Bollette',
    ]);
    // The Italian pages are marked so; the frame's own words are not.
    expect(outlet.querySelector('h2')?.closest('[lang]')).toBeNull();
    expect(outlet.querySelector('ul.guide-pages')?.getAttribute('lang')).toBe('it');
    renderGuide(outlet, '02-bollette', pages);
    expect(outlet.querySelector('article.guide')?.getAttribute('lang')).toBe('it');
    expect(outlet.querySelector('[aria-current="page"]')?.getAttribute('lang')).toBe('it');
    expect(outlet.querySelector('nav')?.getAttribute('aria-label')).toBe('Breadcrumb');
    expect(outlet.querySelector('nav a')?.textContent).toBe('Guide');
  });
});
