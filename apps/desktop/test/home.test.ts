import { beforeEach, describe, expect, it, vi } from 'vitest';
import { longDate, renderHome } from '../src/home';
import type { HomeInput } from '../src/home';
import type { HomeModel, HomeRow } from '../src/home-model';
import type { Cents } from '@bollette/core';
import { infoText } from './helpers/info';

const row = (n: number, level: HomeRow['level'] = 'todo'): HomeRow => ({
  level,
  icon: 'deadlines',
  title: `Scadenze di Appartamento ${String(n)}`,
  detail: '1 da pagare',
  action: 'Apri le scadenze',
  href: '#/scadenze',
});
const model = (over: Partial<HomeModel> = {}): HomeModel => ({
  rows: [],
  cards: [
    {
      apartmentId: 'a1',
      name: 'appartamento Uno',
      level: 'ok',
      label: 'Tutto a posto',
      href: '#/appartamenti/a1/affitti',
    },
  ],
  reviewCount: 0,
  ...over,
});

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
});
function render(state: HomeInput['state'], over: Partial<HomeInput> = {}) {
  renderHome(outlet, { today: '2026-11-24', hour: 9, userName: 'Elena', state, ...over });
}
const text = (selector: string) => outlet.querySelector(selector)?.textContent;

describe('longDate', () => {
  it('writes the day in Italian, whatever the time zone of the computer', () => {
    expect(longDate('2026-11-24')).toBe('Martedì 24 novembre 2026');
    expect(longDate('2027-01-01')).toBe('Venerdì 1 gennaio 2027');
  });
});

describe('renderHome', () => {
  it('greets by the hour, with the name when there is one', () => {
    render({ kind: 'ready', model: model() });
    expect(text('.overline')).toBe('Martedì 24 novembre 2026');
    expect(text('h1')).toBe('Buongiorno, Elena.');
    render({ kind: 'ready', model: model() }, { hour: 15 });
    expect(text('h1')).toBe('Buon pomeriggio, Elena.');
    render({ kind: 'ready', model: model() }, { hour: 21, userName: ' ' });
    expect(text('h1')).toBe('Buonasera.');
  });

  it('says there is nothing to do, with no «Rivedi»', () => {
    render({ kind: 'ready', model: model() });
    expect(text('.page-head .muted')).toBe('Niente da fare: è tutto a posto.');
    expect(outlet.querySelector('.btn-primary')).toBeNull();
    // The header says it already: no empty «Cose da fare» (audit A21).
    expect(outlet.querySelector('.home-todo')).toBeNull();
    expect(outlet.querySelector('.list')).toBeNull();
  });

  it('sums up the things to do and how many are late', () => {
    const summary = (rows: HomeRow[]) => {
      render({ kind: 'ready', model: model({ rows }) });
      return text('.page-head .muted');
    };
    expect(summary([row(1)])).toBe('Una cosa da fare.');
    expect(summary([row(1, 'late')])).toBe('Una cosa da fare. È in ritardo.');
    expect(summary([row(1, 'late'), row(2)])).toBe('Due cose da fare. Una è in ritardo.');
    expect(summary([row(1, 'late'), row(2, 'late'), row(3)])).toBe(
      'Tre cose da fare. Due sono in ritardo.',
    );
  });

  it('shows the image of each apartment on its card, as «Appartamenti» does (R572)', () => {
    const avatarOf = vi.fn((_target: unknown, name: string, options?: { className?: string }) => {
      const node = document.createElement('span');
      node.className = `avatar avatar-robin ${options?.className ?? ''}`;
      node.dataset.name = name;
      return node;
    });
    render({ kind: 'ready', model: model() }, { avatarOf });
    expect(avatarOf).toHaveBeenCalledWith({ kind: 'apartment', id: 'a1' }, 'appartamento Uno', {
      className: 'card-avatar',
    });
    const head = outlet.querySelector('.cards .card-head') as HTMLElement;
    expect(head.querySelector('.avatar.card-avatar')).not.toBeNull();
    expect(head.querySelector('.tile')).toBeNull();
  });

  it('keeps the initial when no image is given', () => {
    render({ kind: 'ready', model: model() });
    expect(outlet.querySelector('.cards .card-head .tile')?.textContent).toBe('A');
  });

  it('tells on hover over a card what there is to do (R570)', () => {
    const card = {
      apartmentId: 'a1',
      name: 'appartamento Uno',
      level: 'todo' as const,
      label: '2 cose da fare',
      todo: ['Scadenze: 1 da pagare', 'Da rivedere: 1 documento'],
      href: '#/appartamenti/a1/affitti',
    };
    render({ kind: 'ready', model: model({ cards: [card] }) });
    const label = outlet.querySelector('.cards .status') as HTMLElement;
    expect(label.title).toBe('Scadenze: 1 da pagare\nDa rivedere: 1 documento');
    expect(label.querySelector('.visually-hidden')?.textContent).toBe(
      ': Scadenze: 1 da pagare; Da rivedere: 1 documento.',
    );
  });

  it('links «Rivedi» with the count to «Da rivedere»', () => {
    render({ kind: 'ready', model: model({ reviewCount: 5 }) });
    const review = outlet.querySelector('.page-head a.btn-primary') as HTMLAnchorElement;
    expect(review.textContent).toBe('Rivedi (5)');
    expect(review.getAttribute('href')).toBe('#/da-rivedere');
  });

  it('shows «Da rivedere» only as the button, with its icon (R567)', () => {
    const reviewRow = { ...row(1), icon: 'review' as const, href: '#/da-rivedere' };
    render({ kind: 'ready', model: model({ reviewCount: 16, rows: [reviewRow, row(2)] }) });
    const review = outlet.querySelector('.page-head a.btn-primary') as HTMLAnchorElement;
    expect(review.querySelector('.icon-review')?.getAttribute('aria-hidden')).toBe('true');
    expect(review.textContent).toBe('Rivedi (16)');
    const rows = [...outlet.querySelectorAll('ul.list > li > a.list-row')];
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(['#/scadenze']);
    expect(outlet.textContent).toContain('Due cose da fare.');
  });

  it('counts the rows left out without «Da rivedere» (R567)', () => {
    const reviewRow = { ...row(9), icon: 'review' as const, href: '#/da-rivedere' };
    render({
      kind: 'ready',
      model: model({ reviewCount: 2, rows: [reviewRow, row(1), row(2), row(3), row(4)] }),
    });
    expect(outlet.querySelectorAll('ul.list > li')).toHaveLength(4);
    expect(outlet.textContent).not.toContain("C'è un'altra cosa da fare");
    render({
      kind: 'ready',
      model: model({ reviewCount: 2, rows: [reviewRow, row(1), row(2), row(3), row(4), row(5)] }),
    });
    expect(outlet.textContent).toContain("C'è un'altra cosa da fare");
  });

  it('leaves out «Cose da fare» when only «Da rivedere» waits (R567)', () => {
    const reviewRow = { ...row(1), icon: 'review' as const, href: '#/da-rivedere' };
    render({ kind: 'ready', model: model({ reviewCount: 16, rows: [reviewRow] }) });
    expect(outlet.querySelector('.home-todo')).toBeNull();
    expect(outlet.textContent).not.toContain('Niente da fare per ora.');
    expect(outlet.textContent).toContain('Una cosa da fare.');
  });

  it('draws each thing to do as one link, with its level in words for screen readers', () => {
    render({ kind: 'ready', model: model({ rows: [row(1, 'late'), { ...row(2), detail: '' }] }) });
    const rows = [...outlet.querySelectorAll('ul.list > li > a.list-row')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.getAttribute('href')).toBe('#/scadenze');
    expect(rows[0]?.querySelector('.list-title')?.textContent).toBe(' Scadenze di Appartamento 1');
    expect(rows[0]?.querySelector('.sign')?.getAttribute('aria-label')).toBe('in ritardo');
    expect(rows[0]?.querySelector('.list-detail')?.textContent).toBe('1 da pagare');
    expect(rows[0]?.querySelector('.list-action')?.textContent).toBe('Apri le scadenze');
    expect(rows[1]?.querySelector('.sign')?.getAttribute('aria-label')).toBe('da fare');
    expect(rows[1]?.querySelector('.list-detail')).toBeNull();
    expect(rows[0]?.querySelectorAll('a, button')).toHaveLength(0);
  });

  it('shows four rows at most and says where the others are', () => {
    render({ kind: 'ready', model: model({ rows: [1, 2, 3, 4, 5].map((n) => row(n)) }) });
    expect(outlet.querySelectorAll('.list-row')).toHaveLength(4);
    expect(text('.home-todo > .muted')).toBe(
      "C'è un'altra cosa da fare: le trovi in «Da rivedere», in «Scadenze e pagamenti» e nelle schede degli appartamenti.",
    );
    render({ kind: 'ready', model: model({ rows: [1, 2, 3, 4, 5, 6].map((n) => row(n)) }) });
    expect(text('.home-todo > .muted')).toBe(
      'Ci sono altre 2 cose da fare: le trovi in «Da rivedere», in «Scadenze e pagamenti» e nelle schede degli appartamenti.',
    );
    expect(text('.page-head .muted')).toBe('Sei cose da fare.');
  });

  it('makes the whole card of an apartment one link, with shape and word for its level', () => {
    render({ kind: 'ready', model: model() });
    const card = outlet.querySelector('.cards > a.card-link') as HTMLAnchorElement;
    expect(card.getAttribute('href')).toBe('#/appartamenti/a1/affitti');
    expect(card.querySelector('.tile')?.textContent).toBe('A');
    expect(card.querySelector('.card-name')?.textContent).toBe('appartamento Uno');
    expect(card.querySelector('.status-ok')?.textContent).toBe('Tutto a posto');
    expect(card.querySelector('.sign-ok')).not.toBeNull();
    expect(card.querySelectorAll('a, button')).toHaveLength(0);
    expect(outlet.textContent).not.toContain('Apri');
  });

  it('points to the apartments when there is none', () => {
    render({ kind: 'ready', model: model({ cards: [] }) });
    expect(outlet.querySelector('.cards')).toBeNull();
    expect(outlet.querySelector('.home-apartments a')?.getAttribute('href')).toBe('#/appartamenti');
  });

  it('shows grey blocks while it loads, and tells screen readers', () => {
    render({ kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    expect(text('[role="status"]')).toBe('Caricamento dei dati…');
    expect(outlet.querySelectorAll('.placeholder-row')).toHaveLength(4);
    expect(outlet.querySelectorAll('.placeholder-card')).toHaveLength(3);
    expect(text('h1')).toBe('Buongiorno, Elena.');
    expect(outlet.querySelector('.page-head .muted')).toBeNull();
    render({ kind: 'ready', model: model() });
    expect(outlet.hasAttribute('aria-busy')).toBe(false);
    expect(outlet.querySelector('.placeholder')).toBeNull();
  });

  it('says the folder is not reachable and retries', () => {
    const onRetry = vi.fn();
    render({ kind: 'error', reason: 'unreachable', onRetry });
    const box = outlet.querySelector('.page-error') as HTMLElement;
    const alert = box.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.querySelector('h2')?.textContent).toBe('Non trovo la cartella di Robin');
    expect(alert.querySelector('button')).toBeNull();
    expect(box.hasAttribute('role')).toBe(false);
    expect(box.querySelector('p')?.textContent).toContain('Dropbox');
    (box.querySelector('button.btn-primary') as HTMLButtonElement).click();
    expect(onRetry).toHaveBeenCalledOnce();
    expect(outlet.querySelector('.home-todo')).toBeNull();
  });

  it('says the folder is to repair when an operation was left half done', () => {
    render({ kind: 'error', reason: 'inconsistent', onRetry: () => undefined });
    expect(text('.page-error h2')).toBe('La cartella va riparata');
    render({ kind: 'error', reason: 'unreadable', onRetry: () => undefined });
    expect(text('.page-error h2')).toBe('Alcuni dati non si leggono');
    render({ kind: 'error', reason: 'failed', onRetry: () => undefined });
    expect(text('.page-error h2')).toBe('Qualcosa non ha funzionato');
  });

  it('has no history of the operations: it is in Cronologia alone (17 Dec 2026)', () => {
    render({ kind: 'ready', model: model() });
    expect(outlet.querySelector('.home-recent')).toBeNull();
    expect(outlet.textContent).not.toContain('Operazioni recenti');
  });

  it('offers at the first start to import the bills of the year in course (plan 94)', () => {
    const one = vi.fn();
    render({ kind: 'ready', model: model() }, { firstBills: [{ name: 'Casa', import: one }] });
    expect(text('.home-first-bills h2')).toBe('Le bollette dell’anno in corso');
    // How the copies go, in the «i» (audit A18).
    expect(outlet.querySelector('.home-first-bills p')).toBeNull();
    expect(
      infoText(
        outlet.querySelector('.home-first-bills') ?? outlet,
        'Informazioni su Le bollette dell’anno in corso',
      ),
    ).toContain('Robin non ricorda la cartella');
    outlet.querySelector<HTMLButtonElement>('.home-first-bills .btn')?.click();
    expect(one).toHaveBeenCalledOnce();
    const two = { name: 'Altra', import: vi.fn() };
    render({ kind: 'ready', model: model() }, { firstBills: [{ name: 'Casa', import: one }, two] });
    expect(
      [...outlet.querySelectorAll('.home-first-bills .btn')].map((b) => b.textContent),
    ).toEqual(['Importa per Casa', 'Importa per Altra']);
    render({ kind: 'ready', model: model() }, { firstBills: [] });
    expect(outlet.querySelector('.home-first-bills')).toBeNull();
    render({ kind: 'loading' }, { firstBills: [two] });
    expect(outlet.querySelector('.home-first-bills')).toBeNull();
  });

  it('says when the folder was last read and offers another folder (plan 85)', () => {
    const onOtherFolder = vi.fn();
    render({
      kind: 'error',
      reason: 'unreachable',
      onRetry: () => undefined,
      lastLoaded: '2026-11-23T10:00:00.000Z',
      onOtherFolder,
    });
    expect(text('.page-error .page-error-last')).toMatch(
      /^Ultimo aggiornamento riuscito: 23\/11\/2026 \d\d:\d\d\.$/,
    );
    const other = [...outlet.querySelectorAll('.page-error button')].find(
      (b) => b.textContent === "Scegli un'altra cartella",
    ) as HTMLButtonElement;
    other.click();
    expect(onOtherFolder).toHaveBeenCalledOnce();
    render({ kind: 'error', reason: 'unreachable', onRetry: () => undefined });
    expect(outlet.querySelector('.page-error-last')).toBeNull();
    expect(outlet.querySelectorAll('.page-error button')).toHaveLength(1);
  });

  it('offers «Cerca la cartella spostata» for an unreachable folder only (plan 104)', () => {
    const onMovedFolder = vi.fn();
    const labels = () =>
      [...outlet.querySelectorAll('.page-error button')].map((b) => b.textContent);
    render({ kind: 'error', reason: 'unreachable', onRetry: () => undefined, onMovedFolder });
    // «Riprova» first, right under the message (audit A33).
    expect(labels()).toEqual(['Riprova', 'Cerca la cartella spostata']);
    (outlet.querySelectorAll('.page-error button')[1] as HTMLButtonElement).click();
    expect(onMovedFolder).toHaveBeenCalledOnce();
    render({ kind: 'error', reason: 'unreadable', onRetry: () => undefined, onMovedFolder });
    expect(labels()).toEqual(['Riprova']);
  });
});

describe('«Affitti: n su m in regola» in the Home (R518)', () => {
  it('is a link to where the rents are, only when the model has it', () => {
    render({
      kind: 'ready',
      model: model({ rents: { text: 'Affitti: 2 su 3 in regola', href: '#/appartamenti' } }),
    });
    const link = outlet.querySelector<HTMLAnchorElement>('.home-rents a');
    expect(link?.textContent).toBe('Affitti: 2 su 3 in regola');
    expect(link?.getAttribute('href')).toBe('#/appartamenti');
    expect(link?.getAttribute('title')).toBeNull();
    expect(
      infoText(outlet.querySelector('.home-rents') ?? outlet, 'Informazioni su Appartamenti'),
    ).toBe(
      'In regola: ogni mese fino a oggi pagato per intero.\nSaldo di cassa: entrate meno uscite riconciliate del conto, da sempre.',
    );
    render({ kind: 'ready', model: model() });
    expect(outlet.querySelector('.home-rents a')).toBeNull();
  });
});

describe('the cash balance on the cards (#35)', () => {
  const cash = (value: number | undefined): HomeModel => {
    const [card] = model().cards;
    if (card === undefined) throw new Error('no card');
    return model({
      cards: [{ ...card, ...(value === undefined ? {} : { cash: value as Cents }) }],
    });
  };
  const line = () => text('.card-cash');
  it('says «Saldo di cassa» with the amount, red when negative, «—» without movements', () => {
    render({ kind: 'ready', model: cash(138000) });
    expect(line()).toBe('Saldo di cassa € 1.380,00');
    expect(outlet.querySelector('.card-cash .amount.negative')).toBeNull();
    // In the «i» above the cards, for the keyboard too (audit A6).
    expect(outlet.querySelector('.card-cash')?.getAttribute('title')).toBeNull();
    expect(
      infoText(outlet.querySelector('.home-rents') ?? outlet, 'Informazioni su Appartamenti'),
    ).toBe('Saldo di cassa: entrate meno uscite riconciliate del conto, da sempre.');
    render({ kind: 'ready', model: cash(-6300) });
    expect(line()).toBe('Saldo di cassa - € 63,00');
    expect(outlet.querySelector('.card-cash .amount.negative')).not.toBeNull();
    render({ kind: 'ready', model: cash(undefined) });
    expect(line()).toBe('Saldo di cassa —');
  });
});
