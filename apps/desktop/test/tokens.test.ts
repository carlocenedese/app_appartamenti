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

const themed = (value: string): boolean => /^#|^url\(/.test(value);

describe('tokens.css', () => {
  const light = declarations(':root');
  const dark = declarations(":root[data-theme='dark']");

  it('gives every light colour a dark value, and nothing else to the dark theme', () => {
    const lightColours = [...light].filter(([, v]) => themed(v)).map(([k]) => k);
    expect(lightColours.length).toBeGreaterThan(60);
    expect([...dark.keys()].sort()).toEqual(lightColours.sort());
  });

  it('holds the values of REGOLE-FRONTEND §1', () => {
    expect(light.get('--neutri-fondo')).toBe('#f5f6f8');
    expect(dark.get('--neutri-fondo')).toBe('#0b1220');
    expect(light.get('--accento-base')).toBe('#4338ca');
    expect(dark.get('--accento-base')).toBe('#8e95ff');
    expect(light.get('--stato-in-ritardo-testo')).toBe('#a3201a');
    expect(dark.get('--categoria-imposte-segno')).toBe('#e8c08a');
  });

  it('uses only the allowed distances', () => {
    const allowed = [0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64];
    for (const [name, value] of light) {
      if (name.startsWith('--spazio-')) expect(allowed).toContain(Number.parseInt(value, 10));
    }
  });
});
