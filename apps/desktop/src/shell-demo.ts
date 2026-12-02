import './tokens.css';
import './shell.css';
import './home.css';
import './folder-status.css';
import './review.css';
import './movements.css';
import './apartments.css';
import './rent.css';
import './bills.css';
import './settlement.css';
import './tenants.css';
import { ExtractionResultSchema, rentParts } from '@bollette/core';
import type {
  Account,
  Apartment,
  Cents,
  ISODate,
  Payment,
  Statement,
  Tenancy,
  Tenant,
  YearMonth,
} from '@bollette/core';
import type { ReadOnlyReason } from '@bollette/core';
import { isTauri } from '@tauri-apps/api/core';
import { assessFolder, folderActions } from './folder-data';
import { renderFolderStatus } from './folder-status';
import type { FolderActions } from './folder-status';
import { renderApartments } from './apartments';
import type { ApartmentsView } from './apartments';
import { renderHome } from './home';
import type { HomeState } from './home';
import { loadHomeData } from './home-data';
import type { HomeData } from './home-data';
import { homeModel } from './home-model';
import { inboxMessage } from './inbox';
import type { InboxResult } from './inbox';
import { renderNotifications, undoWrote } from './notifications';
import type { PdfRenderer } from './pdf-view';
import { renderMovements } from './movements';
import type { MovementRow, MovementsIo } from './movements-data';
import { renderBills } from './bills';
import type { BillsState } from './bills';
import { loadBillsData } from './bills-data';
import { renderSettlement } from './settlement';
import type { SettlementState } from './settlement';
import {
  exportExcel,
  loadSettlementData,
  markSent,
  markSettled,
  saveMessage,
} from './settlement-data';
import type { ActionOutcome, SettlementData, SettlementIo, TenantRow } from './settlement-data';
import type { BillsData, BillsList } from './bills-data';
import { renderRent } from './rent';
import { renderTenants } from './tenants';
import type { TenantsState } from './tenants';
import { loadTenantsData } from './tenants-data';
import type { TenantLine, TenantsData } from './tenants-data';
import type { RentState } from './rent';
import { loadRentData, rentGrid } from './rent-data';
import type { RentData } from './rent-data';
import { renderReview } from './review';
import type { ReviewInput } from './review';
import type { ConfirmResult, ReviewDoc } from './review-data';
import type { RecentOperation, UndoAutomaticResult } from './notifications';
import { loadMachineSettings, tauriSettingsBackend } from './machine-settings';
import { pageTitle, parseRoute, plainHash, renderShell, routeHash } from './shell';
import { renderAppearanceCard, watchTheme } from './theme';
import { createToaster } from './toast';
import { el } from './view-util';

type Loaded = Extract<HomeData, { status: 'loaded' }>;

// Invented data, the names and the cases of the Figma screens.
const DEMO: Loaded = {
  status: 'loaded',
  apartments: [
    { id: 'demo-1', name: 'Via dei Tigli 4' },
    { id: 'demo-2', name: 'Corte degli Olmi 2' },
    { id: 'demo-3', name: 'Vicolo del Pozzo 7' },
  ],
  userName: 'Elena',
  dashboard: {
    apartments: [
      {
        apartmentId: 'demo-1',
        counts: { 'conguaglio:da-saldare': 3 },
        consumptionThresholds: true,
      },
      {
        apartmentId: 'demo-2',
        counts: { 'documento-da-rivedere': 3 },
        consumptionThresholds: true,
      },
      {
        apartmentId: 'demo-3',
        counts: { 'movimento-senza-uso': 2, 'scadenza:in-ritardo': 1 },
        consumptionThresholds: true,
      },
    ],
    settlements: [{ apartmentId: 'demo-1', periodLabel: '2025-26', closed: true, step: 'inviato' }],
  },
  facts: [
    {
      id: 'demo-1',
      locatore: 'Elena',
      posti: 5,
      tenants: 5,
      contractTypes: ['1+1', '1+1', '1+1', '1+1', '1+1'],
      periods: [
        {
          label: '2026-27',
          settlement: 'annuale',
          from: '2026-10' as YearMonth,
          to: '2027-09' as YearMonth,
        },
      ],
    },
    {
      id: 'demo-2',
      locatore: 'Elena',
      posti: 4,
      tenants: 4,
      contractTypes: ['3+2'],
      periods: [
        {
          label: '2024-29',
          settlement: 'intero-contratto',
          from: '2024-04' as YearMonth,
          to: '2029-03' as YearMonth,
        },
      ],
    },
    {
      id: 'demo-3',
      locatore: 'Paolo',
      posti: 4,
      tenants: 4,
      contractTypes: ['1+1', '1+1', '1+1', '1+1'],
      periods: [
        {
          label: '2026-27',
          settlement: 'annuale',
          from: '2026-10' as YearMonth,
          to: '2027-09' as YearMonth,
        },
      ],
    },
  ],
};

// Invented tenants of screen 09 (the same for every apartment in the browser): Anna leaves at the
// end of December and Chiara takes her place.
function demoTenants(periodLabel?: string): TenantsData {
  const c = (n: number) => n as Cents;
  const open = periodLabel !== '2025-26';
  const line = (
    tenantId: string,
    name: string,
    room: string,
    from: string,
    rent: number,
    on: string,
    more: Partial<TenantLine> = {},
  ): TenantLine => ({
    tenantId,
    name,
    room,
    situation: 'normale',
    stay: { from: from as YearMonth, to: '2027-09' as YearMonth },
    rent: c(rent),
    forfait: c(3000),
    deposit: { state: 'versata', amount: c(50000), on: on as ISODate },
    notes: 0,
    ...more,
  });
  return {
    status: 'loaded',
    periods: [
      { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
      { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
    ] as TenantsData extends { periods: infer P } ? P : never,
    view: {
      label: open ? '2026-27' : '2025-26',
      from: (open ? '2026-10' : '2025-10') as YearMonth,
      to: (open ? '2027-09' : '2026-09') as YearMonth,
      rows: [
        line('t1', 'Marco T.', 'camera 1', '2025-10', 45000, '2025-09-22'),
        line('t2', 'Sofia B.', 'camera 2', '2025-10', 45000, '2025-09-20', { notes: 1 }),
        line('t3', 'Luca P.', 'camera 3', '2025-12', 43000, '2025-11-25', {
          situation: 'cessionario',
          notes: 2,
        }),
        // Who left camera 3 to Luca: «Uscito», the deposit given back (2025-26 only).
        ...(open
          ? []
          : [
              line('t7', 'Paolo R.', 'camera 3', '2025-10', 43000, '2025-09-15', {
                situation: 'uscito',
                stay: { from: '2025-10' as YearMonth, to: '2025-11' as YearMonth },
                deposit: { state: 'restituita', amount: c(50000) },
              }),
            ]),
        line('t4', 'Anna V.', 'camera 4', '2025-10', 45000, '2025-09-21', {
          stay: { from: '2025-10' as YearMonth, to: '2026-12' as YearMonth },
          notes: 3,
          ...(open
            ? { situation: 'uscita', deposit: { state: 'da-restituire', amount: c(50000) } }
            : {}),
        }),
        ...(open
          ? [
              line('t6', 'Chiara M.', 'camera 4', '2027-01', 45000, '2026-12-20', {
                situation: 'cessionario',
                stay: { from: '2027-01' as YearMonth, to: '2027-09' as YearMonth },
                deposit: { state: 'mancante', amount: c(50000) },
              }),
            ]
          : []),
        line('t5', 'Irene C.', 'camera 5', '2025-10', 47000, '2025-09-18'),
      ],
      handovers: open
        ? [
            {
              out: 'Anna V.',
              lastDay: '2026-12-31' as ISODate,
              in: 'Chiara M.',
              month: '2027-01' as YearMonth,
            },
          ]
        : [],
    },
  };
}

// Invented rents of screen 06 (the same for every apartment in the browser): November in course,
// October covered by a statement.
function demoRent(apartmentId: string): RentData {
  const record = { v: 1 as const, rev: 1 };
  const people = ['Giulia R.', 'Tommaso F.', 'Chiara L.', 'Davide M.'];
  const tenants = people.map((who, i) => ({ ...record, id: `t${String(i)}`, name: who }) as Tenant);
  const tenancies = people.map(
    (_, i) =>
      ({
        ...record,
        id: `n${String(i)}`,
        apartmentId,
        tenantId: `t${String(i)}`,
        room: `camera ${String(i + 1)}`,
        from: '2026-10',
        monthlyRent: i === 0 ? 40000 : 37000,
        monthlyForfait: 8000,
        expectedDeposit: 50000,
      }) as Tenancy,
  );
  const payment = (
    id: string,
    tenantId: string,
    amount: number,
    forMonth: string,
    kind = 'canone',
  ) =>
    ({
      ...record,
      id,
      apartmentId,
      tenantId,
      date: `${forMonth}-03`,
      amount,
      confirmed: true,
      kind,
      forMonth,
      source: 'csv',
    }) as Payment;
  const payments = [
    payment('p0', 't0', 48000, '2026-10'),
    ...[1, 2, 3].flatMap((i) => [
      payment(`p${String(i)}a`, `t${String(i)}`, 45000, '2026-10'),
      payment(`p${String(i)}b`, `t${String(i)}`, 45000, '2026-11'),
    ]),
    ...[0, 1, 2, 3].map((i) =>
      payment(`c${String(i)}`, `t${String(i)}`, 50000, '2026-10', 'caparra'),
    ),
  ];
  const grid = rentGrid({
    apartment: {
      ...record,
      id: apartmentId,
      annualitaStart: { month: 10, day: 1 },
    } as Apartment,
    today: '2026-11-24' as ISODate,
    tenants,
    tenancies,
    payments,
    accounts: [{ ...record, id: 'acc', apartmentId } as Account],
    statements: [
      { ...record, id: 's', accountId: 'acc', from: '2026-10-01', to: '2026-11-20' } as Statement,
    ],
  });
  return { status: 'loaded', grid };
}

// Invented settlement of screen 08 (the same for every apartment in the browser, but its name): a period
// closed and sent, two tenants still to settle, one to be given back with the deposit.
function demoSettlement(apartmentId: string, periodLabel?: string): SettlementData {
  const c = (n: number) => n as Cents;
  const open = periodLabel === '2026-27';
  const row = (
    tenantId: string,
    name: string,
    months: number,
    costs: number,
    forfait: number,
    paid: number | undefined,
    state: TenantRow['state'],
  ): TenantRow => ({
    tenantId,
    name,
    months,
    costs: c(costs),
    forfait: c(forfait),
    due: c(costs - forfait),
    ...(paid === undefined ? {} : { paid: c(paid) }),
    remaining: c(costs - forfait - (paid ?? 0)),
    state,
    ...(open || state === 'saldato' || state === 'deposit'
      ? {}
      : { settle: { main: c(costs - forfait), supplementary: c(0) } }),
  });
  const rows = [
    row('t1', 'Marco T.', 12, 41860, 36000, undefined, 'da-pagare'),
    row('t2', 'Sofia B.', 12, 40215, 36000, 2000, 'parziale'),
    row('t3', 'Luca P.', 10, 30000, 30000, undefined, 'saldato'),
    row('t4', 'Anna V.', 12, 30540, 36000, undefined, open ? 'da-restituire' : 'deposit'),
    row('t5', 'Irene C.', 12, 44685, 36000, 8685, 'saldato'),
  ];
  return {
    status: 'loaded',
    apartmentName: DEMO.apartments.find((a) => a.id === apartmentId)?.name ?? '',
    periods: [
      { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
      { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
    ] as SettlementData extends { periods: infer P } ? P : never,
    view: {
      label: open ? '2026-27' : '2025-26',
      from: (open ? '2026-10' : '2025-10') as YearMonth,
      to: (open ? '2027-09' : '2026-09') as YearMonth,
      step: open
        ? { state: 'provisional' }
        : { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 2 },
      costs: c(187300),
      forfait: c(174000),
      difference: c(13300),
      items: 31,
      pending: open ? 3 : 0,
      unassigned: c(0),
      toReceive: { amount: c(8075), names: ['Marco T.', 'Sofia B.'] },
      toReturn: { amount: c(5460), names: ['Anna V.'], deposit: open ? [] : ['Anna V.'] },
      rows,
      categories: [
        { category: 'elettricita', amount: c(61240), count: 6 },
        { category: 'gas', amount: c(49820), count: 6 },
        { category: 'acqua', amount: c(21460), count: 4 },
        { category: 'internet', amount: c(33480), count: 12 },
        { category: 'tari', amount: c(21300), count: 3 },
      ],
    },
  };
}

// Invented bills of screen 07 (the same for every apartment in the browser).
function demoBills(): BillsData {
  const row = (r: Partial<BillsList['rows'][number]> & Pick<BillsList['rows'][number], 'id'>) =>
    ({
      itemType: 'bill',
      category: 'elettricita',
      from: '2026-10',
      to: '2026-10',
      amount: 0,
      debitDates: [],
      state: 'paid',
      ...r,
    }) as BillsList['rows'][number];
  const rows = [
    row({
      id: '1',
      category: 'internet',
      supplier: 'Rete Fibra Uno',
      number: 'RF-11-2611',
      from: '2026-11' as YearMonth,
      to: '2026-11' as YearMonth,
      amount: 2790 as Cents,
      dueDate: '2026-12-12' as ISODate,
      state: 'waiting',
    }),
    row({
      id: '2',
      supplier: 'Elettra Energia',
      number: '2026/97120',
      to: '2026-11' as YearMonth,
      amount: 14280 as Cents,
      dueDate: '2026-12-10' as ISODate,
      state: 'waiting',
    }),
    row({
      id: '3',
      itemType: 'instalment',
      category: 'tari',
      instalment: { index: 3, count: 3, esercizio: '2026' },
      from: '2026-09' as YearMonth,
      to: '2026-12' as YearMonth,
      amount: 10104 as Cents,
      debitDates: ['2026-11-16' as ISODate],
    }),
    row({
      id: '4',
      category: 'gas',
      supplier: 'Gasnova',
      number: '2026-10-4471',
      amount: 3840 as Cents,
      debitDates: ['2026-11-18' as ISODate],
    }),
    row({
      id: '5',
      category: 'internet',
      supplier: 'Rete Fibra Uno',
      number: 'RF-10-2611',
      amount: 2790 as Cents,
      debited: 2990 as Cents,
      debitDates: ['2026-11-12' as ISODate],
      state: 'different',
    }),
    row({
      id: '6',
      supplier: 'Elettra Energia',
      number: '2026/88120',
      from: '2026-09' as YearMonth,
      amount: 6678 as Cents,
      debitDates: ['2026-10-28' as ISODate],
    }),
    row({
      id: '7',
      itemType: 'instalment',
      category: 'condominio',
      instalment: { index: 1, count: 3, esercizio: '2026-27' },
      to: '2027-01' as YearMonth,
      amount: 36200 as Cents,
      debitDates: ['2026-10-10' as ISODate],
    }),
  ];
  const sum = (pick: (r: BillsList['rows'][number]) => boolean) => {
    const chosen = rows.filter(pick);
    return { amount: chosen.reduce((t, r) => t + r.amount, 0) as Cents, count: chosen.length };
  };
  return {
    status: 'loaded',
    list: {
      label: '2026-27',
      from: '2026-10' as YearMonth,
      to: '2027-09' as YearMonth,
      rows,
      total: sum(() => true),
      counted: sum((r) => r.state === 'paid' || r.state === 'different'),
      waiting: sum((r) => r.state === 'waiting'),
    },
  };
}

// Invented reasons for the banners of screen 21, with `?stati` in the address (development only).
const DEMO_REASONS: ReadOnlyReason[] = [
  { code: 'newer-data', paths: ['_app/dati/bill/b1.json'] },
  { code: 'conflict-copies', paths: ['_app/dati/bill/b1 (copia in conflitto).json'] },
  { code: 'forked', paths: ['_app/dati/contract/c1.json'] },
  { code: 'diverged', paths: ['_app/dati/bill/b2.json'] },
];

// One invented document to review, the case of the Figma screen 03 (development only).
const at = (page: number) => ({
  page,
  box: [60, 300, 160, 316] as [number, number, number, number],
  text: '',
});
const DEMO_REVIEW: ReviewDoc[] = [
  {
    pendingId: 'doc-demo',
    apartmentId: 'demo-2',
    apartmentName: 'Corte degli Olmi 2',
    path: 'Corte_degli_Olmi_2/Da_smistare/2026-11-23_Gas_Gasnova_2026-10.pdf',
    fileName: '2026-11-23_Gas_Gasnova_2026-10.pdf',
    bytes: new Uint8Array(),
    reading: ExtractionResultSchema.parse({
      v: 1,
      engineVersion: 'demo',
      fileHash: '0'.repeat(64),
      fileName: '2026-11-23_Gas_Gasnova_2026-10.pdf',
      pages: 2,
      pageRange: [1, 2],
      status: 'da-confermare',
      profileId: 'demo',
      profileRev: 1,
      kind: 'bill',
      documentKind: 'bill',
      category: 'gas',
      fields: {
        supplier: { value: 'Gasnova', confidence: 'high', source: at(1) },
        dueDate: { value: null, confidence: 'missing', source: at(1) },
        number: { value: null, confidence: 'missing', source: null },
        periodStart: { value: '2026-10-01', confidence: 'high', source: at(1) },
        periodEnd: { value: '2026-10-31', confidence: 'high', source: at(1) },
        amount: { value: 4620, confidence: 'high', source: at(1) },
      },
      parts: [],
      identifiers: [],
      checks: [],
      warnings: [],
      textSource: 'pdf',
      ocrPages: [],
    }),
    reasons: ['La scadenza non si legge con sicurezza.'],
    checks: [],
  },
];

// Two invented movements, the cases of the Figma screen 04 (development only).
function demoMovements(): Parameters<typeof renderMovements>[1] {
  const rows: MovementRow[] = [
    {
      transactionId: 'tx-demo-1',
      apartmentId: 'demo-3',
      apartmentName: 'Vicolo del Pozzo 7',
      date: '2026-11-05' as MovementRow['date'],
      amount: 96000 as MovementRow['amount'],
      description: 'Bonifico «affitto camera 1»',
      counterparty: 'M. Rossi',
      proposal: {
        kind: 'income',
        id: 'p-demo',
        reason: 'new-payer',
        tenants: [{ id: 't-demo', name: 'Giulia R.' }],
        newPayer: true,
      },
    },
    {
      transactionId: 'tx-demo-2',
      apartmentId: 'demo-1',
      apartmentName: 'Via dei Tigli 4',
      date: '2026-11-12' as MovementRow['date'],
      amount: -2990 as MovementRow['amount'],
      description: 'Addebito diretto Rete Fibra Uno',
      proposal: {
        kind: 'match',
        itemType: 'bill',
        itemId: 'b-demo',
        reason: 'amount-differs',
        what: 'Bolletta Rete Fibra Uno · ottobre 2026',
        expected: 2790 as MovementRow['amount'],
      },
    },
  ];
  const months = ['2026-10', '2026-11', '2026-12', '2027-01'].map((month, i) => ({
    month: month as YearMonth,
    due: 48000 as MovementRow['amount'],
    paid: (i === 0 ? 48000 : 0) as MovementRow['amount'],
  }));
  return {
    rows,
    monthsFor: () =>
      Promise.resolve({
        months,
        proposed: [months[1]?.month, months[2]?.month].filter(
          (x): x is YearMonth => x !== undefined,
        ),
      }),
    partsOf: (all, chosen, amount) => rentParts(all, chosen, amount),
    onConfirmMonths: () => Promise.resolve({ status: 'refused', reason: 'inconsistent-store' }),
    onConfirmBill: () => Promise.resolve({ status: 'refused', reason: 'inconsistent-store' }),
    onExclude: (ids) => Promise.resolve([...ids]),
    toast: () => undefined,
    onDone: () => undefined,
  };
}

/** Today and the hour on the clock of this computer. */
function now(): { today: string; hour: number } {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return {
    today: `${String(d.getFullYear())}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    hour: d.getHours(),
  };
}

/**
 * The frame and the Home for development builds only (R410). Inside the app, with a folder
 * already chosen at the first start, the data are the ones of that folder; anywhere else
 * (the browser, no folder yet) they are invented. The theme is the real one.
 */
export async function showShellDemo(): Promise<void> {
  const settings = await loadMachineSettings(tauriSettingsBackend);
  const theme = watchTheme(
    document.documentElement,
    window.matchMedia('(prefers-color-scheme: dark)'),
  );
  theme.set(settings.theme ?? 'light');

  const { folder, userId } = settings;
  let reasons: ReadOnlyReason[] = [];
  let assessFailed = false;
  const toastHost = el('div');
  const toast = createToaster(toastHost);
  // Assesses the folder and the data again, then redraws (after a repair or a choice).
  const recheck = (): void => load(true);
  let source = (): Promise<HomeData> => Promise.resolve(DEMO);
  let assess = (): Promise<ReadOnlyReason[]> =>
    Promise.resolve(location.search.includes('stati') ? DEMO_REASONS : []);
  let actions: FolderActions = {
    recheck,
    raise: () => Promise.resolve(),
    repair: () => Promise.resolve('repaired'),
    canKeep: true,
    versions: () =>
      Promise.resolve([
        {
          opId: 'a',
          who: 'Elena',
          at: '2026-11-23T17:02:00Z',
          summary: 'Canone di Tommaso F.: € 450,00 al mese.',
        },
        {
          opId: 'b',
          who: 'Paolo',
          at: '2026-11-23T17:05:00Z',
          summary: 'Canone di Tommaso F.: € 460,00 al mese.',
        },
      ]),
    keep: () => Promise.resolve(),
  };
  let scan = (): Promise<InboxResult | undefined> => Promise.resolve(undefined);
  let operations = (): Promise<RecentOperation[]> =>
    Promise.resolve([
      {
        id: 'demo-op',
        at: '2026-11-30T08:00:00Z',
        who: 'Elena',
        summary: 'Registrata bolletta Elettra Energia 2026-10-01–2026-10-31',
        automatic: true,
        undoable: true,
      },
    ]);
  let undo: (id: string) => Promise<UndoAutomaticResult> = () => Promise.resolve('refused');
  // «Da rivedere · Documenti»: invented in the browser (no PDF), the folder inside the app.
  let reviewDocs = (): Promise<ReviewDoc[]> => Promise.resolve(DEMO_REVIEW);
  let confirm: ReviewInput['onConfirm'] = () =>
    Promise.resolve<ConfirmResult>({ status: 'refused' });
  let dismiss: ReviewInput['onDismiss'] = () => Promise.resolve(false);
  // «Da rivedere · Movimenti» and the automatic reconciliation (inside the app with a user).
  let movementsIo: MovementsIo | undefined;
  // «Affitti e pagamenti» (06): invented in the browser, the folder inside the app.
  let rent = (apartmentId: string): Promise<RentData> => Promise.resolve(demoRent(apartmentId));
  // «Bollette» (07): invented in the browser, the folder inside the app.
  let bills: (apartmentId: string, periodLabel: string) => Promise<BillsData> = () =>
    Promise.resolve(demoBills());
  // «Conguaglio» (08): invented in the browser, the folder inside the app.
  let settlement = (apartmentId: string, periodLabel?: string): Promise<SettlementData> =>
    Promise.resolve(demoSettlement(apartmentId, periodLabel));
  let settlementIo: SettlementIo | undefined;
  // «Inquilini» (09): invented in the browser, the folder inside the app.
  let tenants = (_apartmentId: string, periodLabel?: string): Promise<TenantsData> =>
    Promise.resolve(demoTenants(periodLabel));
  let reconcile = (): Promise<{ text?: string; refused: boolean }> =>
    Promise.resolve({ refused: false });
  let pdf: PdfRenderer = {
    render: (container) => {
      container.textContent = "L'anteprima si vede nell'app.";
      return Promise.resolve({ pages: 1 });
    },
  };
  if (isTauri() && folder !== undefined) {
    const { TauriStore, tauriFsBackend } = await import('./tauri-store');
    const store = new TauriStore(folder, tauriFsBackend);
    const clock = (): string => new Date().toISOString();
    const newId = (): string => crypto.randomUUID();
    const notes = await import('./notifications');
    operations = () => notes.recentOperations(store);
    if (userId !== undefined) {
      const who = { profileId: userId, clock, newId };
      undo = (id) => notes.undoAutomatic(store, id, who);
      const [{ readInbox }, { readBillPdf }] = await Promise.all([
        import('./inbox'),
        import('./pdf-reader-tauri'),
      ]);
      // When Robin opens (choice of user1): read the new PDFs of every Da_smistare.
      scan = () => readInbox({ store, readPdf: (input) => readBillPdf(input), ...who });
      const review = await import('./review-data');
      const io = {
        store,
        readPdf: (input: Parameters<typeof readBillPdf>[0]) => readBillPdf(input),
        ...who,
      };
      reviewDocs = () => review.loadReviewDocs(io);
      confirm = (doc: ReviewDoc, choice: Parameters<typeof review.confirmDoc>[2]) =>
        review.confirmDoc(io, doc, choice);
      dismiss = (doc: ReviewDoc) => review.dismissDoc(io, doc);
      pdf = (await import('./pdf-view')).pdfJsRenderer;
      movementsIo = { store, ...who };
      settlementIo = { store, ...who };
      const movementsData = await import('./movements-data');
      // When Robin opens (choice of user1): what the core recognises alone is written and said.
      reconcile = async () => {
        if (movementsIo === undefined) return { refused: false };
        const report = await movementsData.autoReconcile(movementsIo);
        if (report !== 'refused' && report.matched + report.paid + report.other > 0) load();
        const text = movementsData.reconcileMessage(report);
        return { ...(text === undefined ? {} : { text }), refused: report === 'refused' };
      };
    }
    rent = (apartmentId) => loadRentData(store, { apartmentId, today: now().today });
    bills = (apartmentId, periodLabel) => loadBillsData(store, { apartmentId, periodLabel });
    settlement = (apartmentId, periodLabel) =>
      loadSettlementData(store, {
        apartmentId,
        today: now().today as ISODate,
        ...(periodLabel === undefined ? {} : { periodLabel }),
      });
    tenants = (apartmentId, periodLabel) =>
      loadTenantsData(store, {
        apartmentId,
        today: now().today as ISODate,
        ...(periodLabel === undefined ? {} : { periodLabel }),
      });
    source = () =>
      loadHomeData(store, { today: now().today, ...(userId === undefined ? {} : { userId }) });
    assess = () => assessFolder(store);
    actions = folderActions(store, {
      ...(userId === undefined ? {} : { userId }),
      clock: () => new Date().toISOString(),
      newId: () => crypto.randomUUID(),
      recheck,
    });
  }

  const root = el('div');
  document.body.replaceChildren(root, toastHost);
  let data: Loaded | undefined;
  let home: HomeState = { kind: 'loading' };
  // «Card | Tabella» of «Appartamenti»: kept while Robin is open, over every redraw.
  let apartmentsView: ApartmentsView = 'card';

  // Where the keyboard continues after a redraw: nowhere (first draw), the new content (change
  // of page), or the selector that caused it (the old one is gone with the frame).
  let focus: 'none' | 'main' | 'selector' = 'none';
  const draw = (): HTMLElement => {
    const route = parseRoute(location.hash);
    // A link that names a settlement period opens that one, once: then the choice made in the tab
    // stays (R428). An address that is not known shows the Home: it says so.
    if (route.page === 'appartamento' && route.period !== undefined) {
      settlementPeriod.set(route.apartmentId, route.period);
    }
    // Only the addresses of the frame: `#primo-avvio` and the like are of the development page.
    const address = plainHash(route);
    if (location.hash.startsWith('#/') && location.hash !== address) {
      history.replaceState(null, '', address);
    }
    const { outlet, main } = renderShell(root, {
      route,
      apartments: data?.apartments ?? [],
      ...(home.kind === 'ready' ? { reviewCount: home.model.reviewCount } : {}),
      ...(data?.userName === undefined ? {} : { userName: data.userName }),
      onApartment: (id) => {
        const target = routeHash(
          id === null
            ? { page: 'appartamenti' }
            : { page: 'appartamento', apartmentId: id, tab: 'affitti' },
        );
        if (location.hash === target) return;
        focus = 'selector';
        location.hash = target;
      },
    });
    const status = el('div');
    main.prepend(status);
    renderFolderStatus(status, { reasons, assessFailed, actions, toast });
    if (route.page === 'notifiche') {
      showNotifications(outlet);
    } else if (route.page === 'da-rivedere') {
      showReview(outlet);
    } else if (route.page === 'movimenti') {
      showMovements(outlet);
    } else if (route.page === 'home') {
      renderHome(outlet, {
        ...now(),
        ...(data?.userName === undefined ? {} : { userName: data.userName }),
        state: home,
      });
    } else if (route.page === 'appartamenti') {
      renderApartments(outlet, {
        state: home,
        facts: data?.facts ?? [],
        view: apartmentsView,
        onView: (view) => {
          apartmentsView = view;
        },
      });
    } else if (route.page === 'appartamento' && route.tab === 'affitti') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showRent(outlet, known);
      // Before the first data: their loading or their error, not an empty tab.
      else if (data === undefined) {
        renderRent(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'bollette') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showBills(outlet, known.id);
      else if (data === undefined) {
        renderBills(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'conguaglio') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showSettlement(outlet, known.id);
      else if (data === undefined) {
        renderSettlement(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'inquilini') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showTenants(outlet, known.id);
      else if (data === undefined) {
        renderTenants(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page !== 'appartamento') {
      outlet.append(el('h1', '', pageTitle(route.page)));
      if (route.page !== 'impostazioni') {
        outlet.append(el('p', 'muted', 'Questa pagina non è ancora pronta.'));
      }
    } else if (data?.apartments.some((a) => a.id === route.apartmentId) === true) {
      // The tabs still to come say so, as the pages of the side bar do.
      outlet.append(el('p', 'muted', 'Questa scheda non è ancora pronta.'));
    }
    if (route.page === 'impostazioni') {
      const card = el('section');
      renderAppearanceCard(card, { settings: tauriSettingsBackend, theme });
      outlet.append(card);
      // «Aggiorna» of the banners leads here: the updates panel, inside the app only.
      if (isTauri()) {
        const updates = el('section', 'card updates');
        outlet.append(updates);
        void Promise.all([import('./updates'), import('./updates-tauri')]).then(([u, t]) =>
          u.renderUpdatesPanel(updates, {
            settings: tauriSettingsBackend,
            updater: t.tauriUpdateBackend,
            checkAtStart: false,
          }),
        );
      }
    }
    if (focus === 'selector') root.querySelector<HTMLElement>('.topbar select')?.focus();
    // Without scrolling: the browser would line `main` up under the sticky top bar.
    else if (focus === 'main') main.focus({ preventScroll: true });
    focus = 'main';
    return main;
  };

  // The two tabs of «Da rivedere» (Figma 03, 04), with the counts of the dashboard.
  const reviewTabs = (current: 'documenti' | 'movimenti'): HTMLElement => {
    const nav = el('nav', 'tabs');
    nav.setAttribute('aria-label', 'Da rivedere');
    for (const [id, label, hash] of [
      ['documenti', 'Documenti', '#/da-rivedere'],
      ['movimenti', 'Movimenti', '#/movimenti'],
    ] as const) {
      const a = el('a', '', label);
      a.href = hash;
      if (id === current) a.setAttribute('aria-current', 'page');
      nav.append(a);
    }
    return nav;
  };

  // «Affitti e pagamenti»: read again each time the tab is shown; only the latest reading draws.
  let rentTurn = 0;
  const showRent = (outlet: HTMLElement, apartment: { id: string; name: string }): void => {
    const mine = (rentTurn += 1);
    const draw = (state: RentState): void => {
      if (mine === rentTurn && outlet.isConnected) renderRent(outlet, state);
    };
    renderRent(outlet, { kind: 'loading' });
    const retry = (): void => showRent(outlet, apartment);
    rent(apartment.id).then(
      (result) =>
        draw(
          result.status === 'loaded'
            ? { kind: 'ready', grid: result.grid }
            : result.status === 'missing'
              ? { kind: 'missing' }
              : { kind: 'error', reason: result.status, onRetry: retry },
        ),
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Bollette»: the settlement period in course of the dashboard (R316), read each time.
  let billsTurn = 0;
  const showBills = (outlet: HTMLElement, apartmentId: string): void => {
    const mine = (billsTurn += 1);
    const draw = (state: BillsState): void => {
      if (mine === billsTurn && outlet.isConnected) renderBills(outlet, state);
    };
    const period = data?.facts.find((f) => f.id === apartmentId)?.periods[0];
    if (period === undefined) {
      draw({ kind: 'no-period' });
      return;
    }
    renderBills(outlet, { kind: 'loading' });
    const retry = (): void => showBills(outlet, apartmentId);
    bills(apartmentId, period.label).then(
      (result) =>
        draw(
          result.status === 'loaded'
            ? { kind: 'ready', list: result.list, annual: period.settlement === 'annuale' }
            : result.status === 'missing' ||
                result.status === 'no-period' ||
                result.status === 'not-computable'
              ? { kind: result.status }
              : { kind: 'error', reason: result.status, onRetry: retry },
        ),
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Conguaglio»: the period chosen for each apartment while Robin is open (choice 1 of R428
  // otherwise), read each time.
  const settlementPeriod = new Map<string, string>();
  let settlementTurn = 0;
  const showSettlement = (outlet: HTMLElement, apartmentId: string, focusPeriod = false): void => {
    const mine = (settlementTurn += 1);
    const draw = (state: SettlementState): void => {
      if (mine === settlementTurn && outlet.isConnected) renderSettlement(outlet, state);
    };
    renderSettlement(outlet, { kind: 'loading' });
    const retry = (): void => showSettlement(outlet, apartmentId);
    const today = now().today as ISODate;
    settlement(apartmentId, settlementPeriod.get(apartmentId)).then(
      (result) => {
        if (result.status === 'period-refused') {
          draw({
            kind: 'period-refused',
            reason: result.reason,
            label: result.label,
            periods: result.periods,
            focusPeriod,
            onPeriod: (label) => {
              settlementPeriod.set(apartmentId, label);
              showSettlement(outlet, apartmentId, true);
            },
          });
          return;
        }
        if (result.status !== 'loaded') {
          draw(
            result.status === 'missing' ||
              result.status === 'no-period' ||
              result.status === 'not-computable'
              ? { kind: result.status }
              : { kind: 'error', reason: result.status, onRetry: retry },
          );
          return;
        }
        // The period stays while Robin is open, also when chosen by Robin (choice 1).
        settlementPeriod.set(apartmentId, result.view.label);
        const io = settlementIo;
        const q = { apartmentId, periodLabel: result.view.label };
        const billsPeriod = data?.facts.find((f) => f.id === apartmentId)?.periods[0]?.label;
        // In the browser nothing is written: the actions say so.
        const none = (): Promise<ActionOutcome> =>
          Promise.resolve({
            ok: false,
            text: "Nella versione di sviluppo non si salva: prova nell'app.",
          });
        draw({
          kind: 'ready',
          view: result.view,
          periods: result.periods,
          apartmentId,
          apartmentName: result.apartmentName,
          today,
          focusPeriod,
          // «Bollette» shows the period in course only: the links go there when it is this one.
          ...(billsPeriod === undefined ? {} : { billsPeriod }),
          actions: {
            period: (label) => {
              settlementPeriod.set(apartmentId, label);
              showSettlement(outlet, apartmentId, true);
            },
            exportExcel: io === undefined ? none : () => exportExcel(io, { ...q, today }),
            markSent: io === undefined ? none : () => markSent(io, { ...q, on: today }),
            markSettled: io === undefined ? none : (row, on) => markSettled(io, { ...q, row, on }),
            copy: (text) =>
              navigator.clipboard.writeText(text).then(
                (): ActionOutcome => ({ ok: true, text: 'Testo copiato.' }),
                (): ActionOutcome => ({
                  ok: false,
                  text: 'Non è stato possibile copiare il testo.',
                }),
              ),
            saveMessage:
              io === undefined
                ? none
                : (text) =>
                    saveMessage(io, {
                      apartmentName: result.apartmentName,
                      periodLabel: q.periodLabel,
                      today,
                      text,
                    }),
            toast,
            reload: () => load(),
          },
        });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Inquilini»: the period chosen stays while Robin is open.
  const tenantsPeriod = new Map<string, string>();
  let tenantsTurn = 0;
  const showTenants = (outlet: HTMLElement, apartmentId: string, focusPeriod = false): void => {
    const mine = (tenantsTurn += 1);
    const draw = (state: TenantsState): void => {
      if (mine === tenantsTurn && outlet.isConnected) renderTenants(outlet, state);
    };
    renderTenants(outlet, { kind: 'loading' });
    const retry = (): void => showTenants(outlet, apartmentId);
    tenants(apartmentId, tenantsPeriod.get(apartmentId)).then(
      (result) => {
        if (result.status !== 'loaded') {
          draw(
            result.status === 'missing' || result.status === 'no-period'
              ? { kind: result.status }
              : { kind: 'error', reason: result.status, onRetry: retry },
          );
          return;
        }
        tenantsPeriod.set(apartmentId, result.view.label);
        draw({
          kind: 'ready',
          view: result.view,
          periods: result.periods,
          focusPeriod,
          onPeriod: (label) => {
            tenantsPeriod.set(apartmentId, label);
            showTenants(outlet, apartmentId, true);
          },
        });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Da rivedere · Movimenti»: read again each time the page is shown.
  let movementsTurn = 0;
  // After a confirmation the page is drawn again: the keyboard goes back to its title.
  let movementsFocus = false;
  const showMovements = (outlet: HTMLElement): void => {
    const mine = (movementsTurn += 1);
    const content = el('div', 'page');
    const heading = el('h1', '', 'Da rivedere');
    heading.tabIndex = -1;
    // The same head as «Documenti»: the tabs do not jump from one to the other.
    const head = el('header', 'page-head');
    const text = el('div', 'page-head-text');
    text.append(
      heading,
      el(
        'p',
        'muted',
        'I movimenti che aspettano la tua conferma: finché non li confermi, non entrano nei dati.',
      ),
    );
    head.append(text);
    outlet.replaceChildren(head, reviewTabs('movimenti'), content);
    content.append(el('p', 'muted', 'Carico i movimenti…'));
    const io = movementsIo;
    if (io === undefined) {
      // The answers of the page are said in the browser too, as inside the app.
      renderMovements(content, { ...demoMovements(), toast, onDone: () => load() });
      return;
    }
    void import('./movements-data').then(async (m) => {
      const rows = await m.loadMovements(io).catch((): 'failed' => 'failed');
      if (mine !== movementsTurn || !content.isConnected) return;
      // Only the last drawing of a reload takes the focus (as `afterAction`).
      if (movementsFocus && !loading) {
        movementsFocus = false;
        heading.focus();
      }
      if (rows === 'refused' || rows === 'failed') {
        content.replaceChildren(
          el(
            'p',
            'banner-error',
            rows === 'refused'
              ? 'I movimenti si rivedono quando la cartella è a posto: guarda il suo stato.'
              : 'Non è stato possibile leggere i movimenti.',
          ),
        );
        return;
      }
      const core = await import('@bollette/core');
      renderMovements(content, {
        rows,
        monthsFor: (row, tenantId) => m.monthsFor(io, row, tenantId),
        partsOf: (months, chosen, amount) => core.rentParts(months, chosen, amount),
        onConfirmMonths: (row, choice) => m.confirmMonths(io, row, choice),
        onConfirmBill: (row) => m.confirmBill(io, row),
        onExclude: (ids, reason) => m.excludeAll(io, ids, reason),
        toast,
        onDone: () => {
          movementsFocus = true;
          load();
        },
      });
    });
  };

  // «Da rivedere»: the documents are read again each time the page is shown.
  let reviewIndex = 0;
  // A new list after an action of the person: the keyboard goes to the document shown.
  let afterAction = false;
  // Only the latest reading of the documents draws, and only it may drop `afterAction`.
  let reviewTurn = 0;
  const showReview = (outlet: HTMLElement): void => {
    const mine = (reviewTurn += 1);
    outlet.replaceChildren(el('h1', '', 'Da rivedere'), el('p', 'muted', 'Carico i documenti…'));
    reviewDocs().then(
      (docs) => {
        // A newer reading is on its way, or the person left the page meanwhile.
        if (mine !== reviewTurn) return;
        if (parseRoute(location.hash).page !== 'da-rivedere' || !outlet.isConnected) return;
        const draw = (index: number, focusOnDraw = true): void => {
          reviewIndex = index;
          renderReview(outlet, {
            docs,
            index,
            focusOnDraw,
            apartments: data?.apartments ?? [],
            pdf,
            onShow: (index) => draw(index),
            onConfirm: confirm,
            onDismiss: dismiss,
            toast,
            onDone: () => {
              // The data again (counter, Home), and with them this page: its drawings move the
              // keyboard to the document shown until the data have arrived.
              afterAction = true;
              load();
            },
          });
          // The tabs under the heading of the page (Figma 03).
          outlet.querySelector('.page-head')?.after(reviewTabs('documenti'));
        };
        draw(Math.min(reviewIndex, Math.max(docs.length - 1, 0)), afterAction);
        if (!loading) afterAction = false;
      },
      () => {
        // A newer reading is on its way: it draws, not this one.
        if (mine !== reviewTurn) return;
        if (!loading) afterAction = false;
        outlet.replaceChildren(
          el('h1', '', 'Da rivedere'),
          el('p', 'banner-error', 'Non è stato possibile leggere i documenti da rivedere.'),
        );
      },
    );
  };

  // «Notifiche»: the journal, read each time the page is shown; the updates inside the app only.
  const showNotifications = (outlet: HTMLElement): void => {
    outlet.replaceChildren(el('h1', '', 'Notifiche'), el('p', 'muted', 'Carico il registro…'));
    const updates = isTauri() ? el('div', 'updates') : undefined;
    if (updates !== undefined) {
      void Promise.all([import('./updates'), import('./updates-tauri')]).then(([u, t]) =>
        u.renderUpdatesPanel(updates, {
          settings: tauriSettingsBackend,
          updater: t.tauriUpdateBackend,
          checkAtStart: false,
        }),
      );
    }
    const show = (): void => {
      operations().then(
        (list) =>
          renderNotifications(outlet, {
            operations: list,
            onUndo: (id) =>
              undo(id).then((result) => {
                if (undoWrote(result)) load();
                return result;
              }),
            toast,
            ...(updates === undefined ? {} : { updates }),
          }),
        () => {
          outlet.replaceChildren(
            el('h1', '', 'Notifiche'),
            el('p', 'banner-error', 'Non è stato possibile leggere il registro delle modifiche.'),
          );
        },
      );
    };
    show();
  };

  // A redraw replaces the whole frame. The keyboard stays where it was when that was a link of
  // the side bar or the selector; from anything else inside the frame (a button that is gone, the
  // skip button) it continues from the content. `toContent` forces that: WebKit does not focus a
  // button on a click, so after «Riprova» the focus may still be on the body.
  const redraw = (toContent = false): void => {
    const active = document.activeElement;
    const href = active?.closest('.sidebar') ? active.getAttribute('href') : null;
    const same = active?.closest('.topbar select')
      ? '.topbar select'
      : href === null
        ? undefined
        : `.sidebar a[href="${CSS.escape(href)}"]`;
    const inside = active !== null && root.contains(active);
    // A change of apartment still waiting for its `hashchange` keeps its turn.
    const pending = focus;
    focus = 'none';
    const main = draw();
    if (pending === 'selector') focus = pending;
    if (inside || toContent) {
      const back = same === undefined ? null : root.querySelector<HTMLElement>(same);
      // `main` without scrolling (it would go under the top bar); a side bar link into view.
      if (back !== null) back.focus();
      else main.focus({ preventScroll: true });
    }
  };
  let loads = 0;
  // True while the data are being read again: the drawings of «Da rivedere» in between keep
  // the intent of the last action (see `afterAction`).
  let loading = false;
  const load = (retry = false): void => {
    const turn = (loads += 1);
    const failed = (reason: Extract<HomeState, { kind: 'error' }>['reason']): void => {
      home = { kind: 'error', reason, onRetry: () => load(true) };
    };
    home = { kind: 'loading' };
    try {
      redraw(retry);
    } catch (error) {
      // A drawing that throws stops this load: no flag of an older load is left up.
      loading = false;
      throw error;
    }
    loading = true;
    // Whatever the folder threw counts as unreachable; no detail is shown or logged, it may hold
    // paths.
    // A folder that cannot be assessed gets a banner that says so; the Home says what it read.
    void Promise.all([
      source().catch((): HomeData => ({ status: 'unreachable' })),
      assess().then(
        (found): ReadOnlyReason[] | undefined => found,
        () => undefined,
      ),
    ]).then(([result, found]) => {
      if (turn !== loads) return; // a newer load is on its way
      loading = false;
      reasons = found ?? [];
      assessFailed = found === undefined;
      try {
        if (result.status === 'loaded') {
          home = { kind: 'ready', model: homeModel(result) };
          data = result;
        } else failed(result.status);
        redraw();
      } catch {
        // A mistake of the app: said as such, never as a problem of the folder. If even the
        // error screen cannot be drawn there is nothing left to show.
        failed('failed');
        try {
          redraw();
        } catch {
          // Nothing to add.
        }
      }
    });
  };
  window.addEventListener('hashchange', () => {
    // Another page: the next opening of «Da rivedere» is a first opening.
    afterAction = false;
    movementsFocus = false;
    void draw();
  });
  load();
  // The PDFs of Da_smistare are read once, after the first drawing; then the data again; then
  // the automatic reconciliation (after the bills, so their debits can be matched).
  // One message for both, so a toast does not cover the other.
  let scanned: string | undefined;
  // A folder that stops the reading often stops the reconciliation too: its refusal said once.
  let blocked = false;
  scan()
    .then(
      (result) => {
        if (result === undefined) return;
        scanned = inboxMessage(result);
        blocked = result.status === 'refused';
        const n = result.registered.length;
        if (n > 0 || result.waiting > 0 || result.status === 'refused') load();
      },
      () => {
        // A mistake of the app, not of the folder (no detail: it may hold paths).
        scanned = 'Qualcosa non ha funzionato nella lettura delle cartelle Da_smistare.';
      },
    )
    .then(() =>
      reconcile().catch(() => ({
        // A mistake of the app is always said, even with the folder blocked.
        text: 'Qualcosa non ha funzionato nella riconciliazione automatica.',
        refused: false,
      })),
    )
    .then((reconciled) => {
      // What Robin wrote alone is always said (R422).
      const message = [scanned, blocked && reconciled.refused ? undefined : reconciled.text]
        .filter((m) => m !== undefined)
        .join(' ');
      if (message !== '') toast(message);
    })
    .catch(() => {
      // Nothing to add: each step says its own mistake.
    });
}
