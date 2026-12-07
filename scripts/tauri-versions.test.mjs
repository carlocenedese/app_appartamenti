// `tauri build` refuses npm packages of Tauri whose minor differs from their Rust crate
// (found on 7 December 2026, after three Dependabot bumps of the npm side only).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync('apps/desktop/package.json', 'utf8'));
const cargo = readFileSync('apps/desktop/src-tauri/Cargo.toml', 'utf8');
const minor = (v) =>
  v
    .replace(/^[=^~]/, '')
    .split('.')
    .slice(0, 2)
    .join('.');
const crate = (name) => {
  const m = new RegExp(`^${name}\\s*=\\s*(?:\\{\\s*version\\s*=\\s*)?"([^"]+)"`, 'm').exec(cargo);
  return m?.[1];
};

describe('Tauri npm packages and Rust crates', () => {
  it('share major and minor, as tauri build requires', () => {
    const pairs = Object.keys(pkg.dependencies)
      .filter((n) => n === '@tauri-apps/api' || n.startsWith('@tauri-apps/plugin-'))
      .map((n) => [
        n,
        n === '@tauri-apps/api' ? 'tauri' : n.replace('@tauri-apps/plugin-', 'tauri-plugin-'),
      ]);
    expect(pairs.length).toBeGreaterThan(3);
    for (const [npm, rust] of pairs) {
      expect(crate(rust), rust).toBeDefined();
      expect(minor(pkg.dependencies[npm]), npm).toBe(minor(crate(rust) ?? ''));
    }
  });
});
