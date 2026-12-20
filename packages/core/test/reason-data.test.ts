import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  ExtractionResultSchema,
  SupplierProfileSchema,
  TenancySchema,
  hashBytes,
  importBill,
  proposalFromExtraction,
  recordPath,
  registerProposal,
  registrationDecision,
  decideRegistration,
} from '../src/index';
import type { ExtractionResult, ProposalContext, SupplierProfile } from '../src/index';
import { MemoryStore } from './helpers/memory-store';

// Plan 106: every reason and every check that warns or fails says itself as data too, so the
// screens in English say it from these; the Italian sentences do not change.
// Synthetic data only (the POD is the fictitious one listed in fixtures/README.md).
const POD = 'IT001E12345678';
const PDF = new TextEncoder().encode('%PDF-1.7 bolletta sintetica');
const source = { page: 1, box: [10, 20, 110, 40], text: 'testo' };
const field = (value: unknown, confidence = 'high') => ({ value, confidence, source });

function result(overrides: Record<string, unknown> = {}): ExtractionResult {
  const { fields, ...rest } = overrides;
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash: 'a'.repeat(64),
    fileName: 'bolletta.pdf',
    pages: 2,
    pageRange: [1, 2],
    status: 'riconosciuta',
    profileId: 'prof-1',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'elettricita',
    fields: {
      supplier: field('Fornitore Luce'),
      number: field('2026/0042'),
      issueDate: field('2026-02-05'),
      dueDate: field('2026-02-25'),
      periodStart: field('2025-12-01'),
      periodEnd: field('2026-01-31'),
      amount: field(9846),
      consumption: field({ quantity: '140.0', unit: 'kWh' }),
      ...(fields as Record<string, unknown> | undefined),
    },
    parts: [],
    identifiers: [{ kind: 'pod', value: POD }],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...rest,
  });
}

const tenancy = TenancySchema.parse({
  id: 'ten-1',
  v: 1,
  rev: 1,
  apartmentId: 'apt-1',
  tenantId: 't-1',
  from: '2026-01',
  monthlyRent: 40000,
  monthlyForfait: 5000,
});
const earlier = BillSchema.parse({
  id: 'old',
  v: 1,
  rev: 1,
  apartmentId: 'apt-1',
  category: 'elettricita',
  supplier: 'Fornitore Luce',
  number: '2026/0042',
  periodStart: '2024-12-01',
  periodEnd: '2025-01-31',
  amount: 8000,
  consumption: { quantity: '100', unit: 'kWh' },
  includedInConguaglio: true,
  sharedWithTenants: true,
});
const context = (extra: Partial<ProposalContext> = {}): ProposalContext => ({
  apartment: { id: 'apt-1', knownCodes: ['ALTRO-CODICE'] },
  bills: [earlier],
  instalments: [],
  tenancies: [tenancy],
  thresholds: { consumptionAnomalyPercent: 30 },
  ...extra,
});
const ids = (prefix: string) => {
  let n = 0;
  return () => `${prefix}-${String(++n)}`;
};
const profile = (over: Partial<SupplierProfile> = {}): SupplierProfile =>
  SupplierProfileSchema.parse({
    id: 'prof-1',
    v: 1,
    rev: 1,
    supplier: 'Fornitore Luce',
    kind: 'bill',
    category: 'elettricita',
    status: 'confermato',
    autoRegister: true,
    validFrom: '2025-01-01',
    recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
    fields: {},
    identifiers: [],
    ...over,
  });

describe('the checks of a proposal as data (plan 106)', () => {
  it('a bill: each check that warns or fails has what it is about, with its values', () => {
    const proposal = proposalFromExtraction(
      result({ status: 'da-confermare', fields: { issueDate: field(null, 'missing') } }),
      context(),
      ids('b'),
    );
    const about = proposal.checks.filter((c) => c.severity !== 'ok').map((c) => c.about);
    expect(about).toEqual([
      { what: 'to-confirm' },
      { what: 'apartment-codes' },
      { what: 'duplicate-number', supplier: 'Fornitore Luce', number: '2026/0042' },
      { what: 'months-without-tenants', months: ['2025-12'] },
      {
        what: 'consumption-anomaly',
        quantity: '140.0',
        unit: 'kWh',
        percent: 30,
        before: '100',
        beforeUnit: 'kWh',
      },
      { what: 'file-name' },
    ]);
    // Never on a check that is ok; the Italian sentence stays.
    expect(proposal.checks.filter((c) => c.severity === 'ok').every((c) => !('about' in c))).toBe(
      true,
    );
    expect(proposal.checks[0]?.message).toBe(
      'Lettura da confermare: fornitore nuovo o cambiato, o campi dubbi.',
    );
  });

  it('nothing to register: missing fields, the type, the order and the reader', () => {
    const missing = proposalFromExtraction(
      result({
        category: null,
        fields: {
          supplier: field(null, 'missing'),
          periodStart: field('2026-02-01'),
          periodEnd: field('2026-01-01'),
        },
        checks: [{ code: 'items-sum', ok: false, message: 'Somma diversa.' }],
      }),
      context(),
      ids('n'),
    );
    expect(missing.checks.map((c) => c.about)).toEqual([
      { what: 'extraction', code: 'items-sum' },
      { what: 'missing-field', field: 'supplier' },
      { what: 'missing-category' },
      { what: 'period-order' },
      { what: 'apartment-codes' },
    ]);
    for (const status of ['non-riconosciuta', 'senza-testo', 'illeggibile'] as const) {
      expect(
        proposalFromExtraction(result({ status }), context(), ids('s')).checks[0]?.about,
      ).toEqual({ what: 'not-read', status });
    }
    // Forged: the schema keeps a document without kind to «non-riconosciuta».
    const kindless = { ...result(), kind: null } as unknown as ExtractionResult;
    expect(proposalFromExtraction(kindless, context(), ids('k')).checks[0]?.about).toEqual({
      what: 'unknown-kind',
    });
  });

  it('a TARI notice: the months, the supplies and the instalment', () => {
    const tari = (over: Record<string, unknown>, ctx: Partial<ProposalContext> = {}) =>
      proposalFromExtraction(
        result({
          kind: 'tari',
          documentKind: 'tari',
          category: null,
          fields: {
            supplier: field('TARI'),
            number: field(null, 'missing'),
            issueDate: field(null, 'missing'),
            dueDate: field('2026-07-16'),
            periodStart: field(null, 'missing'),
            periodEnd: field(null, 'missing'),
            amount: field(12000),
            consumption: field(null, 'missing'),
          },
          ...over,
        }),
        context({ bills: [], ...ctx }),
        ids('t'),
      ).checks.flatMap((c) => (c.about === undefined ? [] : [c.about]));
    expect(tari({})).toContainEqual({ what: 'tari-months', from: '2026-05', to: '2026-08' });
    const supply = {
      id: 'sup-1',
      label: 'Casa',
      apartments: [{ apartmentId: 'apt-1', weight: 10000 }],
    };
    expect(tari({}, { supplies: [supply] })).toContainEqual({ what: 'missing-parts' });
    const parts = (label: string, amount: number) => ({
      parts: [{ label, amount, source }],
    });
    expect(tari(parts('Altra', 100), { supplies: [supply] })).toContainEqual({
      what: 'unknown-part',
      label: 'Altra',
    });
    expect(tari(parts('Casa', 0), { supplies: [supply] })).toContainEqual({
      what: 'part-amount',
      label: 'Casa',
    });
    expect(
      tari(parts('Casa', 100), { supplies: [supply, { ...supply, id: 'sup-2' }] }),
    ).toContainEqual({ what: 'duplicate-supply', label: 'Casa' });
  });
});

describe('the reasons of a decision as data (plan 106)', () => {
  it('one detail per reason, in the same order, with the same sentence', async () => {
    const reading = result({
      status: 'da-confermare',
      profileRev: 2,
      fields: { number: field('2026/0042', 'medium'), dueDate: field(null, 'missing') },
    });
    const proposal = proposalFromExtraction(reading, context({ bills: [] }), ids('d'));
    const decision = registrationDecision({
      proposal,
      result: reading,
      profile: profile({ status: 'bozza', autoRegister: false }),
    });
    expect(decision.details.map((d) => d.message)).toEqual(decision.reasons);
    expect(decision.details.map((d) => (d.kind === 'check' ? d.check.code : d.kind))).toEqual([
      'profile',
      'profile',
      'profile',
      'reading-status',
      'field',
      'field',
      'status',
      'apartment-codes',
      'period-tenancies',
    ]);
    expect(decision.details.slice(0, 5)).toMatchObject([
      { kind: 'profile', why: 'first-bill' },
      { kind: 'profile', why: 'always-confirm' },
      { kind: 'profile', why: 'profile-changed' },
      { kind: 'reading-status', status: 'da-confermare' },
      { kind: 'field', field: 'number', state: 'doubtful' },
    ]);
    expect(decision.details[5]).toMatchObject({ field: 'dueDate', state: 'not-read' });
    // The decision without details is the one of decideRegistration.
    const plain = decideRegistration({
      proposal,
      result: reading,
      profile: profile({ status: 'bozza', autoRegister: false }),
    });
    expect({ ...decision, details: undefined }).toEqual(plain);
    const other = registrationDecision({
      proposal,
      result: { ...reading, profileId: 'altro' },
      profile: undefined,
    });
    expect(other.details[0]).toMatchObject({ kind: 'profile', why: 'no-profile' });
    expect(
      registrationDecision({
        proposal,
        result: { ...reading, profileId: 'altro' },
        profile: profile(),
      }).details[0],
    ).toMatchObject({ kind: 'profile', why: 'other-profile' });
  });

  it('nothing to register: one reason with the checks that failed; a scan', () => {
    const none = result({ status: 'senza-testo' });
    const proposal = proposalFromExtraction(none, context(), ids('x'));
    const decision = registrationDecision({ proposal, result: none, profile: profile() });
    expect(decision.details).toEqual([
      {
        kind: 'nothing',
        failed: proposal.checks.filter((c) => c.severity === 'fail'),
        message: decision.reasons[0],
      },
    ]);
    // Forged on purpose, as in confirmation.test.ts: the schema refuses it.
    const scan = { ...result(), textSource: 'ocr', ocrPages: [1] } as ExtractionResult;
    const scanned = registrationDecision({
      proposal: proposalFromExtraction(scan, context({ bills: [] }), ids('o')),
      result: scan,
      profile: profile(),
    });
    expect(scanned.details[0]).toMatchObject({ kind: 'ocr' });
  });
});

async function setup() {
  const store = new MemoryStore();
  await store.writeJsonAtomic(recordPath('apartment', 'apt-1'), {
    id: 'apt-1',
    v: 1,
    rev: 1,
    name: 'Appartamento Uno',
    locatore: 'user1',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  await store.writeJsonAtomic(recordPath('supplierProfile', 'prof-1'), profile());
  const reading = result({ fileHash: await hashBytes(PDF) });
  return { store, reading };
}
const clock = () => '2026-03-01T10:00:00.000Z';

describe('importBill and registerProposal as data (plan 106)', () => {
  it('a document waiting has its reasons as data, the codes and the hold too', async () => {
    const { store, reading } = await setup();
    const waiting = await importBill(
      store,
      { result: reading, bytes: PDF, apartmentId: 'apt-1', mode: 'auto', holdForReview: true },
      'user1',
      clock,
      ids('w'),
    );
    expect(waiting.status).toBe('da-rivedere');
    if (waiting.status !== 'da-rivedere') return;
    expect(waiting.details.map((d) => d.message)).toEqual(waiting.reasons);
    expect(waiting.details.slice(-2).map((d) => d.kind)).toEqual([
      'apartment-codes-unknown',
      'undone-registration',
    ]);
  });

  it('a rejection has its code', async () => {
    const { store, reading } = await setup();
    const manual = { bytes: PDF, apartmentId: 'apt-1', mode: 'manual' as const };
    const unknown = { ...reading, kind: null, documentKind: 'unknown', category: null };
    expect(
      await importBill(
        store,
        { ...manual, result: unknown as ExtractionResult, corrections: { supplier: 'X' } },
        'user1',
        clock,
        ids('a'),
      ),
    ).toMatchObject({ status: 'rejected', code: 'needs-kind' });
    const other = new TextEncoder().encode('altro');
    expect(
      await importBill(
        store,
        { ...manual, result: reading, bytes: other },
        'user1',
        clock,
        ids('b'),
      ),
    ).toMatchObject({ status: 'rejected', code: 'file-changed' });
    const none = { ...reading, status: 'non-riconosciuta' as const };
    expect(
      await importBill(store, { ...manual, result: none }, 'user1', clock, ids('c')),
    ).toMatchObject({ status: 'rejected', code: 'nothing' });
    const proposal = proposalFromExtraction(reading, context(), ids('p'));
    expect(
      await registerProposal(
        store,
        { proposal, result: reading, bytes: PDF, profileId: 'user1', mode: 'auto' },
        clock,
      ),
    ).toMatchObject({ status: 'rejected', code: 'not-auto' });
  });
});
