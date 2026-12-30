import { describe, expect, it } from 'vitest';
import {
  button,
  closedPeriodText,
  formatPercent,
  parsePercent,
  readOnlyText,
  saveErrorMessage,
} from '../src/view-util';

describe('parsePercent', () => {
  it.each([
    ['33,33', 3333],
    ['33.33', 3333],
    ['100', 10000],
    ['0,5', 50],
    ['12,05', 1205],
    [' 7 ', 700],
    ['', 0],
  ])('reads %j as %j basis points', (text, expected) => {
    expect(parsePercent(text)).toBe(expected);
  });

  it.each(['33,333', 'abc', '-5', '1,2,3', '1000', '33,', ',5', '1e2'])('rejects %j', (text) => {
    expect(parsePercent(text)).toBeUndefined();
  });
});

describe('formatPercent', () => {
  it('writes two decimals with a comma', () => {
    expect(formatPercent(3333)).toBe('33,33%');
    expect(formatPercent(10000)).toBe('100,00%');
    expect(formatPercent(5)).toBe('0,05%');
  });
});

describe('saveErrorMessage', () => {
  it('names the stale write and hides every other error', () => {
    const stale = Object.assign(new Error('rev 3 vs 4'), { name: 'StaleWriteError' });
    expect(saveErrorMessage(stale)).toBe(
      "Un'altra persona ha cambiato questa utenza. Ricarica e riprova.",
    );
    expect(saveErrorMessage(new Error('secret path /x'))).toBe(
      'Non è stato possibile salvare. Riprova tra poco.',
    );
    expect(saveErrorMessage('boh')).toBe('Non è stato possibile salvare. Riprova tra poco.');
  });
});

describe('saveErrorMessage and a folder of an older format (audit SCREENS-1)', () => {
  it('says to press «Aggiorna i dati» of the banner, never to try again in a moment', async () => {
    const { OlderFormatError, NewerDataError } = await import('@bollette/core');
    expect(saveErrorMessage(new OlderFormatError())).toBe(
      'La cartella è in sola lettura: premi «Aggiorna i dati» nell’avviso in alto, poi riprova.',
    );
    expect(readOnlyText(new OlderFormatError())).toBe(saveErrorMessage(new OlderFormatError()));
    expect(readOnlyText(new NewerDataError('_app/workspace.json'))).toBeUndefined();
    expect(readOnlyText(new Error('x'))).toBeUndefined();
  });
});

describe('saveErrorMessage and a closed period (third review, finding 2; plan 88, R1-I4)', () => {
  it('words a closed period and a refused undo for the screen: no id, no path, no command', async () => {
    const { ClosedPeriodError, ClosingUndoError } = await import('@bollette/core');
    const closed = new ClosedPeriodError('_app/dati/supply/sup-1.json', 'apt-x', '2025-26');
    expect(saveErrorMessage(closed)).toBe(
      'Il conguaglio 2025-26 è chiuso: per questa modifica riaprilo con «Riapri il conguaglio» nella scheda Conguaglio.',
    );
    const several = new ClosedPeriodError('_app/dati/apartment/apt-x.json', 'apt-x', '2024-25', [
      '2025-26',
    ]);
    expect(saveErrorMessage(several)).toBe(
      'I conguagli 2024-25 e 2025-26 sono chiusi: per questa modifica riaprili con «Riapri il conguaglio» nella scheda Conguaglio.',
    );
    expect(closedPeriodText(['2025-26'], 'Appartamento Uno')).toBe(
      'Il conguaglio 2025-26 di Appartamento Uno è chiuso: per questa modifica riaprilo con «Riapri il conguaglio» nella scheda Conguaglio.',
    );
    expect(
      ['closing-changed', 'reopen-changed', 'closing-unknown', 'deposit-marked'].map((reason) =>
        saveErrorMessage(new ClosingUndoError(reason as 'closing-changed', 'apt-x', '2025-26')),
      ),
    ).toEqual([
      'Il conguaglio 2025-26 è cambiato dopo la chiusura: riaprilo con «Riapri il conguaglio» nella scheda Conguaglio.',
      'Il conguaglio 2025-26 è cambiato dopo la riapertura: chiudilo di nuovo con «Chiudi il conguaglio» nella scheda Conguaglio.',
      'Il conguaglio 2025-26 ora non si calcola: correggi prima i dati del periodo.',
      'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.',
    ]);
    // Re-review 1, N1: a settlement change is never told to reopen (the closing keeps its period).
    const settlement = new ClosedPeriodError(
      '_app/dati/contract/c.json',
      'apt-x',
      '2025-26',
      undefined,
      true,
    );
    expect(settlement.settlement).toBe(true);
    expect(saveErrorMessage(settlement)).toBe(
      'Il conguaglio 2025-26 è chiuso: con periodi chiusi il conguaglio del contratto resta quello con cui sono stati chiusi.',
    );
    expect(closedPeriodText(['2025-26'], 'Appartamento Uno', true)).toBe(
      'Il conguaglio 2025-26 di Appartamento Uno è chiuso: con periodi chiusi il conguaglio del contratto resta quello con cui sono stati chiusi.',
    );
    for (const text of [saveErrorMessage(closed), saveErrorMessage(several)]) {
      expect(text).not.toMatch(/apt-x|_app|riapri-periodo/);
    }
  });
});

describe('button (audit L12)', () => {
  it('is a house button, secondary or primary', () => {
    expect(button('A', () => undefined).className).toBe('btn btn-secondary');
    expect(button('B', () => undefined, true).className).toBe('btn btn-primary');
  });
});
