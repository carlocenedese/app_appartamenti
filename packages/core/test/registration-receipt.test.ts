import { describe, expect, it } from 'vitest';
import { isoDate, yearMonth } from '../src/period';
import { receiptContract, registrationReceipt } from '../src/registration-receipt';
import type { RegistrationReceipt } from '../src/registration-receipt';

const RECEIPT = [
  'Registrazione dei contratti di locazione e di affitto',
  'RICEVUTA DI AVVENUTA REGISTRAZIONE CONTRATTI DI LOCAZIONE (mod.RLI12)',
  'Ufficio territoriale di CITTÀ',
  'Codice Identificativo del contratto TXX24T123456000AA',
  "Il contratto e' stato registrato il 29/10/2026 al n. 000001-serie 3T",
  'e codice identificativo TXX24T123456000AA.',
  'Durata dal 01/10/2026 al 30/09/2027  Data di stipula 30/09/2026',
].join('\n');

const c = (id: string, start: string, signedOn?: string) => ({
  id,
  start: yearMonth(start),
  ...(signedOn ? { signedOn: isoDate(signedOn) } : {}),
});

describe('registrationReceipt', () => {
  it('reads the five facts', () => {
    expect(registrationReceipt(RECEIPT)).toEqual({
      code: 'TXX24T123456000AA',
      date: '2026-10-29',
      from: '2026-10-01',
      signedOn: '2026-09-30',
    });
  });
  it('reads dates with an Italian month name (R582)', () => {
    const text = RECEIPT.replace('29/10/2026', '29 Ott 2026').replace(
      '01/10/2026',
      '1° ottobre 2026',
    );
    expect(registrationReceipt(text)).toMatchObject({ date: '2026-10-29', from: '2026-10-01' });
    expect(registrationReceipt(RECEIPT.replace('29/10/2026', '31 Apr 2026'))).toBeUndefined();
  });
  it('refuses other documents, bad codes and bad dates', () => {
    expect(
      registrationReceipt(
        RECEIPT.replace('AVVENUTA REGISTRAZIONE', 'PRESENTAZIONE ADEMPIMENTI SUCCESSIVI'),
      ),
    ).toBeUndefined();
    expect(
      registrationReceipt(RECEIPT.replaceAll('TXX24T123456000AA', 'T0000T0001')),
    ).toBeUndefined();
    expect(registrationReceipt(RECEIPT.replace('29/10/2026', '31/02/2026'))).toBeUndefined();
    expect(registrationReceipt(RECEIPT.replace('Durata dal', 'Durata'))).toBeUndefined();
  });
  it('reads the phrase in any case, the code only as written', () => {
    expect(
      registrationReceipt(RECEIPT.replace('Codice Identificativo', 'CODICE IDENTIFICATIVO'))?.code,
    ).toBe('TXX24T123456000AA');
    // A lowercase word is not a code.
    const word = RECEIPT.replaceAll('TXX24T123456000AA', 'abcdefghijklmnopq');
    expect(registrationReceipt(word)).toBeUndefined();
    // Nor does it hide the real code after it.
    const first = RECEIPT.replace(
      'Codice Identificativo del contratto TXX24T123456000AA',
      'codice identificativo abcdefghijklmnopq',
    );
    expect(registrationReceipt(first)?.code).toBe('TXX24T123456000AA');
  });
  it('tolerates repeated spaces and line breaks', () => {
    expect(registrationReceipt(RECEIPT.replace(/\n/g, '\n\n').replace(/ /g, '  '))?.code).toBe(
      'TXX24T123456000AA',
    );
  });
});

describe('receiptContract', () => {
  const r = registrationReceipt(RECEIPT) as RegistrationReceipt;
  it('picks by start month, then by signing day', () => {
    expect(receiptContract(r, [c('a', '2026-10'), c('b', '2025-10')])).toBe('a');
    expect(receiptContract(r, [c('a', '2026-10'), c('b', '2026-10')])).toBeUndefined();
    expect(
      receiptContract(r, [c('a', '2026-10', '2026-09-30'), c('b', '2026-10', '2026-09-01')]),
    ).toBe('a');
  });
  it('ignores deleted contracts', () => {
    expect(receiptContract(r, [{ ...c('a', '2026-10'), deleted: true }])).toBeUndefined();
  });
});
