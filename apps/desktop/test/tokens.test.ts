import { describe, expect, it } from 'vitest';
import css from '../src/tokens.css?raw';

/** The custom properties declared in the block that starts with `selector`. */
function declarations(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const block = css.slice(start, css.indexOf('\n}', start));
  return new Map(
    [...block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', m[2] ?? '']),
  );
}

/** Everything that can read a token: the stylesheets, the code, the drawings and the page. */
const readers = import.meta.glob<string>(['../src/**/*.{css,ts,svg}', '../index.html'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const themed = (value: string): boolean => /^#|^url\(/.test(value);

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** The WCAG contrast of two colours written `#rrggbb`. */
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe('tokens.css', () => {
  const light = declarations(':root');
  const dark = declarations(":root[data-theme='dark']");

  it('gives every light colour a dark value, and nothing else to the dark theme', () => {
    const lightColours = [...light].filter(([, v]) => themed(v)).map(([k]) => k);
    expect(lightColours.length).toBeGreaterThan(60);
    expect([...dark.keys()].sort()).toEqual(lightColours.sort());
  });

  it('multiplies every size of type by the text scale, 1 unless this computer chose (R574)', () => {
    const sizes = [...light].filter(([k]) => k.startsWith('--tipo-'));
    expect(sizes.length).toBeGreaterThan(8);
    for (const [k, v] of sizes) expect(v, k).toMatch(/^calc\([\d.]+px \* var\(--scala-testo\)\)$/);
    expect(light.get('--scala-testo')).toBe('1');
    expect(declarations(":root[data-text-size='small']").get('--scala-testo')).toBe('0.9');
    expect(declarations(":root[data-text-size='large']").get('--scala-testo')).toBe('1.125');
    expect(declarations(":root[data-text-size='xlarge']").get('--scala-testo')).toBe('1.25');
  });

  it('holds the values of REGOLE-FRONTEND §1', () => {
    expect(light.get('--neutri-fondo')).toBe('#f5f6f8');
    expect(dark.get('--neutri-fondo')).toBe('#0b1220');
    expect(light.get('--accento-base')).toBe('#4338ca');
    expect(dark.get('--accento-base')).toBe('#8e95ff');
    expect(light.get('--stato-in-ritardo-testo')).toBe('#a3201a');
    expect(dark.get('--categoria-imposte-segno')).toBe('#e8c08a');
  });

  it('keeps every bird of an avatar at 3:1 on its circle, in both themes (R566)', () => {
    const colours = ['indaco', 'pettirosso', 'salvia', 'cielo', 'prugna', 'senape', 'ciliegia'];
    for (const theme of [light, dark]) {
      for (const c of [...colours, 'ardesia', 'laguna']) {
        const bird = theme.get(`--avatar-${c}-uccello`) ?? '';
        const ground = theme.get(`--avatar-${c}-fondo`) ?? '';
        expect(contrast(bird, ground), c).toBeGreaterThanOrEqual(3);
        // The breast on the bird: white (dark in the dark theme), orange for indaco.
        const breast = theme.get(c === 'indaco' ? '--avatar-indaco-petto' : '--avatar-petto') ?? '';
        expect(contrast(breast, bird), `${c} breast`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(light.get('--avatar-indaco-uccello')).toBe('#2e3a8c');
  });

  it('draws the secondary button apart from its ground, with a hover that shows, in both themes', () => {
    // VISUAL-5, SCREENS-11: in dark the fill was the banner's own colour, and no hover showed.
    for (const [name, theme] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      const of = (token: string): string => theme.get(token) ?? '';
      const fill = of('--secondario-tenue');
      const hover = of('--secondario-tenue-sopra');
      const card = of('--neutri-superficie');
      // As far from a card and from a banner as the light theme always was (1.26 and 1.12).
      expect(contrast(fill, card), `${name}, on a card`).toBeGreaterThanOrEqual(1.25);
      expect(contrast(fill, of('--neutri-incavo')), `${name}, on a banner`).toBeGreaterThanOrEqual(
        1.1,
      );
      // The hover is a step further from the ground: darker in light, lighter in dark.
      expect(contrast(hover, fill), `${name}, hover`).toBeGreaterThanOrEqual(1.1);
      expect(contrast(hover, card), `${name}, hover side`).toBeGreaterThan(contrast(fill, card));
      // Its words, and the initial of an avatar on the same fill, stay readable (REGOLE §2).
      for (const ground of [fill, hover]) {
        expect(contrast(of('--testo-collegamento'), ground), name).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(of('--testo-primario'), fill), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('declares no token that nothing reads (audit of 29 Dec 2026, 15 removed)', () => {
    const read = new Set(
      Object.values(readers).flatMap((text) =>
        [...text.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((m) => m[1]),
      ),
    );
    expect(Object.keys(readers).length).toBeGreaterThan(100);
    expect([...light.keys()].filter((name) => !read.has(name))).toEqual([]);
  });

  it('uses only the allowed distances', () => {
    const allowed = [0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48];
    for (const [name, value] of light) {
      if (name.startsWith('--spazio-')) expect(allowed).toContain(Number.parseInt(value, 10));
    }
  });
});
