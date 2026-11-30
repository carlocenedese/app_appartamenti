import { describe, expect, it } from 'vitest';
import { TOAST_MS, createToaster } from '../src/toast';
import type { Timer } from '../src/toast';

function fakeTimer() {
  const pending: { ms: number; done: () => void; cancelled: boolean }[] = [];
  const timer: Timer = (ms, done) => {
    const entry = { ms, done, cancelled: false };
    pending.push(entry);
    return () => {
      entry.cancelled = true;
    };
  };
  return { timer, pending };
}

describe('createToaster', () => {
  it('shows the message politely and takes it away after 5 seconds', () => {
    const host = document.createElement('div');
    const { timer, pending } = fakeTimer();
    const show = createToaster(host, timer);
    expect(host.getAttribute('aria-live')).toBe('polite');
    show('Cartella riparata.');
    expect(host.querySelector('.toast')?.textContent).toBe('Cartella riparata.');
    expect(pending[0]?.ms).toBe(TOAST_MS);
    expect(TOAST_MS).toBe(5000);
    pending[0]?.done();
    expect(host.children).toHaveLength(0);
  });

  it('replaces the message on screen and starts its time again', () => {
    const host = document.createElement('div');
    const { timer, pending } = fakeTimer();
    const show = createToaster(host, timer);
    show('Uno.');
    show('Due.');
    expect(host.querySelectorAll('.toast')).toHaveLength(1);
    expect(host.textContent).toBe('Due.');
    expect(pending.map((p) => p.cancelled)).toEqual([true, false]);
  });
});
