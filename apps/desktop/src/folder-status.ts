/**
 * The common states of screen 21 that every screen shows above its content: a folder open
 * read-only, with why and the one thing to do; the choice of the version to keep of a record
 * changed in two places. The text is written here from the code of the reason (R386, R387): the
 * long texts of `readOnlyMessage` are for the first start, whose card offers the same choice of
 * a version (R529).
 */
import type { ReadOnlyCode, ReadOnlyReason } from '@bollette/core';
import { TEXT } from './folder-status.text';
import { routeHash } from './shell';
import { el, italian } from './view-util';

/** A version of a record changed in two places, as the screen shows it. */
export interface ForkVersion {
  opId: string;
  /** The name of who saved it, or «Un'altra persona» when the group does not know them. */
  who: string;
  /** ISO 8601 UTC, from the journal. */
  at: string;
  /** The line of the journal, in Italian. */
  summary: string;
}

/** What the banners can do with the folder; each promise rejects when it could not. */
export interface FolderActions {
  /** Assesses the folder again and redraws. */
  recheck(): void;
  /** Raises the data format (only offered when it is the one reason). */
  raise(): Promise<void>;
  /**
   * Repairs the given diverged records, each one it can: `refused` when the core would not repair
   * some of them by itself, `failed` when the folder could not be read or written for some,
   * `both` when there were both.
   */
  repair(paths: readonly string[]): Promise<'repaired' | 'refused' | 'failed' | 'both'>;
  versions(path: string): Promise<ForkVersion[]>;
  /** False when nobody is chosen on this computer: a version cannot be kept without an author. */
  readonly canKeep: boolean;
  keep(path: string, opId: string): Promise<void>;
  /**
   * STORE-4: moves the damaged files of the change log out of it, only when that is safe for all
   * of them (`set-aside`); `none` when no file is damaged any more, `not-safe` when one cannot go,
   * both having moved nothing. `not-moved`, or a rejection: a file could not be moved. Absent
   * where the folder has no way to move files.
   */
  setAside?: () => Promise<'set-aside' | 'none' | 'not-safe' | 'not-moved'>;
}

export interface FolderStatusInput {
  reasons: readonly ReadOnlyReason[];
  /** The folder could not be assessed: a banner says so instead of saying nothing. */
  assessFailed?: boolean;
  actions: FolderActions;
  /** Shows the message that confirms an action. */
  toast: (text: string) => void;
  /** What the choice of a version says when nobody is chosen on this computer. */
  unknownUser?: string;
}

export type Tone = 'neutral' | 'attention' | 'problem';
type Action = 'update-app' | 'raise' | 'repair' | 'choose' | 'recheck' | undefined;

const RULES: Record<ReadOnlyCode, { tone: Tone; action: Action }> = {
  'invalid-workspace': { tone: 'problem', action: 'recheck' },
  'newer-format': { tone: 'neutral', action: 'update-app' },
  'older-format': { tone: 'neutral', action: 'raise' },
  'newer-data': { tone: 'neutral', action: 'update-app' },
  'unreadable-files': { tone: 'problem', action: 'recheck' },
  'conflict-copies': { tone: 'problem', action: 'recheck' },
  forked: { tone: 'attention', action: 'choose' },
  'damaged-journal': { tone: 'problem', action: 'recheck' },
  diverged: { tone: 'attention', action: 'repair' },
};
const TEXTS = Object.fromEntries(
  Object.entries(RULES).map(([code, rule]) => [
    code,
    { ...rule, ...TEXT.reasons[code as ReadOnlyCode] },
  ]),
) as Record<
  ReadOnlyCode,
  { tone: Tone; title: string; detail: (n: number, alone: boolean) => string; action: Action }
>;

/** The tone of the banner of a reason (R417), also for the first start, which keeps its own texts. */
export function readOnlyTone(code: ReadOnlyCode): Tone {
  return TEXTS[code].tone;
}

const LABELS: Record<NonNullable<Action>, string> = TEXT.labels;

/** «23/11/2026 18:02» in the time of this computer. */
export function localTime(iso: string): string {
  const parts = new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const part = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

function toneButton(label: string, tone: Tone, onClick: () => void): HTMLButtonElement {
  const b = el('button', `btn btn-small btn-tone btn-tone-${tone}`, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** The panel to choose one of the versions of `path`, with «Ricontrolla» as the way out. */
export function forkPanel(path: string, input: FolderStatusInput, panel: HTMLElement): void {
  const { actions } = input;
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');
  const recheck = el('button', 'btn btn-small btn-secondary', TEXT.labels.recheck);
  recheck.type = 'button';
  // Once «Ricontrolla» is used this panel is replaced: a late answer must not touch it.
  let gone = false;
  recheck.addEventListener('click', () => {
    gone = true;
    actions.recheck();
  });
  const title = el('h2', '', TEXT.chooseTitle);
  // The button that opened the panel is gone: the keyboard continues from its title.
  title.tabIndex = -1;
  panel.replaceChildren(title, el('p', 'muted', TEXT.loadingVersions), recheck);
  title.focus();
  // The title keeps the focus it had; it does not take it back from another control.
  const refocus = (): void => {
    const active = document.activeElement;
    if (active === null || active === document.body || active === title) title.focus();
  };
  actions.versions(path).then(
    (versions) => {
      if (gone) return;
      // Chosen meanwhile on another computer: nothing left to choose.
      if (versions.length === 0) {
        actions.recheck();
        return;
      }
      const cards = el('div', 'fork-versions');
      for (const version of versions) {
        const card = el('section', 'fork-version');
        const head = el('p', 'fork-who');
        const initial = el('span', 'avatar', ([...version.who][0] ?? '').toLocaleUpperCase('it'));
        initial.setAttribute('aria-hidden', 'true');
        head.append(initial, version.who);
        card.append(
          head,
          el('p', 'muted small', localTime(version.at)),
          italian(el('p', 'fork-summary', version.summary)),
        );
        if (actions.canKeep) {
          const keep = el('button', 'btn btn-small btn-secondary', TEXT.keep);
          keep.type = 'button';
          keep.setAttribute('aria-label', TEXT.keepOf(version.who, localTime(version.at)));
          keep.addEventListener('click', () => {
            for (const b of cards.querySelectorAll('button')) b.disabled = true;
            problem.textContent = '';
            actions.keep(path, version.opId).then(
              () => {
                input.toast(TEXT.kept);
                actions.recheck();
              },
              () => {
                for (const b of cards.querySelectorAll('button')) b.disabled = false;
                keep.focus();
                problem.textContent = TEXT.notKept;
              },
            );
          });
          card.append(keep);
        }
        cards.append(card);
      }
      panel.replaceChildren(
        title,
        el('p', 'muted', TEXT.forkNote),
        ...(actions.canKeep ? [] : [el('p', 'banner-error', input.unknownUser ?? TEXT.whoAreYou)]),
        cards,
        problem,
        recheck,
      );
      // Moving a node takes the focus away from it: give it back.
      refocus();
    },
    () => {
      if (gone) return;
      problem.textContent = TEXT.versionsUnread;
      panel.replaceChildren(title, problem, recheck);
      refocus();
    },
  );
}

function banner(reason: ReadOnlyReason, input: FolderStatusInput): HTMLElement {
  const text = TEXTS[reason.code];
  const box = el('section', `banner banner-${text.tone}`);
  const mark = el('span', text.tone === 'neutral' ? 'icon icon-info' : `robin-${text.tone}`);
  mark.setAttribute('aria-hidden', 'true');
  const body = el('div', 'banner-text');
  const count = reason.paths.length;
  // STORE-4: only when the core found every damaged file safe to set aside.
  const setAside = reason.canSetAside === true ? input.actions.setAside : undefined;
  const detail =
    setAside === undefined
      ? text.detail(count, input.reasons.length === 1)
      : TEXT.setAsideDetail(count);
  body.append(el('p', 'banner-title', text.title), el('p', 'banner-detail', detail));
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');
  // The files are for the person who fixes them by hand (relative paths, on screen only).
  if (text.action === 'recheck' && reason.paths.some((path) => path !== '_app/workspace.json')) {
    const list = el('details', 'banner-files');
    list.append(el('summary', '', TEXT.showFiles));
    const ul = el('ul');
    for (const path of reason.paths) ul.append(el('li', '', path));
    list.append(ul);
    if (setAside !== undefined) {
      // In the text, under the names of the files it moves (all or none), and in view: on the
      // right stays «Ricontrolla» alone, the first thing to try (REGOLE §4 «Avvisi»).
      list.open = true;
      // The screen reader says which files go with the button.
      ul.id = `banner-files-${reason.code}`;
      const aside = toneButton(TEXT.setAside, text.tone, () => {
        aside.disabled = true;
        problem.textContent = '';
        const failed = (): void => {
          aside.disabled = false;
          aside.focus();
          problem.textContent = TEXT.notSetAside(count);
        };
        setAside().then((result) => {
          if (result === 'not-moved') return failed();
          // Nothing moved: the file is sound now, or no longer safe to move; the banner says which.
          if (result === 'set-aside') input.toast(TEXT.setAsideDone(count));
          input.actions.recheck();
        }, failed);
      });
      aside.setAttribute('aria-describedby', ul.id);
      list.append(aside);
    }
    body.append(list);
  }
  body.append(problem);
  box.append(mark, body);

  const { action } = text;
  const raiseAlone = action === 'raise' && input.reasons.length === 1;
  if (action === 'update-app') {
    const a = el('a', `btn btn-small btn-tone btn-tone-${text.tone}`, LABELS[action]);
    a.href = routeHash({ page: 'impostazioni' });
    box.append(a);
  } else if (action !== undefined && (action !== 'raise' || raiseAlone)) {
    const panel = el('div', 'fork-panel');
    const run = (button: HTMLButtonElement): void => {
      button.disabled = true;
      problem.textContent = '';
      const { actions } = input;
      const failed = (text: string): void => {
        button.disabled = false;
        button.focus();
        problem.textContent = text;
      };
      if (action === 'recheck') {
        actions.recheck();
      } else if (action === 'choose') {
        const [first] = reason.paths;
        if (first !== undefined) forkPanel(first, input, panel);
        button.remove();
      } else if (action === 'raise') {
        actions.raise().then(
          () => {
            input.toast(TEXT.raised);
            actions.recheck();
          },
          () => failed(TEXT.notRaised),
        );
      } else {
        actions.repair(reason.paths).then(
          (result) => {
            if (result === 'repaired') {
              input.toast(TEXT.repaired);
              actions.recheck();
            } else {
              const refused = TEXT.repairRefused;
              const failedText = TEXT.repairFailed;
              failed(
                result === 'refused'
                  ? refused
                  : result === 'failed'
                    ? failedText
                    : `${failedText} ${refused}`,
              );
            }
          },
          () => failed(TEXT.notRepaired),
        );
      }
    };
    const button = toneButton(LABELS[action], text.tone, () => run(button));
    box.append(button);
    if (action === 'choose') {
      const wrap = el('div', 'banner-group');
      wrap.append(box, panel);
      return wrap;
    }
  }
  return box;
}

/** Draws one banner per reason into `container` (nothing when the folder is writable). */
export function renderFolderStatus(container: HTMLElement, input: FolderStatusInput): void {
  container.classList.add('folder-status');
  const banners = input.reasons.map((reason) => banner(reason, input));
  if (input.assessFailed === true) {
    // The core still refuses every write it is not sure of; this says why nothing is shown.
    const box = el('section', 'banner banner-neutral');
    const mark = el('span', 'icon icon-info');
    mark.setAttribute('aria-hidden', 'true');
    const text = el('div', 'banner-text');
    text.append(el('p', 'banner-title', TEXT.notAssessed), el('p', 'banner-detail', TEXT.maybeOld));
    box.append(
      mark,
      text,
      toneButton(TEXT.labels.recheck, 'neutral', () => input.actions.recheck()),
    );
    banners.unshift(box);
  }
  container.replaceChildren(...banners);
}
