import { describe, expect, it } from 'vitest';
import { legendOf, signOf } from '../src/signs';

describe('signs', () => {
  it('draws a sign named by its word, a dash for nothing to mark', () => {
    const ok = signOf(['ok', 'Pagata']);
    expect(ok.className).toBe('sign sign-ok');
    expect(ok.getAttribute('aria-label')).toBe('Pagata');
    expect(ok.title).toBe('Pagata');
    const none = signOf(['dash', 'Uscito']);
    expect(none.textContent).toBe('—');
    expect(none.getAttribute('aria-label')).toBe('Uscito');
  });

  it('gives a legend one entry for each shape, the states that share it together', () => {
    const legend = legendOf([
      ['ok', 'Pagata'],
      ['todo', 'Da verificare'],
      ['todo', 'Da controllare'],
      ['dash', 'Fuori conguaglio'],
    ]);
    expect(legend.map((e) => e.word)).toEqual([
      'Pagata',
      'Da verificare · Da controllare',
      'Fuori conguaglio',
    ]);
    expect(legend.map((e) => e.sign.className)).toEqual(['sign sign-ok', 'sign sign-todo', 'dash']);
    expect(legend[1]?.sign.getAttribute('aria-label')).toBe('Da verificare · Da controllare');
    // Shapes that come back later join their first entry, in the order of first appearance.
    expect(
      legendOf([
        ['partial', 'Parziale'],
        ['late', 'Non incassato'],
        ['partial', 'Caparra diversa'],
      ]).map((e) => e.word),
    ).toEqual(['Parziale · Caparra diversa', 'Non incassato']);
  });
});
