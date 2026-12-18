import { describe, expect, it } from 'vitest';
import type { ApartmentDashboard, Cents, SettlementStatusRow } from '@bollette/core';
import { codeLevel, homeModel } from '../src/home-model';

const apartments = [
  { id: 'a1', name: 'Appartamento Uno' },
  { id: 'a2', name: 'Appartamento Due' },
];
const board = (apartmentId: string, counts: Record<string, number>): ApartmentDashboard => ({
  apartmentId,
  counts,
  consumptionThresholds: true,
});
function model(boards: ApartmentDashboard[], settlements: SettlementStatusRow[] = []) {
  return homeModel({ apartments, dashboard: { apartments: boards, settlements } });
}

describe('codeLevel (spec §10, R415; levels of user1, 4 December 2026: A)', () => {
  it('is late only for what is past its date', () => {
    expect(codeLevel('scadenza:in-ritardo')).toBe('late');
    expect(codeLevel('condominio:senza-addebito')).toBe('late');
    expect(codeLevel('conguaglio:canone-non-incassato')).toBe('late');
  });

  it('is to do for a movement not used and a consumption far above the average', () => {
    expect(codeLevel('movimento-senza-uso')).toBe('todo');
    expect(codeLevel('consumi:rosso')).toBe('todo');
  });

  it('is to do for the rest, also for a code it does not know', () => {
    expect(codeLevel('documento-da-rivedere')).toBe('todo');
    expect(codeLevel('scadenza:in-scadenza')).toBe('todo');
    expect(codeLevel('conguaglio:da-saldare')).toBe('todo');
    expect(codeLevel('nuovo:codice')).toBe('todo');
  });

  it('is nothing for the counts that ask for no action now (R415)', () => {
    expect(codeLevel('conguaglio:voci-in-attesa')).toBeUndefined();
    expect(codeLevel('conguaglio:mesi-senza-inquilini')).toBeUndefined();
    expect(codeLevel('scadenza:da-pagare')).toBeUndefined();
    // True of every instalment still to come; a late one is `scadenza:in-ritardo` as well.
    expect(codeLevel('scadenza-controllo:periodo-senza-estratto')).toBeUndefined();
    expect(codeLevel('scadenza-controllo:importo-diverso')).toBe('todo');
    expect(codeLevel('condominio:in-programma')).toBeUndefined();
    expect(codeLevel('condominio:in-attesa')).toBeUndefined();
  });
});

describe('homeModel', () => {
  it('is all in order with no counts', () => {
    const home = model([board('a1', {}), board('a2', {})]);
    expect(home.rows).toEqual([]);
    expect(home.reviewCount).toBe(0);
    expect(home.cards).toEqual([
      {
        apartmentId: 'a1',
        name: 'Appartamento Uno',
        level: 'ok',
        label: 'Tutto a posto',
        href: '#/appartamenti/a1/affitti',
      },
      {
        apartmentId: 'a2',
        name: 'Appartamento Due',
        level: 'ok',
        label: 'Tutto a posto',
        href: '#/appartamenti/a2/affitti',
      },
    ]);
  });

  it('sums what waits in «Da rivedere» over the apartments into one row', () => {
    const home = model([
      board('a1', { 'documento-da-rivedere': 2 }),
      board('a2', { 'documento-da-rivedere': 1, 'movimento-senza-uso': 2 }),
    ]);
    expect(home.reviewCount).toBe(5);
    expect(home.rows).toEqual([
      {
        level: 'todo',
        icon: 'review',
        title: '5 voci da rivedere: 3 documenti e 2 movimenti',
        detail: '',
        action: 'Rivedi',
        href: '#/da-rivedere',
      },
    ]);
    expect(home.cards.map((c) => [c.level, c.label])).toEqual([
      ['todo', '1 cosa da fare'],
      ['todo', '1 cosa da fare'],
    ]);
  });

  it('lists what there is to do on each card, for the hover hint (R570)', () => {
    const home = model([
      board('a1', { 'documento-da-rivedere': 2, 'movimento-senza-uso': 1 }),
      board('a2', {}),
    ]);
    expect(home.cards[0]?.todo).toEqual(['Da rivedere: 2 documenti e 1 movimento']);
    expect(home.cards[1]?.todo).toBeUndefined();
    const deadlines = model([board('a1', { 'scadenza:in-ritardo': 2 })]);
    expect(deadlines.cards[0]?.todo).toEqual([`Scadenze: ${deadlines.rows[0]?.detail ?? ''}`]);
    // A name that occurs inside a title stays whole; the period of a settlement stays.
    const named = homeModel({
      apartments: [{ id: 'a1', name: 'Scadenze' }],
      dashboard: {
        apartments: [board('a1', { 'conguaglio:da-saldare': 1, 'sconosciuto:nuovo': 1 })],
        settlements: [{ apartmentId: 'a1', periodLabel: '2025-26', closed: true, step: 'inviato' }],
      },
    });
    expect(named.cards[0]?.todo?.map((line) => line.slice(0, line.indexOf(':')))).toEqual([
      'Conguaglio 2025-26',
      'Da controllare',
    ]);
  });

  it('writes singulars', () => {
    const home = model([board('a1', { 'documento-da-rivedere': 1 })]);
    expect(home.rows[0]?.title).toBe('1 voce da rivedere: 1 documento');
    expect(home.rows[0]?.level).toBe('todo');
  });

  it('makes one row per apartment and family, with what there is to do in words', () => {
    const home = model(
      [
        board('a1', {
          'conguaglio:da-saldare': 3,
          'conguaglio:forfait-da-verificare': 1,
          'conguaglio:voci-in-attesa': 4,
        }),
        board('a2', {
          'scadenza:da-pagare': 1,
          'scadenza:in-scadenza': 1,
          'scadenza:in-ritardo': 2,
          'scadenza-controllo:importo-diverso': 1,
          'scadenza-controllo:periodo-senza-estratto': 1,
        }),
      ],
      [{ apartmentId: 'a1', periodLabel: '2025-26', closed: true, step: 'inviato' }],
    );
    expect(home.rows).toEqual([
      {
        level: 'late',
        icon: 'deadlines',
        title: 'Scadenze di Appartamento Due',
        // An instalment no statement covers yet asks for nothing by itself (R436).
        detail: '2 in ritardo · 1 in scadenza · 1 da controllare',
        action: 'Apri le scadenze',
        href: '#/scadenze',
      },
      {
        level: 'todo',
        icon: 'apartments',
        title: 'Conguaglio 2025-26 di Appartamento Uno',
        detail: '3 inquilini da saldare · 1 forfait da verificare',
        action: 'Apri il conguaglio',
        // The row names one period: its link opens that one (plan 41).
        href: '#/appartamenti/a1/conguaglio/2025-26',
      },
    ]);
  });

  it('covers every family and keeps a code it does not know', () => {
    const home = model([
      board('a1', {
        'caparra:mancante': 1,
        'contratto:takeover-dates': 1,
        'contratto:unlinked-tenancy': 1,
        'presenza:oltre-il-contratto': 2,
        'condominio:da-verificare': 1,
        'condominio:recupero-oltre-spesa': 1,
        'condominio:senza-addebito': 2,
        'condominio:importo-diverso': 1,
        'condominio:duplicato': 1,
        'condominio:in-programma': 7,
        'tasse:discrepanza': 2,
        'tasse:stima-mancante': 1,
        'consumi:rosso': 1,
        'nuovo:codice': 3,
      }),
    ]);
    expect(home.rows.map((r) => [r.level, r.title, r.detail, r.action, r.href])).toEqual([
      [
        'late',
        'Condominio di Appartamento Uno',
        '2 rate scadute senza addebito · 1 da verificare · 1 rata con recupero oltre la spesa · ' +
          '1 rata di importo diverso · 1 rata addebitata due volte',
        'Apri il condominio',
        '#/appartamenti/a1/condominio',
      ],
      [
        'todo',
        'Inquilini e contratti di Appartamento Uno',
        '1 caparra mancante · 2 contratti da controllare · 2 presenze oltre il contratto',
        'Apri gli inquilini',
        '#/appartamenti/a1/inquilini',
      ],
      [
        'todo',
        'Tasse e stime di Appartamento Uno',
        '2 discrepanze · stima mancante',
        'Apri le tasse',
        '#/tasse',
      ],
      [
        'todo',
        'Consumi di Appartamento Uno',
        '1 consumo molto sopra la media',
        'Apri le bollette',
        '#/appartamenti/a1/bollette',
      ],
      [
        'todo',
        'Da controllare in Appartamento Uno',
        '3 da controllare',
        "Apri l'appartamento",
        '#/appartamenti/a1/affitti',
      ],
    ]);
    expect(home.cards[0]).toMatchObject({ level: 'late', label: 'In ritardo · 5 cose da fare' });
  });

  it('leaves the label out of the title with two settlement periods of one apartment', () => {
    const home = model(
      [board('a1', { 'conguaglio:da-inviare': 1 })],
      [
        { apartmentId: 'a1', periodLabel: '2025-26' },
        { apartmentId: 'a1', periodLabel: '2026-27' },
      ],
    );
    expect(home.rows[0]?.title).toBe('Conguaglio di Appartamento Uno');
    expect(home.rows[0]?.detail).toBe('da inviare');
  });

  it('counts what a phrase would otherwise say once', () => {
    const home = model([
      board('a1', {
        'conguaglio:da-inviare': 2,
        'conguaglio:supplementare': 2,
        'conguaglio:non-calcolabile': 2,
        'conguaglio:dati-cambiati': 2,
        'consumi:giallo': 2,
      }),
    ]);
    expect(home.rows.map((r) => r.detail)).toEqual([
      '2 da inviare · 2 conguagli supplementari da fare · ' +
        '2 periodi non calcolabili · dati cambiati dopo la chiusura in 2 periodi',
      '2 consumi sopra la media',
    ]);
    const one = model([
      board('a1', { 'conguaglio:supplementare': 1, 'conguaglio:non-calcolabile': 1 }),
    ]);
    expect(one.rows[0]?.detail).toBe('conguaglio supplementare da fare · non calcolabile');
  });

  it('makes no row for counts that ask for no action, and ignores unknown apartments', () => {
    const home = model([
      board('a1', {
        'conguaglio:voci-in-attesa': 2,
        'conguaglio:mesi-senza-inquilini': 1,
        'scadenza:da-pagare': 3,
        'condominio:in-programma': 4,
        // An instalment still to come that no statement covers yet (R436).
        'scadenza-controllo:periodo-senza-estratto': 2,
      }),
      board('gone', { 'scadenza:in-ritardo': 1 }),
    ]);
    expect(home.rows).toEqual([]);
    expect(home.cards.map((c) => c.level)).toEqual(['ok', 'ok']);
  });
});

describe('«Affitti: n su m in regola» (R518, R510 d: «Inquilini»)', () => {
  it('sums the counts of «Affitti», and leads to its tab, or to the apartments when several', () => {
    const one = homeModel({
      apartments: [{ id: 'a1', name: 'Appartamento Uno' }],
      dashboard: { apartments: [], settlements: [] },
      rents: { n: 2, of: 3 },
    });
    expect(one.rents).toEqual({
      text: 'Affitti: 2 su 3 in regola',
      href: '#/appartamenti/a1/affitti',
    });
    const both = homeModel({
      apartments,
      dashboard: { apartments: [], settlements: [] },
      rents: { n: 4, of: 4 },
    });
    expect(both.rents).toEqual({ text: 'Affitti: 4 su 4 in regola', href: '#/appartamenti' });
    // Nobody with a month up to today, or not read: not said.
    expect(model([]).rents).toBeUndefined();
    expect(
      homeModel({
        apartments,
        dashboard: { apartments: [], settlements: [] },
        rents: { n: 0, of: 0 },
      }).rents,
    ).toBeUndefined();
  });
});

describe('the cash balance of a card (#35)', () => {
  it('copies the balance of each apartment onto its card; absent stays absent', () => {
    const home = homeModel({
      apartments,
      dashboard: { apartments: [], settlements: [] },
      cash: { a1: 138000 as Cents },
    });
    expect(home.cards.map((c) => c.cash)).toEqual([138000, undefined]);
  });
});
