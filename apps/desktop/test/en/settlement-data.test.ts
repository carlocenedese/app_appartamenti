import { describe, expect, it } from 'vitest';
import { readJournal } from '@bollette/core';
import type {
  Cents,
  CloseMissing,
  ClosePeriodResult,
  ExcelInput,
  ISODate,
  YearMonth,
} from '@bollette/core';
import { DEMO_TODAY } from '../../src/demo-data';
import {
  closeLines,
  closeOutcome,
  closeSettlement,
  excelText,
  loadSettlementData,
  markSent,
  namesList,
  reopenSettlement,
  saveMessage,
  tenantMessage,
} from '../../src/settlement-data';
import type { SettlementView, TenantRow } from '../../src/settlement-data';
import { openTrialFolder } from '../../src/trial-folder';
import { TEXT } from '../../src/settlement-data.text';

const row = (over: Partial<TenantRow>): TenantRow => ({
  tenantId: 't',
  name: 'Marco T.',
  months: 12,
  costs: 41860 as Cents,
  forfait: 36000 as Cents,
  due: 5860 as Cents,
  remaining: 5860 as Cents,
  state: 'da-pagare',
  ...over,
});
const view = (rows: TenantRow[]): SettlementView => ({
  label: '2025-26',
  from: '2025-10' as YearMonth,
  to: '2026-09' as YearMonth,
  step: { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 1 },
  costs: 187300 as Cents,
  forfait: 174000 as Cents,
  difference: 13300 as Cents,
  items: 31,
  pending: 0,
  bills: 31,
  unassigned: 0 as Cents,
  toReceive: { amount: 0 as Cents, names: [] },
  toReturn: { amount: 0 as Cents, names: [], deposit: [] },
  rows,
  categories: [],
});

describe('the words of «Conguaglio» in English', () => {
  it('lists first names with «and»; the message to the tenants stays Italian', () => {
    expect(namesList(['Marco T.', 'Sofia B.', 'Luca P.'])).toBe('Marco, Sofia and Luca');
    expect(
      tenantMessage(
        view([row({}), row({ name: 'Anna V.', remaining: -5460 as Cents, state: 'deposit' })]),
        'Flat One',
      ),
    ).toBe(
      'Ciao a tutti, ecco il conguaglio 2025-26 di Flat One: costi € 1.873,00, forfait versati € 1.740,00. ' +
        'Da pagare: Marco € 58,60. Ad Anna restituisco € 54,60 insieme alla caparra.',
    );
  });

  it('a tenant without a record and two who owe: the message stays Italian', () => {
    expect(
      tenantMessage(
        view([
          row({}),
          row({ tenantId: 'x', name: 'Tenant without details', noCard: true }),
          row({ name: 'Luca P.', remaining: 1000 as Cents }),
        ]),
        'Flat One',
      ),
    ).toBe(
      'Ciao a tutti, ecco il conguaglio 2025-26 di Flat One: costi € 1.873,00, forfait versati € 1.740,00. ' +
        'Da pagare: Marco € 58,60, Inquilino € 58,60, Luca € 10,00.',
    );
  });

  it('says data that changed without «again» twice', () => {
    const stale = 'The data have changed: open the settlement again and retry.';
    expect([TEXT.stale, TEXT.close['unknown-apartment'], TEXT.close['unknown-period']]).toEqual([
      stale,
      stale,
      stale,
    ]);
  });

  it('words an Excel written or refused', () => {
    expect(excelText({ status: 'written', path: 'A/x.xlsx' }).text).toBe(
      'Excel saved in A/x.xlsx.',
    );
    expect(excelText({ status: 'written', path: 'A/x.xlsx', unchanged: true }).text).toBe(
      'The Excel in A/x.xlsx is already up to date: there was nothing new to save.',
    );
    expect(excelText({ status: 'rejected', reason: 'replace-failed' }).text).toBe(
      'Robin could not replace the Excel: it may be open in another program. Close it and try again; the one before is already in _app/excel_versioni.',
    );
    expect(excelText({ status: 'failed', reason: 'failed' }).text).toBe(
      'The Excel could not be created. Try again.',
    );
  });

  it('words what holds a period open, one whole sentence each', () => {
    const input = {
      tenants: [],
      bills: [
        {
          id: 'b1',
          category: 'elettricita',
          supplier: 'Power One',
          amount: 6700,
          periodStart: '2026-02-01',
          periodEnd: '2026-02-28',
        },
      ],
      instalments: [
        { id: 'r2', kind: 'condominio', rateIndex: 2, dueDate: '2026-03-31' },
        { id: 't3', kind: 'tari', rateIndex: 3, dueDate: '2026-12-02' },
      ],
    } as unknown as Pick<ExcelInput, 'tenants' | 'bills' | 'instalments'>;
    const item = (itemType: 'bill' | 'instalment', itemId: string, reason: string) =>
      ({ kind: 'item', itemType, itemId, reason }) as CloseMissing;
    expect(
      closeLines(
        [
          { tenantId: 'x', month: '2026-01', kind: 'rent', amount: 45000 } as CloseMissing,
          { tenantId: 'x', month: '2026-02', kind: 'forfait', amount: 3000 } as CloseMissing,
          item('bill', 'b1', 'debit'),
          item('instalment', 'r2', 'owner-share'),
          item('instalment', 't3', 'recovery'),
          item('bill', 'gone', 'unverified'),
          item('instalment', 'gone', 'debit'),
        ],
        input,
      ).map((l) => l.text),
    ).toEqual([
      'Rent for January 2026 from Tenant without details: € 450,00 missing.',
      'Flat-rate contribution for February 2026 from Tenant without details: € 30,00 missing.',
      'Electricity bill from Power One, € 67,00, from 01/02/2026 to 28/02/2026: awaiting payment.',
      'Building fees instalment 2, due 31/03/2026: the owner’s share is larger than the instalment.',
      'TARI instalment 3, due 02/12/2026: the recovery waits for the instalment to be paid.',
      'A bill: to verify.',
      'An instalment: awaiting payment.',
    ]);
  });

  it('says a closing, with one or more rents not received and the deposit marks', () => {
    const closed = { status: 'closed', operationId: 'op', closeId: 'c' } as const;
    const rent = { tenantId: 't1', month: '2026-01', amount: 100 };
    expect(closeOutcome(closed).text).toBe('Settlement closed.');
    expect(closeOutcome({ ...closed, rentMissing: [rent] } as ClosePeriodResult).text).toBe(
      'Settlement closed. One rent not received stays in the settlement as «Rent not received».',
    );
    const tenants = [
      { id: 't1', name: 'Anna V.' },
      { id: 't2', name: 'Luca P.' },
      { id: 't3', name: 'Marco T.' },
    ];
    expect(
      closeOutcome(
        {
          ...closed,
          rentMissing: [rent, rent],
          rentExcesses: ['p'],
          depositSettled: ['t1', 't2', 't3'],
        } as ClosePeriodResult,
        { tenants, bills: [], instalments: [] } as unknown as Pick<
          ExcelInput,
          'tenants' | 'bills' | 'instalments'
        >,
      ).text,
    ).toBe(
      'Settlement closed. 2 rents not received stay in the settlement as «Rent not received». ' +
        'Some rents were overpaid: decide what to do with them in To review. ' +
        'The balances of Anna V., Luca P. and Marco T. are marked with the deposit.',
    );
    expect(
      closeOutcome({
        status: 'refused',
        reason: 'tari-december-missing',
        month: '2026-12',
      } as ClosePeriodResult),
    ).toEqual({
      ok: false,
      text: 'The settlement cannot be closed yet:',
      lines: [
        { text: 'TARI notice for December 2026: awaiting payment.', target: { page: 'scadenze' } },
      ],
    });
  });

  it('writes in English; the journal and the file names stay Italian', async () => {
    const t = await openTrialFolder();
    const io = { store: t.store, profileId: t.userId, clock: t.clock, newId: t.newId };
    const today = DEMO_TODAY as ISODate;
    const data = await loadSettlementData(t.store, { apartmentId: 'demo-1', today });
    if (data.status !== 'loaded') throw new Error(data.status);
    const query = { apartmentId: 'demo-1', periodLabel: data.view.label };
    const reopen = await reopenSettlement(io, { ...query, reason: 'x', on: today });
    expect(reopen.text).toMatch(/^The settlement is not closed|^Settlement reopened/);
    const closed = await closeSettlement(io, query);
    expect(closed.text).toMatch(
      /^Settlement closed\.|^The settlement cannot be closed yet:|^The settlement is already closed\./,
    );
    if (closed.ok) {
      expect(await markSent(io, { ...query, on: today })).toEqual({
        ok: true,
        text: 'Settlement marked as sent.',
      });
      const summaries = (await readJournal(t.store)).operations.map((o) => o.summary);
      expect(summaries.join(' ')).toMatch(/[Cc]onguaglio|periodo/);
      expect(summaries.join(' ')).not.toMatch(/[Ss]ettlement/);
    }
    const saved = await saveMessage(io, {
      apartmentId: 'demo-1',
      period: { label: data.view.label, from: data.view.from },
      today,
      text: 'Ciao',
    });
    expect(saved.text).toMatch(/^Message saved in .+\/Messaggio_conguaglio_.+\.txt\.$/);
  });
});
