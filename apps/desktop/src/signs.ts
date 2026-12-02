/**
 * The status signs: one shape, one meaning in the whole app (REGOLE-FRONTEND «Stati», R432).
 *
 * - `ok`: in order, nothing to do.
 * - `ok-soft`: in order, with something of its own (a deposit, more than due, a takeover).
 * - `partial`: in part, or other than expected.
 * - `todo`: it is up to the person.
 * - `late`: late, or missing.
 * - `soon`: awaited, nothing to do now.
 * - `refund`: money to give back.
 * - `dash`: nothing to mark («—»).
 */
import { dash, mark } from './home';

export type SignKind = 'ok' | 'ok-soft' | 'partial' | 'todo' | 'late' | 'soon' | 'refund' | 'dash';
/** A state of a screen: its sign and its word. */
export type Signed = readonly [SignKind, string];

/** The sign of a state, named by its word for screen readers. */
export const signOf = ([kind, word]: Signed): HTMLElement =>
  kind === 'dash' ? dash(word) : mark(kind, word);

/** The entries of a legend: one for each shape, the states that share it told together. */
export function legendOf(states: readonly Signed[]): { sign: HTMLElement; word: string }[] {
  const words = new Map<SignKind, string[]>();
  for (const [kind, word] of states) words.set(kind, [...(words.get(kind) ?? []), word]);
  return [...words].map(([kind, list]) => {
    const word = list.join(' · ');
    return { sign: signOf([kind, word]), word };
  });
}
