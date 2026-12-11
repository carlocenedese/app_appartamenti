/**
 * The common states of screen 21 that every screen shows above its content: a folder open
 * read-only, with why and the one thing to do; the choice of the version to keep of a record
 * changed in two places. The text is written here from the code of the reason (R386, R387): the
 * long texts of `readOnlyMessage` are for the first start, whose card offers the same choice of
 * a version (R529).
 */
import type { ReadOnlyCode, ReadOnlyReason } from '@bollette/core';
import { routeHash } from './shell';
import { el } from './view-util';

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

const files = (n: number): string => (n === 1 ? '1 file' : `${String(n)} file`);

const TEXTS: Record<
  ReadOnlyCode,
  { tone: Tone; title: string; detail: (n: number, alone: boolean) => string; action: Action }
> = {
  'invalid-workspace': {
    tone: 'problem',
    title: 'Questa cartella non contiene un gruppo valido.',
    detail: () => 'Manca il file del gruppo o non si legge: Robin non può usarla.',
    action: 'recheck',
  },
  'newer-format': {
    tone: 'neutral',
    title: 'Questa cartella usa un formato più nuovo: Robin la apre in sola lettura.',
    detail: () =>
      "Qualcuno del gruppo ha già aggiornato l'app. Aggiorna anche tu per modificare i dati.",
    action: 'update-app',
  },
  'older-format': {
    tone: 'neutral',
    title: 'I dati della cartella sono di una versione precedente: per ora sono in sola lettura.',
    detail: (_n, alone) =>
      alone
        ? 'Aggiornali per modificarli; dopo, le versioni più vecchie di Robin li apriranno in sola lettura.'
        : 'Potrai aggiornarli dopo aver sistemato gli altri avvisi.',
    action: 'raise',
  },
  'newer-data': {
    tone: 'neutral',
    title: 'Alcuni dati sono di una versione più nuova di Robin: la cartella è in sola lettura.',
    detail: () => 'Aggiorna Robin per modificarli.',
    action: 'update-app',
  },
  'unreadable-files': {
    tone: 'problem',
    title: 'Alcuni file della cartella non si possono usare.',
    detail: (n) =>
      `${files(n)}. Chiudi i programmi che possono tenere aperti i file (Excel, l'antivirus) e ` +
      'aspetta che Dropbox finisca, poi ricontrolla. Un file rovinato si ripristina dalla ' +
      'cronologia delle versioni di Dropbox; una copia fatta a mano va spostata fuori da _app.',
    action: 'recheck',
  },
  'conflict-copies': {
    tone: 'problem',
    title: 'Dropbox ha creato delle copie in conflitto.',
    detail: (n) =>
      n === 1
        ? '1 copia in _app: Robin non la usa. Confrontala con il file originale e, se non serve, ' +
          'spostala fuori da _app; Robin non sceglie da solo.'
        : `${String(n)} copie in _app: Robin non le usa. Confrontale con i file originali e sposta ` +
          'fuori da _app quelle che non servono; Robin non sceglie da solo.',
    action: 'recheck',
  },
  forked: {
    tone: 'attention',
    title: 'Alcuni dati sono stati cambiati su due computer quasi insieme.',
    detail: (n) =>
      `${n === 1 ? '1 dato: scegli la versione da tenere' : `${String(n)} dati: scegli la versione da tenere, uno alla volta`}. ` +
      'Fino ad allora la cartella è in sola lettura.',
    action: 'choose',
  },
  'damaged-journal': {
    tone: 'problem',
    title: 'Un file del registro delle modifiche è vuoto o rovinato.',
    detail: () =>
      'Aspetta che Dropbox finisca e ricontrolla; se resta, ripristinalo dalla cronologia delle ' +
      'versioni di Dropbox, senza cancellarlo.',
    action: 'recheck',
  },
  diverged: {
    tone: 'attention',
    title: 'Alcuni dati non sono ancora come dice il registro.',
    detail: () =>
      'Di solito Dropbox sta ancora sincronizzando: aspetta qualche minuto. Se resta, ripara.',
    action: 'repair',
  },
};

/** The tone of the banner of a reason (R417), also for the first start, which keeps its own texts. */
export function readOnlyTone(code: ReadOnlyCode): Tone {
  return TEXTS[code].tone;
}

const LABELS: Record<NonNullable<Action>, string> = {
  'update-app': 'Aggiorna',
  raise: 'Aggiorna i dati',
  repair: 'Ripara',
  choose: 'Scegli la versione',
  recheck: 'Ricontrolla',
};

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
  const recheck = el('button', 'btn btn-small btn-secondary', 'Ricontrolla');
  recheck.type = 'button';
  // Once «Ricontrolla» is used this panel is replaced: a late answer must not touch it.
  let gone = false;
  recheck.addEventListener('click', () => {
    gone = true;
    actions.recheck();
  });
  const title = el('h2', '', 'Scegli la versione da tenere');
  // The button that opened the panel is gone: the keyboard continues from its title.
  title.tabIndex = -1;
  panel.replaceChildren(title, el('p', 'muted', 'Carico le versioni…'), recheck);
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
          el('p', 'fork-summary', version.summary),
        );
        if (actions.canKeep) {
          const keep = el('button', 'btn btn-small btn-secondary', 'Tieni questa');
          keep.type = 'button';
          keep.setAttribute(
            'aria-label',
            `Tieni questa: la versione di ${version.who} del ${localTime(version.at)}`,
          );
          keep.addEventListener('click', () => {
            for (const b of cards.querySelectorAll('button')) b.disabled = true;
            problem.textContent = '';
            actions.keep(path, version.opId).then(
              () => {
                input.toast('Versione tenuta.');
                actions.recheck();
              },
              () => {
                for (const b of cards.querySelectorAll('button')) b.disabled = false;
                keep.focus();
                problem.textContent =
                  'Non è stato possibile tenere questa versione: forse è stata già scelta su un ' +
                  'altro computer, o la sincronizzazione non è finita. Usa «Ricontrolla».';
              },
            );
          });
          card.append(keep);
        }
        cards.append(card);
      }
      panel.replaceChildren(
        title,
        el(
          'p',
          'muted',
          'Questo dato è stato cambiato su due computer quasi insieme. Le altre versioni restano ' +
            'nel registro delle modifiche.',
        ),
        ...(actions.canKeep
          ? []
          : [
              el(
                'p',
                'banner-error',
                input.unknownUser ??
                  'Per scegliere, Robin deve sapere chi sei: scegli il tuo nome al primo avvio.',
              ),
            ]),
        cards,
        problem,
        recheck,
      );
      // Moving a node takes the focus away from it: give it back.
      refocus();
    },
    () => {
      if (gone) return;
      problem.textContent = 'Non è stato possibile leggere le versioni. Usa «Ricontrolla».';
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
  body.append(
    el('p', 'banner-title', text.title),
    el('p', 'banner-detail', text.detail(count, input.reasons.length === 1)),
  );
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');
  // The files are for the person who fixes them by hand (relative paths, on screen only).
  if (text.action === 'recheck' && reason.paths.some((path) => path !== '_app/workspace.json')) {
    const list = el('details', 'banner-files');
    list.append(el('summary', '', 'Mostra i file'));
    const ul = el('ul');
    for (const path of reason.paths) ul.append(el('li', '', path));
    list.append(ul);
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
            input.toast('Dati della cartella aggiornati.');
            actions.recheck();
          },
          () => failed('Non è stato possibile aggiornare i dati della cartella. Riprova tra poco.'),
        );
      } else {
        actions.repair(reason.paths).then(
          (result) => {
            if (result === 'repaired') {
              input.toast('Cartella riparata.');
              actions.recheck();
            } else {
              const refused =
                'Alcuni dati non si possono riparare da soli: aspetta che Dropbox finisca e ' +
                'riprova; se resta, serve sistemarli a mano.';
              const failedText =
                'Robin non è riuscito a completare alcune riparazioni: controlla che Dropbox sia ' +
                'acceso e che ci sia spazio sul disco, poi riprova.';
              failed(
                result === 'refused'
                  ? refused
                  : result === 'failed'
                    ? failedText
                    : `${failedText} ${refused}`,
              );
            }
          },
          () => failed('Non è stato possibile riparare la cartella. Riprova tra poco.'),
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
    text.append(
      el('p', 'banner-title', 'Non riesco a controllare la cartella.'),
      el('p', 'banner-detail', 'I dati qui sotto potrebbero non essere aggiornati.'),
    );
    box.append(
      mark,
      text,
      toneButton('Ricontrolla', 'neutral', () => input.actions.recheck()),
    );
    banners.unshift(box);
  }
  container.replaceChildren(...banners);
}
