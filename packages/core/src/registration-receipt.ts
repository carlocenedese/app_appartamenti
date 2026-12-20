/** The revenue agency's registration receipt (plan 77): read from its text, matched to a contract. */
import type { Contract } from './model';
import { isoDate, italianDate } from './period';
import type { ISODate } from './period';

export interface RegistrationReceipt {
  code: string;
  date: ISODate;
  from: ISODate;
  signedOn: ISODate;
}

const MARKER = /RICEVUTA\s+DI\s+AVVENUTA\s+REGISTRAZIONE/;
const CODE = /codice\s+identificativo(?:\s+del\s+contratto)?\s+([a-z0-9]{17})\b/gi;
// `29/10/2026` or `29 ottobre 2026` (R582).
const D = String.raw`(\d{2}\/\d{2}\/\d{4}|\d{1,2}[°º]?[ \t]+[A-Za-z]+\.?[ \t]+\d{4})`;
const REGISTERED = new RegExp(String.raw`registrato\s+il\s+${D}`);
const FROM = new RegExp(String.raw`Durata\s+dal\s+${D}`);
const SIGNED = new RegExp(String.raw`Data\s+di\s+stipula\s+${D}`);

function dateOf(text: string, re: RegExp): ISODate | undefined {
  const m = re.exec(text);
  if (m === null) return undefined;
  const [day, month, year] = (m[1] ?? '').split('/');
  if (year === undefined) return italianDate(m[1] ?? '');
  try {
    return isoDate(`${year}-${month ?? ''}-${day ?? ''}`);
  } catch {
    return undefined;
  }
}

/** The facts of a «ricevuta di avvenuta registrazione», or `undefined` if any is missing. */
export function registrationReceipt(text: string): RegistrationReceipt | undefined {
  if (!MARKER.test(text)) return undefined;
  // The phrase in any case, the code only as written: a lowercase word is not a code.
  const code = [...text.matchAll(CODE)]
    .map((m) => m[1] ?? '')
    .find((c) => /^[A-Z0-9]{17}$/.test(c));
  const date = dateOf(text, REGISTERED);
  const from = dateOf(text, FROM);
  const signedOn = dateOf(text, SIGNED);
  if (code === undefined || date === undefined || from === undefined || signedOn === undefined) {
    return undefined;
  }
  return { code, date, from, signedOn };
}

/** The id of the one live contract the receipt is about, or `undefined` if none or unclear. */
export function receiptContract(
  receipt: RegistrationReceipt,
  contracts: readonly Pick<Contract, 'id' | 'start' | 'signedOn' | 'deleted'>[],
): string | undefined {
  const byStart = contracts.filter(
    (c) => c.deleted !== true && c.start === receipt.from.slice(0, 7),
  );
  if (byStart.length === 1) return byStart[0]?.id;
  const bySigned = byStart.filter((c) => c.signedOn === receipt.signedOn);
  return bySigned.length === 1 ? bySigned[0]?.id : undefined;
}
