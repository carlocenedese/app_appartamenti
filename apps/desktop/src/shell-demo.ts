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
import './tenant.css';
import './payables.css';
import './balances.css';
import './taxes.css';
import './search.css';
import './settings.css';
import './guide.css';
// «Robin è pronto» (01d) after the steps of «Inizia da zero» is drawn from here.
import './first-run.css';
import { liveUsers, rentParts, setupCounts } from '@bollette/core';
import type { Cents, ExtractionResult } from '@bollette/core';
import type { ISODate, ModuleKind, Store, TransferPurpose, YearMonth } from '@bollette/core';
import type { ReadOnlyReason } from '@bollette/core';
import { isTauri } from '@tauri-apps/api/core';
import { skeleton } from './skeleton';
import { assessFolder, folderActions } from './folder-data';
import { renderFolderStatus } from './folder-status';
import type { FolderActions } from './folder-status';
import type { TauriStore as TauriStoreType } from './tauri-store';
import { renderApartments } from './apartments';
import { makeAvatarOf } from './avatar';
import { removeAvatarLook, saveAvatarLook } from './avatar-data';
import type { ApartmentsView } from './apartments';
import { renderCondo } from './condo';
import type { CondoState } from './condo';
import {
  addCondoDocument,
  addCondoRate,
  loadCondoPage,
  removeAdministrator,
  removeSupplier,
  saveAdministrator,
  saveSupplier,
  setAutoRegister,
} from './condo-data';
import type { CondoData } from './condo-data';
import { renderExcel } from './excel';
import type { ExcelState } from './excel';
import { loadExcelPage, writeExcel } from './excel-data';
import type { ExcelData } from './excel-data';
import { renderModules } from './modules';
import type { ModulesState } from './modules';
import { createModule, loadModulesPage, moduleNeeds, moduleTemplates } from './modules-data';
import type { ModulesData } from './modules-data';
import { loadHistory, renderHistory } from './history';
import type { HistoryState } from './history';
import { failure, renderHome } from './home';
import { changeLanguage, language, searchWithLanguage } from './i18n';
import type { Language } from './i18n';
import type { HomeState } from './home';
import { loadHomeData } from './home-data';
import type { HomeData } from './home-data';
import { homeModel } from './home-model';
import { inboxLeft, inboxMessage, inboxWarnings } from './inbox';
import { TEXT as REVIEW } from './review.text';
import type { InboxInput, InboxResult, Seen, Warning } from './inbox';
import {
  NO_FILTER,
  OPERATIONS_STEP,
  passes,
  renderNotifications,
  undoText,
  undoWrote,
} from './notifications';
import { renderGuide } from './guide';
import { guidePages } from './guide-data';
import type { PdfRenderer } from './pdf-view';
import { excludedCard, renderMovements } from './movements';
import type { MovementRow, MovementsIo } from './movements-data';
import {
  DEMO_APARTMENTS,
  DEMO_MOVEMENT_ROWS,
  DEMO_OPERATION,
  DEMO_REGISTRATION,
  DEMO_REVIEW,
  DEMO_TENANT_FOLDER,
  DEMO_TODAY,
  DEMO_USER_NAME,
  DEMO_VERSIONS,
  demoBalances,
  demoBills,
  demoCondo,
  demoExcel,
  demoModules,
  demoPeriods,
  demoRent,
  demoSettlement,
  demoSettings,
  demoTaxes,
  demoOwner,
  demoPayables,
  demoTenant,
  demoTenants,
} from './demo-data';
import { renderBills } from './bills';
import { billsAdd, pickAndLink } from './bill-add';
import { addBill, linkPdf, markBillPaid } from './bill-add-data';
import { inboxToOpen } from './bills-folder-data';
import type { BillsState } from './bills';
import { loadBillsData, loadChosenBills, outOfPeriods } from './bills-data';
import { renderSettlement } from './settlement';
import type { SettlementState } from './settlement';
import {
  loadSettlementData,
  markSent,
  closeSettlement,
  reopenSettlement,
  markSettled,
  saveMessage,
} from './settlement-data';
import type { ActionOutcome, SettlementData, SettlementIo } from './settlement-data';
import type { StatementFile } from './statement-import-data';
import type { BillsData } from './bills-data';
import { renderBalances } from './balances';
import type { BalancesState } from './balances';
import { loadBalances, recordRepayment } from './balances-data';
import type { BalancesData } from './balances-data';
import { renderPayables } from './payables';
import type { PayablesState, PayablesView } from './payables';
import {
  addPayable,
  editPayable,
  loadPayables,
  markPayablePaid,
  assignF24,
  repeatPayableItem,
  previewImuYear,
  saveImuYear,
  setPayableAmount,
} from './payables-data';
import type { PayablesData } from './payables-data';
import { renderTaxes } from './taxes';
import type { TaxesState } from './taxes';
import {
  assignTaxParts,
  exportTaxes,
  loadTaxes,
  previewReassign,
  reassignF24Debit,
  taxActions,
} from './taxes-data';
import type { TaxesData } from './taxes-data';
import { correctRent, detachRent, loadPayments, registerPayment } from './payment-data';
import type { PaymentsInput } from './payment-panel';
import { renderRent } from './rent';
import { registrationLines, saveRegistration } from './registration-data';
import { addRegistration, renderTenants } from './tenants';
import type { TenantsState } from './tenants';
import { loadTenantsData } from './tenants-data';
import { renderTenant } from './tenant';
import type { FileFixActions, TenantState } from './tenant';
import { tauriFileTextBackend } from './file-text-tauri';
import {
  addContract,
  addTenant,
  contractNewCheck,
  addTenantCheck,
  createApartment,
  editChoices,
  newApartmentChoices,
  apartmentEditActions,
  saveTenantEdit,
  tenantEditCheck,
  tenantEditChoices,
} from './apartment-new-data';
import {
  apartmentEditPanel,
  contractNewPanel,
  tenantAddPanel,
  tenantEditPanel,
} from './apartment-new';
import {
  depositStatement,
  keepDepositOn,
  loadTakeover,
  registerTakeover,
  takeoverCheck,
} from './takeover-data';
import { loadTenantPage } from './tenant-data';
import { ensureNewFolders, ensureTenantFolder, markSigned, stayFolder } from './tenant-folder-data';
import {
  dismissFile,
  lookAtFolder,
  readSuggestions,
  renameFile,
  fileReadable,
} from './folder-files-data';
import type { FormLine } from './folder-files-data';
import type { FileTextBackend } from './file-text-tauri';
import { readOnce } from './read-cache';
import type { TenantPageData } from './tenant-data';
import type { TenantsData } from './tenants-data';
import type { RentState } from './rent';
import { loadRentData } from './rent-data';
import type { RentData } from './rent-data';
import {
  movementsHead,
  renderReview,
  reviewTabs as reviewTabsOf,
  setTabCount,
  setRescanBusy,
  setRescanEmpty,
  warningStrip,
} from './review';
import type { ReviewInput } from './review';
import type { ConfirmResult, ReviewDoc, ReviewIo } from './review-data';
import type {
  LogFilter,
  NotificationsInput,
  RecentOperation,
  UndoAutomaticResult,
} from './notifications';
import {
  loadMachineSettings,
  sameFolder,
  tauriSettingsBackend,
  updateMachineSettings,
} from './machine-settings';
import type { MachineSettings } from './machine-settings';
import {
  checkGroupFolder,
  forgetGroup,
  groupAt,
  groupLabel,
  refusalText,
  relocateGroup,
  reloadWindow,
  switchGroup,
} from './group-folders';
import {
  isSidebarKey,
  onMac,
  pageTitle,
  parseRoute,
  selectorTarget,
  plainHash,
  renderShell,
  routeHash,
} from './shell';
import type { SidebarControl } from './shell';
import { readyData, renderReady } from './ready';
import { settleStep, setupStrip } from './setup-steps';
import type { SetupFacts, SetupStep, SetupView } from './setup-steps';
import { goToFound, openSearch } from './search';
import type { FiledDocument, Opener } from './open-file';
import { fileEntries, movementEntries, recordEntries, searchIndex } from './search-data';
import type { SearchEntry, SearchIndex } from './search-data';
import { removeItem } from './removals-data';
import { renderSettings } from './settings';
import type { ExtraCard, GroupActions, GroupRow, SettingsState } from './settings';
import { loadSettingsPage, saveImuTolerance, saveRate, saveThresholds } from './settings-data';
import type { SettingsData } from './settings-data';
import { renderAppearanceCard, setTextSize, watchTheme } from './theme';
import { TEXT } from './shell-demo.text';
import { createToaster } from './toast';
import type { Toast } from './toast';
import { button, el, readOnlyText } from './view-util';
import { TEXT as HOME } from './home.text';

type Loaded = Extract<HomeData, { status: 'loaded' }>;

// Invented data, the names and the cases of the Figma screens.
const DEMO: Loaded = {
  status: 'loaded',
  apartments: DEMO_APARTMENTS,
  userName: DEMO_USER_NAME,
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
      locatore: demoOwner('demo-1'),
      posti: 5,
      tenants: 5,
      contractTypes: ['1+1', '1+1', '1+1', '1+1', '1+1'],
      periods: demoPeriods('demo-1').slice(-1),
    },
    {
      id: 'demo-2',
      locatore: demoOwner('demo-2'),
      posti: 4,
      tenants: 4,
      contractTypes: ['3+2'],
      periods: demoPeriods('demo-2').slice(-1),
    },
    {
      id: 'demo-3',
      locatore: demoOwner('demo-3'),
      posti: 4,
      tenants: 4,
      contractTypes: ['1+1', '1+1', '1+1', '1+1'],
      periods: demoPeriods('demo-3').slice(-1),
    },
  ],
  // #35: the cash balance of each invented apartment (one negative, one at zero).
  cash: { 'demo-1': 138000 as Cents, 'demo-2': -6300 as Cents, 'demo-3': 0 as Cents },
  // As the Home of the group: the counts of «Affitti» of the demo apartments, summed (R518).
  rents: DEMO_APARTMENTS.reduce(
    (sum, { id }) => {
      const rent = demoRent(id);
      return rent.status === 'loaded'
        ? { n: sum.n + rent.grid.regular.n, of: sum.of + rent.grid.regular.of }
        : sum;
    },
    { n: 0, of: 0 },
  ),
};

// In the browser nothing is written: what an action says, and the banner over every page.
/** The card of a folder with fixed data: invented forms and one file to put in order, nothing is saved. */
function demoFolder(
  toast: (text: string) => void,
): NonNullable<Extract<TenantState, { kind: 'ready' }>['folder']> {
  const none = (): Promise<{ ok: false; text: string }> =>
    Promise.resolve({ ok: false, text: DEV_ONLY });
  const forms: FormLine[] = [
    {
      kind: 'conferma-cauzione',
      file: DEMO_TENANT_FOLDER.form,
      on: '2026-11-03' as ISODate,
      needsSignature: true,
    },
  ];
  return {
    path: DEMO_TENANT_FOLDER.path,
    forms,
    make: none,
    prepare: () => undefined,
    toast,
    reload: () => undefined,
    markSigned: none,
    files: {
      names: [DEMO_TENANT_FOLDER.scan],
      suggest: () =>
        Promise.resolve({
          readable: true,
          suggestions: DEMO_TENANT_FOLDER.suggestions,
        }),
      rename: none,
      dismiss: none,
    },
  };
}

const DEV_ONLY = TEXT.devOnly;
const NOT_SAVED = TEXT.notSaved;

// Excel and saved messages would land in memory, where nobody can open them (plan 45).
const NO_FILES = TEXT.noFiles;

// Invented reasons for the banners of screen 21, with `?stati` in the address (development only).
const DEMO_REASONS: ReadOnlyReason[] = [
  { code: 'newer-data', paths: ['_app/dati/bill/b1.json'] },
  { code: 'conflict-copies', paths: ['_app/dati/bill/b1 (copia in conflitto).json'] },
  { code: 'forked', paths: ['_app/dati/contract/c1.json'] },
  { code: 'diverged', paths: ['_app/dati/bill/b2.json'] },
];

// Four invented movements: the cases of the Figma screen 04, a transfer between two accounts
// (plan 47) and an outgoing to classify (plan 48). Development only.
function demoMovements(): Parameters<typeof renderMovements>[1] {
  const rows = DEMO_MOVEMENT_ROWS;
  const months = ['2026-10', '2026-11', '2026-12', '2027-01'].map((month, i) => ({
    month: month as YearMonth,
    due: 43000 as MovementRow['amount'],
    paid: (i === 0 ? 43000 : 0) as MovementRow['amount'],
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
    onRejectBill: (row) =>
      Promise.resolve({
        ok: true,
        text: TEXT.notProposed(row.proposal.kind === 'match' ? row.proposal.what : undefined),
      }),
    onConfirmTransfer: () => Promise.resolve({ status: 'refused', reason: 'inconsistent-store' }),
    onConfirmExpense: () => Promise.resolve({ status: 'refused', reason: 'inconsistent-store' }),
    onConfirmTenant: () => Promise.resolve({ status: 'refused', reason: 'inconsistent-store' }),
    onExclude: (ids) => Promise.resolve([...ids]),
    toast: () => undefined,
    onDone: () => undefined,
  };
}

/**
 * Today and the hour on the clock of this computer; without a folder on disk, the day of the
 * invented data (fixed or of the trial folder), so that reads and writes share one clock.
 */
function clockOf(onDisk: boolean): { today: string; hour: number } {
  const d = new Date();
  if (!onDisk) return { today: DEMO_TODAY, hour: d.getHours() };
  const two = (n: number): string => String(n).padStart(2, '0');
  return {
    today: `${String(d.getFullYear())}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    hour: d.getHours(),
  };
}

/**
 * The updates panel inside the app, in `box` (Impostazioni, 01d; not in Cronologia since 16 Dec
 * 2026). It shows the answer of the check at start, so an offer is there to install (R524), and
 * asks again after a failed check.
 */
function updatesPanel<T extends HTMLElement>(box: T): T {
  void Promise.all([import('./updates'), import('./updates-tauri')]).then(([u, t]) =>
    u.renderUpdatesPanel(box, {
      settings: tauriSettingsBackend,
      updater: t.tauriUpdateBackend,
      checkAtStart: true,
    }),
  );
  return box;
}

/** What a reading of Da_smistare found: how many documents are new, then its own message. */
export function scanSaid(result: InboxResult): string {
  const found = result.registered.length + result.waiting;
  // A reading that stopped does not know whether something is new: it says only that.
  const count = result.status === 'refused' && found === 0 ? '' : TEXT.newDocuments(found);
  return [count, inboxMessage(result) ?? ''].join(' ').trim();
}

/**
 * The frame and the Home. Inside the app, with a folder already chosen at the first start, the
 * data are the ones of that folder. Anywhere else (the browser, no folder yet) they are invented,
 * in development builds only (`dev`, plan 97): fixed views, or with `?prova` in the address a
 * folder in memory that the same code reads and writes (plan 45). The theme is the real one.
 */
export async function showShellDemo(
  dev: boolean,
  ready?: { store: TauriStoreType; folder: string; userId: string },
): Promise<void> {
  // The folder and the user the first start has just checked: the settings file may read empty
  // now (written in place by another save), and the frame would stay blank (final review M5).
  const settings = {
    ...(await loadMachineSettings(tauriSettingsBackend)),
    ...(ready === undefined ? {} : { folder: ready.folder, userId: ready.userId }),
  };
  const { folder } = settings;
  const onDisk = isTauri() && folder !== undefined;
  // Every default below is invented, and some stay without a user: never drawn outside
  // development builds (the first start comes here only with a folder and its user).
  if (!dev && (!onDisk || settings.userId === undefined)) return;
  const theme = watchTheme(
    document.documentElement,
    window.matchMedia('(prefers-color-scheme: dark)'),
  );
  theme.set(settings.theme ?? 'light');
  setTextSize(document.documentElement, settings.textSize ?? 'normal');
  // The size of the side bar, kept for this computer (R478); outside the app it lasts the visit.
  let sidebar = settings.sidebar ?? 'full';
  // One save of this computer's settings after the other (side bar, steps of «Inizia da zero»),
  // so a quick second click is not lost under the first.
  let machineSaved = Promise.resolve();

  const now = (): { today: string; hour: number } => clockOf(onDisk);
  const query = new URLSearchParams(location.search);
  // `?prova&passo=2` (development only): the steps of «Inizia da zero» from that step, on an
  // empty folder in memory, as a new group is (plan 97 Task 4).
  const tryStep = ([2, 3, 4, 5] as const).find((n) => query.get('passo') === String(n));
  // The «cartella di prova»: invented records in a folder in memory, real reads and writes.
  const trial =
    // `import.meta.env.DEV` too, so a release build leaves the trial folder out (final review M9).
    import.meta.env.DEV && dev && !onDisk && query.has('prova')
      ? await (await import('./trial-folder')).openTrialFolder(tryStep !== undefined)
      : undefined;
  const userId = trial?.userId ?? settings.userId;
  // The step of «Inizia da zero» (R527): on a folder only, never on the fixed data.
  let setupStep = trial === undefined ? (onDisk ? settings.setupStep : undefined) : tryStep;
  // The folder the steps count on.
  let setupStore: Store | undefined;
  let reasons: ReadOnlyReason[] = [];
  let assessFailed = false;
  const toastHost = el('div');
  // «Lucia sta lavorando» (on a folder with a user), kept over every redraw.
  const presence = el('p', 'presence');
  presence.setAttribute('role', 'status');
  presence.hidden = true;
  // A newer Robin found by the check at start: said until Robin closes.
  let updateVersion: string | undefined;
  const showToast = createToaster(toastHost);
  // R518 (answer 26): the message of an operation just made offers «Annulla» for it, with the
  // undo of Cronologia (`undoToast`); only with a folder and a user, where Cronologia can undo.
  let undoInToast: Toast | undefined;
  const toast: Toast = (text, ids) => {
    if (undoInToast === undefined) showToast(text);
    else undoInToast(text, ids);
    // Every write of the frame says its outcome here: the steps of «Inizia da zero» are checked
    // again, whatever page wrote (R527, review round 1, I2: «Aggiungi bolletta» reloads its tab only).
    readSetup(loads);
  };
  // Choice 3 (R603): the warnings of the readings, imports and confirmations, in a strip at the
  // top of «Da rivedere» until it is closed. For the session only: nothing on disk.
  let warnings: string[] = [];
  // R610: what stays in Da_smistare, from the latest reading: each one replaces the one before.
  let leftInInbox: Warning[] = [];
  const warningsShown = (): HTMLElement[] =>
    warnings.length + leftInInbox.length === 0
      ? []
      : [
          warningStrip([...warnings, ...leftInInbox], () => {
            warnings = [];
            leftInInbox = [];
            document.querySelector('.review-strip')?.remove();
            const heading = document.querySelector<HTMLElement>('main h1');
            heading?.setAttribute('tabindex', '-1');
            heading?.focus();
          }),
        ];
  // New warnings join those not closed yet; the strip on screen follows at once. Returns the
  // words that point to it, for the message: the only spoken and the only seen from another page
  // (round 1, I1); '' when nothing was to say. `left` (`inboxLeft`): only from a whole reading;
  // `saidBefore`: all of it was said by the last one, so it has no pointer of its own (R610).
  const warn = (lines: readonly string[], left?: Warning[], saidBefore = false): string => {
    if (lines.length === 0 && (left ?? []).length + leftInInbox.length === 0) return '';
    leftInInbox = left ?? leftInInbox;
    warnings = [...warnings, ...lines.filter((line) => !warnings.includes(line))];
    const head = document.querySelector('.review-head');
    if (head !== null) {
      document.querySelector('.review-strip')?.remove();
      head.after(...warningsShown());
    }
    if (lines.length === 0 && ((left ?? []).length === 0 || saidBefore)) return '';
    return REVIEW.warningsPointer(warnings.length + leftInInbox.length);
  };
  // Assesses the folder and the data again, then redraws (after a repair or a choice).
  const recheck = (): void => load(true);
  // `read`: one store read once for the whole load (read-cache.ts), inside the app.
  let source: (read?: Store) => Promise<HomeData> = () => Promise.resolve(DEMO);
  let assess: (read?: Store) => Promise<ReadOnlyReason[]> = () =>
    Promise.resolve(dev && location.search.includes('stati') ? DEMO_REASONS : []);
  let actions: FolderActions = {
    recheck,
    raise: () => Promise.resolve(),
    repair: () => Promise.resolve('repaired'),
    canKeep: true,
    versions: () => Promise.resolve(DEMO_VERSIONS),
    keep: () => Promise.resolve(),
  };
  let scan = (): Promise<InboxResult | undefined> => Promise.resolve(undefined);
  // One at a time: the readings of Da_smistare, the copies of an import (review M1) and the undos
  // (R610: a reading that had read the records before an undo would trash the PDF it brings back).
  let scanning: Promise<unknown> = Promise.resolve();
  const alone = <T>(run: () => Promise<T>): Promise<T> => {
    const mine = scanning.then(() => run());
    scanning = mine.catch(() => undefined);
    return mine;
  };
  // A reading waits for a confirmation under way. Not the other way: the reading of scans takes
  // minutes, and it never touches a document that waited when it started.
  const beforeReading = <T>(run: Promise<T>): Promise<T> => {
    scanning = Promise.allSettled([scanning, run]);
    return run;
  };
  // VISUAL-12: an undo brought a PDF back to Da_smistare. It is read when «Da rivedere» is next
  // opened, as its button would; never after the undo itself, or the next undo would wait behind
  // the reading of the PDFs (R621 e).
  let inboxStale = false;
  // That reading failed: tried again at the next page. Never by this page drawn again, which a
  // reading that stops asks for itself: it would read without end.
  let inboxRetry = false;
  // R583: whether every Da_smistare is empty, by the names alone; a folder only.
  let inboxEmpty: (() => Promise<boolean>) | undefined;
  // R583: the readings of Da_smistare under way (start, import, «Controlla Da_smistare»): the
  // button of «Da rivedere» is busy while there is one.
  let readsUnderWay = 0;
  const reading = <T>(run: Promise<T>): Promise<T> => {
    readsUnderWay += 1;
    setRescanBusy(document, true);
    const end = (): void => {
      readsUnderWay -= 1;
      if (readsUnderWay === 0) setRescanBusy(document, false);
    };
    void run.then(end, end);
    return run;
  };
  let operations: (limit: number, filter: LogFilter) => Promise<RecentOperation[]> = (
    _limit,
    filter,
  ) => Promise.resolve([DEMO_OPERATION].filter((o) => passes(filter, o)));
  // The people of the group, for the filter of Cronologia (R560): a folder only.
  let people = (): Promise<{ id: string; name: string }[]> => Promise.resolve([]);
  // What an undo of the chosen rows of Cronologia would run into (R560): a folder only.
  let checkSelection: NotificationsInput['onCheck'];
  let undo: (id: string) => Promise<UndoAutomaticResult> = () => Promise.resolve('refused');
  // «Cambia lo scopo» of a confirmed transfer (R-G9): a folder and a profile only.
  let purpose: NotificationsInput['onPurpose'];
  // «Da rivedere · Documenti»: invented in the browser (no PDF), the folder inside the app.
  // `onlyRead`: only the readings, in the background at start (R533).
  let reviewDocs: (onlyRead?: boolean) => Promise<ReviewDoc[]> = () => Promise.resolve(DEMO_REVIEW);
  let confirm: ReviewInput['onConfirm'] = () =>
    Promise.resolve<ConfirmResult>({ status: 'rejected', reason: DEV_ONLY });
  let dismiss: ReviewInput['onDismiss'] = () => Promise.resolve(false);
  // R568: only with a folder (the demo marks no document `trusted`).
  let registerTrusted: ReviewInput['onRegisterTrusted'];
  // «Da rivedere · Movimenti» and the automatic reconciliation (inside the app with a user).
  let movementsIo: MovementsIo | undefined;
  // «Importa estratto conto» (plan 71): inside the app only, where the dialog and Python are.
  let statementIo: SettlementIo | undefined;
  let opener: Opener | undefined;
  // «Affitti e pagamenti» (06): invented in the browser, the folder inside the app.
  // The fixed data have one lease year: the one chosen is not read.
  let rent: (apartmentId: string, label?: string) => Promise<RentData> = (apartmentId) =>
    Promise.resolve(demoRent(apartmentId));
  // «Bollette» (07): invented in the browser, the folder inside the app.
  let bills: (apartmentId: string, periodLabel: string) => Promise<BillsData> = (apartmentId) =>
    Promise.resolve(demoBills(apartmentId));
  // «Conguaglio» (08): invented in the browser, the folder inside the app.
  let settlement: (
    apartmentId: string,
    periodLabel?: string,
    read?: Store,
  ) => Promise<SettlementData> = (apartmentId, periodLabel) =>
    Promise.resolve(demoSettlement(apartmentId, periodLabel));
  let settlementIo: SettlementIo | undefined;
  // «Inquilini» (09): invented in the browser, the folder inside the app.
  let tenants = (apartmentId: string, periodLabel?: string): Promise<TenantsData> =>
    Promise.resolve(demoTenants(apartmentId, periodLabel));
  // «Scheda inquilino» (10): invented in the browser, the folder inside the app.
  let tenantOf: (apartmentId: string, tenantId: string, read?: Store) => Promise<TenantPageData> = (
    apartmentId,
    tenantId,
  ) => Promise.resolve(demoTenant(apartmentId, tenantId));
  // «Condominio» (11): invented in the browser, the folder inside the app.
  let condo: (apartmentId: string, esercizio?: string) => Promise<CondoData> = (apartmentId) =>
    Promise.resolve(demoCondo(apartmentId));
  // «Excel» (13): invented in the browser, the folder inside the app.
  let excel = (apartmentId: string, periodLabel?: string): Promise<ExcelData> =>
    Promise.resolve(demoExcel(apartmentId, periodLabel));
  // «Moduli» (plan 61): invented in the browser, the folder inside the app.
  let modules: (apartmentId: string) => Promise<ModulesData> = (apartmentId) =>
    Promise.resolve(demoModules(apartmentId));
  // «Scadenze e pagamenti» (15): invented in the browser, the folder inside the app.
  let payables = (): Promise<PayablesData> => Promise.resolve(demoPayables());
  // «Saldo tra conti» (16): invented in the browser, the folder inside the app.
  let balances = (): Promise<BalancesData> => Promise.resolve(demoBalances());
  // «Tasse e stime» (17): invented in the browser, the folder inside the app.
  let taxes = (year?: string): Promise<TaxesData> => Promise.resolve(demoTaxes(year));
  // «Impostazioni» (18): invented in the browser, the folder inside the app.
  let settingsPage = (): Promise<SettingsData> => Promise.resolve(demoSettings());
  // The tenants and the bills of «Cerca»: only from a folder.
  let records: (() => Promise<SearchEntry[]>) | undefined;
  // The movements and the files of «Cerca» (plan 85): only from a folder.
  let movementsFound: (() => Promise<SearchEntry[]>) | undefined;
  let filesFound: (() => Promise<SearchEntry[]>) | undefined;
  let filesRead: Promise<SearchEntry[]> | undefined;
  let reconcile = (): Promise<{ text?: string; refused: boolean }> =>
    Promise.resolve({ refused: false });
  let pdf: PdfRenderer = {
    render: (container) => {
      container.textContent = TEXT.previewInApp;
      return Promise.resolve({ pages: 1 });
    },
  };
  if (onDisk || trial !== undefined) {
    const { TauriStore, tauriFsBackend } = await import('./tauri-store');
    // The folder the first start has just opened and checked, when it comes from there.
    const store = trial?.store ?? ready?.store ?? new TauriStore(folder as string, tauriFsBackend);
    setupStore = store;
    // In the trial folder one clock: the day of the invented data, also for what is written.
    const clock = trial?.clock ?? ((): string => new Date().toISOString());
    const newId = trial?.newId ?? ((): string => crypto.randomUUID());
    // No invented document to review on a folder, even without a user.
    reviewDocs = () => Promise.resolve([]);
    if (trial === undefined && userId !== undefined) {
      // «Who else is using Robin», as at the first start: every minute, until the window goes.
      const { everyInterval, presenceText, startPresence } = await import('./first-run');
      const stop = startPresence({
        store,
        userId,
        clock,
        schedule: everyInterval,
        // The notice of the first start (R84), over every page.
        onOthers: (others) => {
          void (others.length === 0 ? Promise.resolve([]) : liveUsers(store))
            .then((users) => {
              presence.textContent = presenceText(
                others,
                new Map(users.map((u) => [u.id, u.name])),
              );
              presence.hidden = presence.textContent === '';
            })
            .catch(() => undefined);
        },
      });
      window.addEventListener('pagehide', stop, { once: true });
    }
    const notes = await import('./notifications');
    operations = (limit, filter) => notes.recentOperations(store, limit, filter);
    people = () => liveUsers(store).then((users) => users.map(({ id, name }) => ({ id, name })));
    // Each check reads the folder once: the journal is read by every operation it looks at.
    checkSelection = (ids) => notes.selectionConflicts(readOnce(store), ids);
    if (userId !== undefined) {
      const who = { profileId: userId, clock, newId };
      undo = (id) => {
        // It may wait minutes for a reading of scans: said, or the button seems broken.
        if (readsUnderWay > 0) showToast(TEXT.undoWaits);
        return alone(() => notes.undoAutomatic(store, id, who)).then((result) => {
          if (result === 'undone') inboxStale = true;
          return result;
        });
      };
      // Newest first, as Cronologia asks; it stops at the first refusal and says it.
      undoInToast = notes.undoToast({
        show: showToast,
        store,
        undo,
        reload: () => load(),
        // The button goes away with the message: the focus to the heading of the page.
        focus: () => {
          const heading = document.querySelector<HTMLElement>('main h1');
          heading?.setAttribute('tabindex', '-1');
          (heading ?? document.querySelector<HTMLElement>('main'))?.focus();
        },
      });
      purpose = (id, to) => notes.changeTransferPurpose(store, id, to, who);
      const { inboxIsEmpty, readInbox } = await import('./inbox');
      const review = await import('./review-data');
      // The Python reader inside the app; in the trial folder, what it would read.
      const readPdf: ReviewIo['readPdf'] =
        trial?.readPdf ?? (await import('./pdf-reader-tauri')).readBillPdf;
      // R533: a reading is kept for the session (a scan read by OCR takes seconds).
      const readings = new Map<string, Promise<ExtractionResult>>();
      // R610: kept on this computer only, or in memory for the trial folder.
      let trialSeen: Seen = {};
      const seen: InboxInput['seen'] =
        trial !== undefined
          ? {
              load: () => Promise.resolve(trialSeen),
              save: (next) => {
                trialSeen = next;
                return Promise.resolve();
              },
            }
          : {
              load: async () => (await loadMachineSettings(tauriSettingsBackend)).leftovers ?? {},
              save: (leftovers) =>
                (machineSaved = machineSaved
                  .then(() => updateMachineSettings(tauriSettingsBackend, { leftovers }))
                  // Not saved: nothing was seen, so nothing goes to the trash next time.
                  .catch(() => undefined)),
            };
      // When Robin opens (choice of user1): read the new PDFs of every Da_smistare.
      scan = () => readInbox({ store, readPdf, ...who, readings, seen });
      inboxEmpty = () => inboxIsEmpty(store);
      const io = { store, readPdf, ...who, readings };
      reviewDocs = (onlyRead) => review.loadReviewDocs(io, onlyRead);
      confirm = (doc: ReviewDoc, choice: Parameters<typeof review.confirmDoc>[2]) =>
        beforeReading(review.confirmDoc(io, doc, choice));
      dismiss = (doc: ReviewDoc, wrote?: string[]) =>
        beforeReading(review.dismissDoc(io, doc, wrote));
      registerTrusted = (docs) => beforeReading(review.registerTrustedDocs(io, docs));
      // The invented PDFs are not PDFs: no preview of them.
      if (trial === undefined) pdf = (await import('./pdf-view')).pdfJsRenderer;
      movementsIo = { store, ...who };
      settlementIo = { store, ...who };
      if (trial === undefined) statementIo = { store, ...who };
      // Opening with the system app (plan 79): inside the app only, never in the trial folder.
      if (trial === undefined) opener = (await import('./open-file')).tauriOpener;
      const movementsData = await import('./movements-data');
      // When Robin opens (choice of user1): what the core recognises alone is written and said.
      reconcile = async () => {
        if (movementsIo === undefined) return { refused: false };
        const report = await movementsData.autoReconcile(movementsIo);
        if (report !== 'refused' && report.matched + report.paid + report.other > 0) loadWhenFree();
        const text = movementsData.reconcileMessage(report);
        return { ...(text === undefined ? {} : { text }), refused: report === 'refused' };
      };
    }
    rent = (apartmentId, label) =>
      loadRentData(readOnce(store), {
        apartmentId,
        today: now().today,
        ...(label === undefined ? {} : { label }),
      });
    bills = (apartmentId, periodLabel) =>
      loadBillsData(readOnce(store), { apartmentId, periodLabel });
    settlement = (apartmentId, periodLabel, read = readOnce(store)) =>
      loadSettlementData(read, {
        apartmentId,
        today: now().today as ISODate,
        ...(periodLabel === undefined ? {} : { periodLabel }),
      });
    tenants = (apartmentId, periodLabel) =>
      loadTenantsData(readOnce(store), {
        apartmentId,
        today: now().today as ISODate,
        ...(periodLabel === undefined ? {} : { periodLabel }),
      });
    tenantOf = (apartmentId, tenantId, read = readOnce(store)) =>
      loadTenantPage(read, { apartmentId, tenantId, today: now().today as ISODate });
    condo = (apartmentId, esercizio) =>
      loadCondoPage(readOnce(store), {
        apartmentId,
        today: now().today as ISODate,
        ...(esercizio === undefined ? {} : { esercizio }),
      });
    excel = (apartmentId, periodLabel) =>
      loadExcelPage(readOnce(store), {
        apartmentId,
        today: now().today as ISODate,
        ...(periodLabel === undefined ? {} : { periodLabel }),
      });
    modules = (apartmentId) =>
      loadModulesPage(readOnce(store), { apartmentId, today: now().today as ISODate });
    payables = () => loadPayables(readOnce(store), { today: now().today as ISODate });
    balances = () => loadBalances(readOnce(store));
    taxes = (year) =>
      loadTaxes(readOnce(store), {
        today: now().today as ISODate,
        ...(year === undefined ? {} : { year }),
      });
    settingsPage = () => loadSettingsPage(readOnce(store), userId);
    records = () => recordEntries(store, now().today as ISODate);
    movementsFound = () => movementEntries(store);
    // The walk of the folders is kept while Robin is open, until the data are read again.
    filesFound = () =>
      (filesRead ??= fileEntries(store).catch((error: unknown) => {
        filesRead = undefined;
        throw error;
      }));
    source = (read = readOnce(store)) =>
      loadHomeData(read, { today: now().today, ...(userId === undefined ? {} : { userId }) });
    assess = (read = readOnce(store)) => assessFolder(read);
    actions = folderActions(store, {
      ...(userId === undefined ? {} : { userId }),
      clock,
      newId,
      recheck,
      move: (from, to) => store.moveFile(from, to),
    });
  }

  const root = el('div');
  document.body.replaceChildren(root, toastHost);
  let data: Loaded | undefined;
  let home: HomeState = { kind: 'loading' };
  // R566: the images from the data read last; changed only with a folder, a user, and writable.
  const avatarOf = makeAvatarOf(
    () => data?.avatars,
    () => {
      const io = settlementIo;
      return io === undefined || reasons.length > 0 || assessFailed
        ? undefined
        : {
            save: (target, look) => saveAvatarLook(io, target, look),
            remove: (target) => removeAvatarLook(io, target),
            toast,
          };
    },
  );
  // «Card | Tabella» of «Appartamenti»: kept while Robin is open, over every redraw.
  let apartmentsView: ApartmentsView = 'card';

  // The groups of this computer for the side bar selector; read again after «Togli» and «Cambia posizione».
  let knownGroups = settings.groups ?? [];
  const readGroups = async (): Promise<void> => {
    knownGroups = (await loadMachineSettings(tauriSettingsBackend)).groups ?? [];
    redraw();
  };
  // Where the keyboard continues after a redraw: nowhere (first draw), the new content (change
  // of page), or the selector that caused it (the old one is gone with the frame).
  let focus: 'none' | 'main' | 'selector' = 'none';
  // One reading at a time: closing and opening again waits for the same one.
  let indexing: Promise<SearchIndex> | undefined;
  const search = (): void =>
    openSearch(
      document.body,
      () =>
        (indexing ??= searchIndex({
          apartments: data?.apartments ?? [],
          payables,
          balances,
          ...(records === undefined ? {} : { records }),
          ...(movementsFound === undefined ? {} : { movements: movementsFound }),
          ...(filesFound === undefined ? {} : { files: filesFound }),
        }).finally(() => {
          indexing = undefined;
        })),
      (found, pdf) =>
        goToFound(found, pdf, openAt, (href) => {
          // A paid item is not in «Da fare»: the page opens on all of them.
          if (href === '#/scadenze') payablesView = { filter: 'all', kind: '' };
          if (location.hash !== href) location.hash = href;
          // The page one is on already stays as it is, with an open panel; only the filter is new.
          else if (href === '#/scadenze') draw();
        }),
      toastHost,
    );
  // The side bar of the frame drawn last (plan 85): the shortcut and the width act on it.
  let sidebarControl: SidebarControl | undefined;
  // 1024 is the narrowest window (REGOLE-FRONTEND §3): there a full bar shows the icons only.
  const narrow = window.matchMedia('(max-width: 1024px)');
  let autoIcons = narrow.matches;
  narrow.addEventListener('change', () => {
    autoIcons = narrow.matches;
    sidebarControl?.autoIcons(autoIcons);
  });
  document.addEventListener('keydown', (event) => {
    // «Robin è pronto» over the frame (the steps of «Inizia da zero»): nothing of the frame.
    if (!root.isConnected) return;
    const held = onMac() ? event.metaKey : event.ctrlKey;
    if (held && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      search();
    } else if (
      isSidebarKey(event, onMac()) &&
      sidebarControl !== undefined &&
      // Not under a dialog (Cerca, a panel): the bar behind it would change unseen.
      document.querySelector('dialog[open], [aria-modal="true"]') === null
    ) {
      event.preventDefault();
      sidebarControl.step();
    }
  });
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
    const {
      outlet,
      main,
      sidebar: control,
    } = renderShell(root, {
      route,
      apartments: data?.apartments ?? [],
      ...(home.kind === 'ready' ? { reviewCount: home.model.reviewCount } : {}),
      ...(data?.userName === undefined ? {} : { userName: data.userName }),
      ...(userId === undefined ? {} : { userId }),
      avatarOf,
      onSearch: search,
      ...(settlementIo === undefined ? {} : { onEdit: (id) => editApartment(outlet, id) }),
      sidebar,
      autoIcons,
      onSidebar: (mode) => {
        sidebar = mode;
        // A choice made in a narrow window holds until it widens.
        autoIcons = false;
        machineSaved = machineSaved
          .then(() => updateMachineSettings(tauriSettingsBackend, { sidebar: mode }))
          .catch(() => {
            // Not saved (outside the app, or the file): the choice lasts until Robin closes.
          });
      },
      ...(onDisk && knownGroups.length > 1
        ? {
            groups: knownGroups.map((g) => ({
              folder: g.folder,
              label: groupLabel(g, knownGroups),
              current: sameFolder(g.folder, folder),
            })),
            onGroup: (target: string) => {
              // A refusal or a failed write: said, and the open group stays selected.
              const refused = (text: string): void => {
                toast(text);
                redraw();
                root.querySelector<HTMLElement>('.group-pill select')?.focus();
              };
              void groupActions.open(target).then(
                (outcome) => {
                  if (!outcome.ok) refused(outcome.text);
                },
                () => refused(NOT_SAVED),
              );
            },
          }
        : {}),
      onApartment: (id) => {
        const target = routeHash(selectorTarget(route, id));
        if (location.hash === target) return;
        focus = 'selector';
        location.hash = target;
      },
    });
    sidebarControl = control;
    const status = el('div');
    main.prepend(status);
    renderFolderStatus(status, { reasons, assessFailed, actions, toast });
    if (updateVersion !== undefined) {
      // The look of the other banners (folder-status.ts); «Aggiorna» leads to the panel.
      const box = el('section', 'banner banner-neutral');
      const mark = el('span', 'icon icon-info');
      mark.setAttribute('aria-hidden', 'true');
      const text = el('div', 'banner-text');
      text.append(el('p', 'banner-title', TEXT.updateAvailable(updateVersion)));
      const go = el('a', 'btn btn-small btn-tone btn-tone-neutral', TEXT.update);
      go.href = routeHash({ page: 'impostazioni' });
      // Impostazioni has no side menu (16 Dec 2026): the page opens on its updates card.
      go.addEventListener('click', (event) => {
        event.preventDefault();
        nextSettingsFocus = 'aggiornamenti';
        if (location.hash === go.hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = go.hash;
      });
      box.append(mark, text, go);
      status.append(box);
    }
    status.append(presence);
    // The steps of «Inizia da zero» under the banners of the folder, over the page (R527).
    if (typeof setupStep === 'number') {
      status.after(strip.box);
      if (setupShown === 'done') strip.done();
      else if (setupShown !== undefined)
        strip.show(setupShown.step, setupShown.view, location.hash, stepRun(setupShown.step));
    }
    if (!onDisk) {
      // Invented data, said once over every page, with the way to the other kind: a refused
      // action alone reads as a field left to fill in (R435).
      const box = el('section', 'banner banner-neutral');
      const mark = el('span', 'icon icon-info');
      mark.setAttribute('aria-hidden', 'true');
      const text = el('div', 'banner-text');
      // The classes of the buttons of the other banners (folder-status.ts).
      const other = el(
        'a',
        'btn btn-small btn-tone btn-tone-neutral',
        trial === undefined ? TEXT.openTrial : TEXT.backToFixed,
      );
      // Another address: the page is loaded again, with the other data.
      // `?lingua=en` of the development browser stays (plan 106).
      other.href = `${location.pathname}${searchWithLanguage(trial === undefined ? '?prova' : '', language())}${plainHash(route)}`;
      text.append(
        el('p', 'banner-title', trial === undefined ? TEXT.fixedTitle : TEXT.trialTitle),
        el('p', 'banner-detail', trial === undefined ? TEXT.fixedDetail : TEXT.trialDetail),
      );
      box.append(mark, text, other);
      status.append(box);
    }
    if (route.page === 'guida') {
      showGuide(outlet, 'slug' in route ? route.slug : undefined);
    } else if (route.page === 'cronologia') {
      showNotifications(outlet);
    } else if (route.page === 'impostazioni') {
      showSettings(outlet);
    } else if (route.page === 'da-rivedere') {
      showReview(outlet);
    } else if (route.page === 'movimenti') {
      showMovements(outlet, 'movement' in route ? route.movement : undefined);
    } else if (route.page === 'scadenze') {
      showPayables(outlet);
    } else if (route.page === 'saldo-tra-conti') {
      showBalances(outlet);
    } else if (route.page === 'tasse') {
      showTaxes(outlet);
    } else if (route.page === 'home') {
      renderHome(outlet, {
        ...now(),
        ...(data?.userName === undefined ? {} : { userName: data.userName }),
        state: home,
        avatarOf,
        ...(firstStart.size > 0
          ? {
              firstBills: (data?.apartments ?? []).flatMap((a) => {
                const run = firstStart.has(a.id) ? importInto(a.id, () => undefined) : undefined;
                return run === undefined ? [] : [{ name: a.name, import: run }];
              }),
            }
          : {}),
      });
    } else if (route.page === 'appartamenti') {
      const io = settlementIo;
      renderApartments(outlet, {
        state: home,
        ...(io === undefined
          ? {}
          : {
              add: {
                choices: () => newApartmentChoices(io.store),
                // No advice on the tenant folders: user1 (10 Dec 2026) wants no owners' folder
                // to choose; they move into Robin's own folders with plan 94.
                create: (input) => createApartment(io, input),
                toast,
                reload: () => load(),
              },
            }),
        facts: data?.facts ?? [],
        avatarOf,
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
    } else if (route.page === 'appartamento' && route.tab === 'condominio') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showCondo(outlet, known.id);
      else if (data === undefined) {
        renderCondo(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'moduli') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showModules(outlet, known.id);
      else if (data === undefined) {
        renderModules(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'excel') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showExcel(outlet, known.id);
      else if (data === undefined) {
        renderExcel(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'storico') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showHistory(outlet, known.id);
      else if (data === undefined) {
        renderHistory(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tenant !== undefined) {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showTenant(outlet, known.id, route.tenant);
      else if (data === undefined) {
        renderTenant(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page === 'appartamento' && route.tab === 'inquilini') {
      const known = data?.apartments.find((a) => a.id === route.apartmentId);
      if (known !== undefined) showTenants(outlet, known.id);
      else if (data === undefined) {
        renderTenants(outlet, home.kind === 'error' ? home : { kind: 'loading' });
      }
    } else if (route.page !== 'appartamento') {
      outlet.append(el('h1', '', pageTitle(route.page)), el('p', 'muted', TEXT.pageNotReady));
    } else if (data?.apartments.some((a) => a.id === route.apartmentId) === true) {
      // The tabs still to come say so, as the pages of the side bar do.
      outlet.append(el('p', 'muted', TEXT.tabNotReady));
    }
    if (focus === 'selector') root.querySelector<HTMLElement>('.topbar select')?.focus();
    // Without scrolling: the browser would line `main` up under the sticky top bar.
    else if (focus === 'main') main.focus({ preventScroll: true });
    focus = 'main';
    return main;
  };

  // The two tabs of «Da rivedere» (Figma 03, 04), each with the chip of what waits in it (R606 F).
  // Each tab counts its own list, as last read in this session (`listed`; `own` when the list of
  // the tab shown has just been read): the chip says what the tab will show. Before a list has
  // been read once, the count of the dashboard, which can differ (it skips a movement not booked
  // that the list gives as «Da escludere», and what belongs to an apartment no longer there).
  // A dashboard count that changed is newer than the list of the tab not shown, which is
  // forgotten: new work is never hidden (the tab shown reads its list again at every drawing).
  // While the data are read again, the dashboard of before (`lastReview`): no chip goes and comes.
  const listed: { documenti?: number; movimenti?: number } = {};
  let lastReview: { documents: number; movements: number } | undefined;
  const reviewTabs = (current: 'documenti' | 'movimenti', own?: number): HTMLElement => {
    const now = home.kind === 'ready' ? home.model.review : undefined;
    if (now !== undefined) {
      if (lastReview !== undefined) {
        if (current !== 'documenti' && now.documents !== lastReview.documents) {
          delete listed.documenti;
        }
        if (current !== 'movimenti' && now.movements !== lastReview.movements) {
          delete listed.movimenti;
        }
      }
      lastReview = now;
    }
    if (own !== undefined) listed[current] = own;
    return reviewTabsOf(current, {
      documenti: listed.documenti ?? lastReview?.documents ?? 0,
      movimenti: listed.movimenti ?? lastReview?.movements ?? 0,
    });
  };

  // Plan 104: the group folders of this computer. The list is read fresh at each use and written
  // through `updateMachineSettings` in the queue of `machineSaved`, never from a snapshot.
  const addGroupFolder = (): void => {
    location.hash = '#primo-avvio-altra';
    location.reload();
  };
  const changeSettings = async <T>(change: () => Promise<T>): Promise<T> => {
    let result!: T;
    const run = machineSaved.then(async () => {
      result = await change();
    });
    machineSaved = run.catch(() => undefined);
    await run;
    return result;
  };
  /** Saves what `next` changes of `before`; a key that goes away is written as `undefined`. */
  const saveChanges = (before: MachineSettings, next: MachineSettings): Promise<void> => {
    const patch: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(next)])) {
      const [was, now] = [before, next].map((x) =>
        JSON.stringify((x as Record<string, unknown>)[key]),
      );
      if (was !== now) patch[key] = (next as Record<string, unknown>)[key];
    }
    return updateMachineSettings(tauriSettingsBackend, patch);
  };
  const GONE = TEXT.groupGone;
  const openFrom = async (): Promise<(f: string) => TauriStoreType> => {
    const { TauriStore, tauriFsBackend } = await import('./tauri-store');
    return (f) => new TauriStore(f, tauriFsBackend);
  };
  const groupActions: GroupActions = {
    open: async (target) => {
      const entry = groupAt(await loadMachineSettings(tauriSettingsBackend), target);
      if (entry === undefined) return { ok: false, text: GONE };
      const check = await checkGroupFolder(
        await openFrom(),
        entry.folder,
        { workspaceId: entry.workspaceId },
        [],
      );
      if (check.kind !== 'same') {
        return {
          ok: false,
          text: check.kind === 'found' ? GONE : refusalText(check, entry.name, 'open'),
        };
      }
      const done = await changeSettings(async () => {
        const before = await loadMachineSettings(tauriSettingsBackend);
        const next = switchGroup(before, target);
        if (next === undefined) return false;
        await saveChanges(before, next);
        return true;
      });
      if (!done) return { ok: false, text: GONE };
      reloadWindow();
      return { ok: true, text: '' };
    },
    relocate: async (from) => {
      const before = await loadMachineSettings(tauriSettingsBackend);
      const entry = groupAt(before, from);
      if (entry === undefined) return { ok: false, text: GONE };
      const { pickFolder } = await import('./tauri-store');
      const picked = await pickFolder();
      if (picked === null) return undefined;
      const others = (before.groups ?? []).filter((g) => !sameFolder(g.folder, from));
      const check = await checkGroupFolder(
        await openFrom(),
        picked,
        { workspaceId: entry.workspaceId },
        others,
      );
      if (check.kind !== 'same') {
        return {
          ok: false,
          text: check.kind === 'found' ? GONE : refusalText(check, entry.name, 'move'),
        };
      }
      const wasOpen = await changeSettings(async () => {
        const now = await loadMachineSettings(tauriSettingsBackend);
        if (groupAt(now, from) === undefined) return 'gone';
        await saveChanges(now, relocateGroup(now, from, picked));
        return now.folder !== undefined && sameFolder(now.folder, from);
      });
      if (wasOpen === 'gone') return { ok: false, text: GONE };
      if (wasOpen) {
        reloadWindow();
        return { ok: true, text: '' };
      }
      await readGroups();
      return { ok: true, text: TEXT.relocated(entry.name) };
    },
    forget: async (target) => {
      const done = await changeSettings(async () => {
        const before = await loadMachineSettings(tauriSettingsBackend);
        const next = forgetGroup(before, target);
        if (next === undefined) return false;
        await saveChanges(before, next);
        return true;
      });
      if (done) await readGroups();
      return done ? { ok: true, text: TEXT.forgotten } : { ok: false, text: TEXT.openNotForgotten };
    },
    add: addGroupFolder,
  };
  /** The rows of the card, from the list read now; the open group even when the list is empty. */
  const groupRows = async (
    view: Extract<SettingsData, { status: 'loaded' }>,
  ): Promise<GroupRow[] | undefined> => {
    if (!onDisk) return undefined;
    const listed = (await loadMachineSettings(tauriSettingsBackend)).groups ?? [];
    const open = listed.find((g) => sameFolder(g.folder, folder));
    const all =
      open === undefined
        ? listed
        : listed.map((g) => (g === open ? { ...g, name: view.groupName } : g));
    const rows = all.map((g) => ({
      folder: g.folder,
      label: groupLabel(g, all),
      ...(g.userName === undefined ? {} : { userName: g.userName }),
      current: sameFolder(g.folder, folder),
    }));
    if (open !== undefined) return rows;
    const you = view.people.find((p) => p.you)?.name;
    return [
      {
        folder,
        label: view.groupName,
        ...(you === undefined ? {} : { userName: you }),
        current: true,
      },
      ...rows,
    ];
  };

  // «Impostazioni»: what belongs to this computer does not wait for the folder.
  let settingsTurn = 0;
  let settingsFocus: string | undefined;
  // The section the next page of Impostazioni opens on («Aggiorna»): kept over `newPage`.
  let nextSettingsFocus: string | undefined;
  const showSettings = (outlet: HTMLElement): void => {
    const mine = (settingsTurn += 1);
    const appearance = el('section');
    renderAppearanceCard(appearance, {
      settings: tauriSettingsBackend,
      theme,
      // «Lingua» (plan 106, R595): every screen is translated.
      onLanguage: (next: Language) =>
        changeLanguage(next, {
          tauri: isTauri(),
          save: (chosen) => updateMachineSettings(tauriSettingsBackend, { language: chosen }),
          location,
        }),
    });
    const extras: ExtraCard[] = [{ id: 'aspetto', card: appearance }];
    // «Aggiorna» of the banners leads here: the updates panel, inside the app only.
    if (isTauri()) {
      const updates = updatesPanel(el('section', 'card updates'));
      extras.unshift({ id: 'aggiornamenti', card: updates });
    }
    const io = settlementIo;
    const none = (): Promise<ActionOutcome> => Promise.resolve({ ok: false, text: DEV_ONLY });
    const draw = (state: SettingsState): void => {
      if (mine === settingsTurn && outlet.isConnected) renderSettings(outlet, state, extras);
    };
    renderSettings(outlet, { kind: 'loading' }, extras);
    const retry = (): void => showSettings(outlet);
    const read = async () => {
      const result = await settingsPage();
      const groups =
        result.status === 'loaded' ? await groupRows(result).catch(() => undefined) : undefined;
      return [result, groups] as const;
    };
    read().then(
      ([result, groups]) => {
        if (result.status !== 'loaded') {
          draw({ kind: 'error', reason: result.status, onRetry: retry });
          return;
        }
        // The folder is being checked: drawn when that is known, at the end of the load.
        if (loading) return;
        const focusNow = mine === settingsTurn ? settingsFocus : undefined;
        if (focusNow !== undefined) settingsFocus = undefined;
        draw({
          kind: 'ready',
          view: result,
          ...(focusNow === undefined ? {} : { focus: focusNow }),
          ...(onDisk ? { folder } : {}),
          ...(groups === undefined ? {} : { groups }),
          writable: reasons.length === 0 && !assessFailed,
          avatarOf,
          actions: {
            ...(groups === undefined ? {} : { groups: groupActions }),
            tolerance: io === undefined ? none : (bp) => saveImuTolerance(io, bp),
            thresholds: io === undefined ? none : (input) => saveThresholds(io, input),
            rate: io === undefined ? none : (input) => saveRate(io, input),
            removeRule: io === undefined ? none : ({ kind, id }) => removeItem(io, kind, id),
            // The ids the core gives these records (their schemas, plan 85).
            removeThresholds:
              io === undefined
                ? none
                : (apartmentId) =>
                    removeItem(io, 'consumptionSettings', `soglie-consumi-${apartmentId}`),
            removeRate:
              io === undefined ? none : (year) => removeItem(io, 'legalRate', `tasso-${year}`),
            toast,
            reload: (section) => {
              settingsFocus = section;
              load();
            },
          },
        });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // The rents by hand, of «Affitti e pagamenti» and of the page of a tenant (plan 66).
  const paymentsOf = async (
    apartmentId: string,
    read?: Store,
  ): Promise<PaymentsInput | undefined> => {
    const io = settlementIo;
    if (io === undefined) return undefined;
    const today = now().today as ISODate;
    return {
      ...(await loadPayments(read ?? io.store, { apartmentId, today })),
      today,
      conguaglioHref: (label) =>
        routeHash({ page: 'appartamento', apartmentId, tab: 'conguaglio', period: label }),
      actions: {
        register: (payment) => registerPayment(io, apartmentId, payment, now().today as ISODate),
        correct: (input) => correctRent(io, input),
        detach: (payment, reason) => detachRent(io, payment, reason),
        toast,
        reload: () => load(),
      },
    };
  };

  // «Affitti e pagamenti»: read again each time the tab is shown; only the latest reading draws.
  let rentTurn = 0;
  // R549: the lease year chosen for each apartment while Robin is open, as `billsPeriod`.
  const rentYear = new Map<string, string>();
  const showRent = (outlet: HTMLElement, apartment: { id: string; name: string }): void => {
    const mine = (rentTurn += 1);
    const draw = (state: RentState): void => {
      if (mine === rentTurn && outlet.isConnected) renderRent(outlet, state);
    };
    renderRent(outlet, { kind: 'loading' });
    const retry = (): void => showRent(outlet, apartment);
    const read = async () => {
      const result = await rent(apartment.id, rentYear.get(apartment.id));
      return [
        result,
        result.status === 'loaded' ? await paymentsOf(apartment.id) : undefined,
      ] as const;
    };
    read().then(
      ([result, payments]) => {
        // A chosen year gone (a contract changed): forgotten, today's is shown.
        if (result.status === 'loaded' && result.grid.label !== rentYear.get(apartment.id)) {
          rentYear.delete(apartment.id);
        }
        draw(
          result.status === 'loaded'
            ? {
                kind: 'ready',
                grid: result.grid,
                ...(payments === undefined ? {} : { payments }),
                ...(result.years === undefined ? {} : { years: result.years }),
                onYear: (label) => {
                  rentYear.set(apartment.id, label);
                  retry();
                },
              }
            : result.status === 'missing'
              ? { kind: 'missing' }
              : { kind: 'error', reason: result.status, onRetry: retry },
        );
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Apri» (plan 79): only a failure is said, the file or folder opens in its own app.
  const opened = (out: Promise<ActionOutcome>): void =>
    void out.then(
      (o) => {
        if (!o.ok) toast(o.text);
      },
      // The opener answers every failure itself: only an unexpected one lands here.
      () => toast(TEXT.notOpened),
    );
  /** The action that opens `path` of the group; none with the fixed data or the trial folder. */
  const openAt = (path: string): (() => void) | undefined => {
    const [io, by] = [settlementIo, opener];
    return io === undefined || by === undefined ? undefined : () => opened(by.open(io.store, path));
  };

  // «Importa da un’altra cartella» (plan 94): inside the app only. The PDFs picked are copied into
  // the Da_smistare of the apartment and read as when Robin opens; nothing of the pick is kept.
  // Not offered while the folder is read-only (review I5); one import at a time (review M1).
  let importing = false;
  const importInto = (apartmentId: string, after: () => void): (() => void) | undefined => {
    const io = settlementIo;
    const apartment = data?.apartments.find((a) => a.id === apartmentId);
    if (io === undefined || opener === undefined || apartment === undefined) return undefined;
    if (reasons.length > 0 || assessFailed) return undefined;
    return () => {
      if (importing) return;
      importing = true;
      void (async () => {
        const picked = await (await import('./pdf-pick-tauri')).pickPdfs();
        if (picked === null) return;
        const { importMessage, importPdfs } = await import('./import-pdfs-data');
        // After the reading under way: never a copy while Da_smistare is read (re-review m2).
        const report = await reading(alone(() => importPdfs(io.store, apartment, picked.files)));
        // Its reading reads what an undo brought back too (review M2).
        if (report.copied > 0) inboxStale = inboxRetry = false;
        const read = report.copied > 0 ? await reading(alone(scan)) : undefined;
        // How many now wait in «Da rivedere», as «Controlla Da_smistare» says (UI audit B 8).
        const said = read === undefined ? '' : scanSaid(read);
        const pointer =
          read === undefined ? '' : warn(inboxWarnings(read), inboxLeft(read), read.saidBefore);
        toast([importMessage(report, picked.unreadable), said, pointer].join(' ').trim());
        loadWhenFree();
        after();
      })()
        .catch(() => {
          toast(TEXT.notImported);
        })
        .finally(() => {
          importing = false;
        });
    };
  };

  // R583: «Controlla Da_smistare» of «Da rivedere»: the reading of the start, again, one at a
  // time, never during an import; never on a read-only folder (R565). The button is off while no
  // Da_smistare holds something to read or list (R610), checked by the names alone, and until the
  // first listing answers.
  let rescanning = false;
  let emptyNow: boolean | undefined;
  // Only the latest listing counts: an older one that answers late is dropped.
  let inboxTurn = 0;
  const checkInbox = (): void => {
    const check = inboxEmpty;
    if (check === undefined || document.querySelector('.rescan-button') === null) return;
    const mine = (inboxTurn += 1);
    const show = (empty: boolean): void => {
      if (mine !== inboxTurn) return;
      emptyNow = empty;
      setRescanEmpty(document, empty);
    };
    // Not known: on, as before there was a check.
    void check().then(show, () => show(false));
  };
  // Until the frame goes (pagehide), as the presence.
  const listening = new AbortController();
  window.addEventListener('pagehide', () => listening.abort(), { once: true });
  window.addEventListener('focus', checkInbox, { signal: listening.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'visible') checkInbox();
    },
    { signal: listening.signal },
  );
  const rescan = async (unasked = false): Promise<void> => {
    // An import copies into Da_smistare and reads after: never a reading during the copy.
    // R565: no write offered while the folder is read-only (the button is off too).
    if (rescanning || importing || reasons.length > 0 || assessFailed) return;
    rescanning = true;
    inboxStale = false;
    try {
      const result = await reading(alone(scan));
      if (result === undefined) return;
      const found = result.registered.length + result.waiting;
      inboxRetry = unasked && result.status === 'refused';
      // As at the start: the data again only when something changed.
      if (found > 0 || result.status === 'refused') loadWhenFree();
      // The count in the message; what to look at, in the strip (choice 3, R603).
      const said = [
        // Nobody asked: «Nessun documento nuovo.» is not said, what the reading did is (review M2).
        unasked && found === 0 ? (inboxMessage(result) ?? '') : scanSaid(result),
        warn(inboxWarnings(result), inboxLeft(result), result.saidBefore),
      ]
        .join(' ')
        .trim();
      if (said !== '') toast(said);
    } catch {
      inboxRetry = unasked;
      toast(TEXT.scanFailed);
    } finally {
      rescanning = false;
      checkInbox();
    }
  };

  // «Importa modelli» (R521, answer (b) of user1): Word files copied into Modelli, one pick at a
  // time; nothing of the pick is kept.
  const importTemplatesInto = (io: SettlementIo, after: () => void) => (): void => {
    if (importing) return;
    importing = true;
    void (async () => {
      const picked = await (await import('./pdf-pick-tauri')).pickTemplates();
      if (picked === null) return;
      const { importTemplates, templatesMessage } = await import('./import-pdfs-data');
      toast(templatesMessage(await importTemplates(io.store, picked.files), picked.unreadable));
      after();
    })()
      .catch(() => {
        toast(TEXT.notImported);
      })
      .finally(() => {
        importing = false;
      });
  };

  // «Bollette»: the settlement period in course of the dashboard (R316), read each time.
  let billsTurn = 0;
  // «Bollette»: the period chosen for each apartment while Robin is open (plan 87, addendum).
  const billsPeriod = new Map<string, string>();
  // Plan 88: the closed periods the bill just added counts in, said once on the next drawing.
  const billsLate = new Map<string, string[]>();
  const showBills = (outlet: HTMLElement, apartmentId: string): void => {
    const mine = (billsTurn += 1);
    const io = settlementIo;
    const reload = (): void => showBills(outlet, apartmentId);
    // The Da_smistare to open (plan 79): only inside the app, only one that is there.
    const name = data?.apartments.find((a) => a.id === apartmentId)?.name;
    const inbox =
      io === undefined || opener === undefined || name === undefined
        ? Promise.resolve(undefined)
        : inboxToOpen(io.store, { name }).catch(() => undefined);
    const draw = (state: BillsState): void => {
      void inbox.then((inboxPath) => {
        if (mine !== billsTurn || !outlet.isConnected) return;
        // «Documento» (plan 80): only the PDF Robin filed, checked by its hash (R502).
        const by = opener;
        renderBills(
          outlet,
          state,
          importInto(apartmentId, reload),
          inboxPath === undefined ? undefined : openAt(inboxPath),
          io === undefined || by === undefined
            ? undefined
            : (document: FiledDocument) => opened(by.openFiled(io.store, document)),
          // «Aggiungi bolletta» (plan 87): with a folder; the PDF is picked inside the app only.
          io === undefined
            ? undefined
            : billsAdd({
                // A bill of another period opens that period (plan 87, addendum).
                add: (fields, pdf) =>
                  addBill(io, apartmentId, fields, pdf, chosen).then((outcome) => {
                    if (outcome.ok && outcome.period !== undefined) {
                      billsPeriod.set(apartmentId, outcome.period);
                    }
                    if (outcome.ok && outcome.closed !== undefined) {
                      billsLate.set(apartmentId, outcome.closed);
                    }
                    return outcome;
                  }),
                link: (billId, pdf) => linkPdf(io, billId, pdf),
                // R547: «Segna pagata» by hand on a bill without its debit.
                paid: (billId, mark) => markBillPaid(io, billId, mark, now().today as ISODate),
                today: () => now().today as ISODate,
                ...(by === undefined
                  ? {}
                  : {
                      pick: () => import('./pdf-pick-tauri').then((picker) => picker.pickPdf()),
                    }),
                toast,
                reload,
              }),
        );
      });
    };
    renderBills(outlet, { kind: 'loading' });
    const period = data?.facts.find((f) => f.id === apartmentId)?.periods[0];
    // The period chosen while Robin is open, else the one in course: the one read.
    let chosen: string | undefined;
    loadChosenBills(
      (label) => bills(apartmentId, label),
      billsPeriod.get(apartmentId),
      period?.label,
    ).then(
      ({ label, data: result }) => {
        // A chosen period gone: forgotten, the one in course is shown (review A-M2).
        if (label !== billsPeriod.get(apartmentId)) billsPeriod.delete(apartmentId);
        chosen = label;
        const late = billsLate.get(apartmentId);
        billsLate.delete(apartmentId);
        draw(
          result.status === 'loaded'
            ? {
                kind: 'ready',
                list: result.list,
                annual:
                  (result.periods.find((p) => p.label === chosen)?.settlement ??
                    period?.settlement) === 'annuale',
                periods: result.periods,
                onPeriod: (label) => {
                  billsPeriod.set(apartmentId, label);
                  reload();
                },
                conguaglioHref: (label) =>
                  routeHash({
                    page: 'appartamento',
                    apartmentId,
                    tab: 'conguaglio',
                    period: label,
                  }),
                ...(late === undefined ? {} : { late }),
              }
            : result.status === 'missing' ||
                result.status === 'no-period' ||
                result.status === 'not-computable'
              ? { kind: result.status }
              : { kind: 'error', reason: result.status, onRetry: reload },
        );
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: reload }),
    );
  };

  // «Conguaglio»: the period chosen for each apartment while Robin is open (choice 1 of R428
  // otherwise), read each time.
  const settlementPeriod = new Map<string, string>();
  let settlementTurn = 0;
  const copyText = (text: string): Promise<ActionOutcome> =>
    navigator.clipboard.writeText(text).then(
      (): ActionOutcome => ({ ok: true, text: TEXT.copied }),
      (): ActionOutcome => ({ ok: false, text: TEXT.notCopied }),
    );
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
        const billsShown =
          billsPeriod.get(apartmentId) ??
          data?.facts.find((f) => f.id === apartmentId)?.periods[0]?.label;
        // In the browser nothing is written: the actions say so.
        const none = (): Promise<ActionOutcome> =>
          Promise.resolve({
            ok: false,
            text: DEV_ONLY,
          });
        const noFiles = (): Promise<ActionOutcome> =>
          Promise.resolve({ ok: false, text: NO_FILES });
        draw({
          kind: 'ready',
          view: result.view,
          periods: result.periods,
          apartmentId,
          apartmentName: result.apartmentName,
          today,
          focusPeriod,
          // The links go to «Bollette» when it shows this period.
          ...(billsShown === undefined ? {} : { billsPeriod: billsShown }),
          actions: {
            period: (label) => {
              settlementPeriod.set(apartmentId, label);
              showSettlement(outlet, apartmentId, true);
            },
            markSent: io === undefined ? none : () => markSent(io, { ...q, on: today }),
            markSettled:
              io === undefined
                ? none
                : (row, on, amount) =>
                    markSettled(io, { ...q, row, on, ...(amount === undefined ? {} : { amount }) }),
            close: io === undefined ? none : () => closeSettlement(io, q),
            reopen:
              io === undefined
                ? none
                : (reason) => reopenSettlement(io, { ...q, reason, on: today }),
            copy: copyText,
            saveMessage:
              io === undefined
                ? none
                : trial !== undefined
                  ? noFiles
                  : (text) =>
                      saveMessage(io, {
                        apartmentId,
                        period: { label: result.view.label, from: result.view.from },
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

  /** After a write that adds stays: their folders (R494), said after what was written. */
  const withFolders = async (
    io: SettlementIo,
    out: ActionOutcome,
    apartmentId: string | undefined,
  ): Promise<ActionOutcome> => {
    if (!out.ok || apartmentId === undefined) return out;
    const problem = await ensureNewFolders(io, apartmentId, now().today.slice(0, 7) as YearMonth);
    return problem === undefined ? out : { ...out, text: `${out.text} ${problem}` };
  };

  // What a file says: the Python reader of the app; in the trial folder no text, so names go by day.
  const fileText: FileTextBackend =
    trial === undefined
      ? tauriFileTextBackend
      : { read: () => Promise.resolve({ text: '', source: 'pdf' as const }) };
  const fileFixActions = (
    io: NonNullable<typeof settlementIo>,
    tenancyId: string,
    names: string[],
  ): FileFixActions => ({
    names,
    suggest: async (file) => {
      const readable = await fileReadable(io, fileText, tenancyId, file);
      return {
        readable,
        suggestions: readable ? await readSuggestions(io, fileText, tenancyId, file) : [],
      };
    },
    rename: async (file, to) => {
      const out = await renameFile(io, tenancyId, file, to);
      return { ok: out.outcome === 'renamed', text: out.text };
    },
    dismiss: async (file) =>
      (await dismissFile(io, tenancyId, file)).ok
        ? { ok: true, text: TEXT.dismissed }
        : { ok: false, text: NOT_SAVED },
  });

  // «Scheda inquilino»: read each time.
  let tenantTurn = 0;
  const showTenant = (outlet: HTMLElement, apartmentId: string, tenantId: string): void => {
    const mine = (tenantTurn += 1);
    const draw = (state: TenantState): void => {
      if (mine === tenantTurn && outlet.isConnected) renderTenant(outlet, state);
    };
    const apartment = data?.apartments.find((a) => a.id === apartmentId);
    const where = apartment === undefined ? {} : { apartment };
    renderTenant(outlet, { kind: 'loading', ...where });
    const retry = (): void => showTenant(outlet, apartmentId, tenantId);
    const io = settlementIo;
    const query = { apartmentId, tenantId, today: now().today as ISODate };
    // One page, many kinds of records: each file read once (read-cache.ts).
    const read = io === undefined ? undefined : readOnce(io.store);
    tenantOf(apartmentId, tenantId, read)
      .then(async (result) => {
        if (io === undefined || read === undefined || result.status !== 'loaded')
          return [result, undefined, undefined, undefined, []] as const;
        const leaving = result.page.situation === 'uscita' || result.page.situation === 'uscito';
        const folder = await stayFolder(io.store, apartmentId, tenantId).catch(() => undefined);
        return [
          result,
          await loadTakeover(read, query, leaving),
          await paymentsOf(apartmentId, read),
          folder,
          // Read only: the files to put in order (plan 76).
          folder === undefined ? [] : await lookAtFolder(io, folder.tenancyId).catch(() => []),
        ] as const;
      })
      .then(
        ([result, takeover, payments, folder, unknown]) =>
          draw(
            result.status === 'loaded'
              ? {
                  kind: 'ready',
                  page: result.page,
                  reminder: { copy: copyText, toast },
                  ...(payments === undefined ? {} : { payments }),
                  ...(io === undefined
                    ? {}
                    : { onEdit: () => editTenant(outlet, apartmentId, tenantId) }),
                  ...(io === undefined ? { folder: demoFolder(toast) } : {}),
                  ...(io === undefined || folder === undefined
                    ? {}
                    : {
                        folder: {
                          ...(folder.path === undefined ? {} : { path: folder.path }),
                          ...(folder.ownersPath === undefined
                            ? {}
                            : { ownersPath: folder.ownersPath }),
                          forms: folder.forms,
                          ...(folder.unreachable === true ? { unreachable: true } : {}),
                          markSigned: (kind, on) =>
                            markSigned(
                              io,
                              folder.tenancyId,
                              kind,
                              on ? (now().today as ISODate) : null,
                            ),
                          files: fileFixActions(io, folder.tenancyId, unknown),
                          make: () => ensureTenantFolder(io, folder.tenancyId),
                          prepare: () => {
                            moduleToOpen = {
                              apartmentId,
                              kind: folder.takeover ? 'subentro' : 'conferma-cauzione',
                              tenancyId: folder.tenancyId,
                            };
                            location.hash = routeHash({
                              page: 'appartamento',
                              apartmentId,
                              tab: 'moduli',
                            });
                          },
                          toast,
                          reload: () => load(),
                        },
                      }),
                  ...(io === undefined || takeover === undefined
                    ? {}
                    : {
                        takeover: {
                          data: takeover,
                          actions: {
                            register: (form) =>
                              registerTakeover(io, form).then((out) =>
                                withFolders(io, out, apartmentId),
                              ),
                            check: (form) => takeoverCheck(io, form),
                            statement: (extraCharges) =>
                              depositStatement(io.store, { ...query, extraCharges }),
                            keepDeposit: (on) => keepDepositOn(io, query, on),
                            today: query.today,
                            toast,
                            reload: () => load(),
                          },
                        },
                      }),
                }
              : result.status === 'missing'
                ? { kind: 'missing', apartmentId }
                : { kind: 'error', reason: result.status, onRetry: retry, ...where },
          ),
        () => draw({ kind: 'error', reason: 'failed', onRetry: retry, ...where }),
      );
  };

  // «Inquilini»: the period chosen stays while Robin is open.
  const tenantsPeriod = new Map<string, string>();
  // «Condominio»: the fiscal year chosen stays while Robin is open.
  const condoYear = new Map<string, string>();
  let condoTurn = 0;
  /**
   * `focus`: where the keyboard goes once drawn; «Fornitori» (R565) and the card «Amministratore»
   * redraw in place.
   */
  const showCondo = (
    outlet: HTMLElement,
    apartmentId: string,
    focus?: 'year' | 'suppliers' | 'manager',
  ): void => {
    const mine = (condoTurn += 1);
    const draw = (state: CondoState): void => {
      if (mine === condoTurn && outlet.isConnected) renderCondo(outlet, state);
    };
    if (focus === undefined || focus === 'year') renderCondo(outlet, { kind: 'loading' });
    const retry = (): void => showCondo(outlet, apartmentId);
    const io = settlementIo;
    const none = (): Promise<ActionOutcome> => Promise.resolve({ ok: false, text: DEV_ONLY });
    condo(apartmentId, condoYear.get(apartmentId)).then(
      (result) => {
        if (result.status === 'missing') draw({ kind: 'missing' });
        else if (result.status !== 'loaded') {
          draw({ kind: 'error', reason: result.status, onRetry: retry });
        } else {
          draw({
            kind: 'ready',
            view: result.view,
            ...(focus === undefined ? {} : { focus }),
            // R565: as «Impostazioni», no write offered while the folder is read-only.
            writable: reasons.length === 0 && !assessFailed,
            avatarOf,
            actions: {
              addDocument: io === undefined ? none : (input) => addCondoDocument(io, input),
              addRate: io === undefined ? none : (input) => addCondoRate(io, input),
              autoRegister: io === undefined ? none : (id, on) => setAutoRegister(io, id, on),
              saveSupplier: io === undefined ? none : (input) => saveSupplier(io, input),
              removeSupplier: io === undefined ? none : (id) => removeSupplier(io, id),
              saveAdministrator: io === undefined ? none : (input) => saveAdministrator(io, input),
              removeAdministrator: io === undefined ? none : (id) => removeAdministrator(io, id),
              toast,
              reload: (esercizio) => {
                if (esercizio !== undefined) condoYear.set(apartmentId, esercizio);
                showCondo(outlet, apartmentId, 'year');
              },
              refresh: (place) => showCondo(outlet, apartmentId, place ?? 'suppliers'),
            },
          });
        }
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  let excelTurn = 0;
  // The period is the one of «Conguaglio», and the other way round.
  const showExcel = (outlet: HTMLElement, apartmentId: string, focusPeriod = false): void => {
    const mine = (excelTurn += 1);
    const draw = (state: ExcelState): void => {
      if (mine === excelTurn && outlet.isConnected) renderExcel(outlet, state);
    };
    renderExcel(outlet, { kind: 'loading' });
    const retry = (): void => showExcel(outlet, apartmentId);
    const io = settlementIo;
    excel(apartmentId, settlementPeriod.get(apartmentId)).then(
      (result) => {
        if (result.status === 'loaded') {
          const { view } = result;
          settlementPeriod.set(apartmentId, view.label);
          draw({
            kind: 'ready',
            view,
            focusPeriod,
            actions: {
              write: (owners) =>
                io === undefined
                  ? Promise.resolve({ ok: false, text: DEV_ONLY })
                  : writeExcel(io, {
                      apartmentId,
                      periodLabel: view.label,
                      owners,
                      today: now().today as ISODate,
                    }),
              // «Apri» (plan 79): inside the app only.
              ...(opener === undefined ? {} : { open: (path: string) => openAt(path)?.() }),
              period: (label) => {
                settlementPeriod.set(apartmentId, label);
                showExcel(outlet, apartmentId, true);
              },
              toast,
              // Never over the tab the person went to meanwhile.
              reload: () => {
                if (outlet.isConnected) showExcel(outlet, apartmentId, true);
              },
            },
          });
        } else if (
          result.status === 'missing' ||
          result.status === 'no-period' ||
          result.status === 'not-computable'
        ) {
          draw({ kind: result.status });
        } else draw({ kind: 'error', reason: result.status, onRetry: retry });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Prepara il modulo» on the page of a tenant: the form to open when «Moduli» is drawn (R494).
  let moduleToOpen: { apartmentId: string; kind: ModuleKind; tenancyId: string } | undefined;
  let modulesTurn = 0;
  const showModules = (outlet: HTMLElement, apartmentId: string, focus?: ModuleKind): void => {
    const mine = (modulesTurn += 1);
    const open = moduleToOpen?.apartmentId === apartmentId ? moduleToOpen : undefined;
    moduleToOpen = undefined;
    const draw = (state: ModulesState): void => {
      if (mine === modulesTurn && outlet.isConnected) renderModules(outlet, state);
    };
    renderModules(outlet, { kind: 'loading' });
    const retry = (): void => showModules(outlet, apartmentId);
    const io = settlementIo;
    const today = (): ISODate => now().today as ISODate;
    const none = { ok: false, text: DEV_ONLY } as const;
    modules(apartmentId).then(
      (result) => {
        if (result.status === 'missing') draw({ kind: 'missing' });
        else if (result.status !== 'loaded') {
          draw({ kind: 'error', reason: result.status, onRetry: retry });
        } else {
          draw({
            kind: 'ready',
            view: result.view,
            ...(focus === undefined ? {} : { focus }),
            ...(open === undefined ? {} : { open: { kind: open.kind, tenancyId: open.tenancyId } }),
            actions: {
              templates: () => (io === undefined ? Promise.resolve([]) : moduleTemplates(io.store)),
              needs: (choice) =>
                io === undefined ? Promise.resolve(none) : moduleNeeds(io.store, choice, today()),
              create: (choice, values) =>
                io === undefined
                  ? Promise.resolve(none)
                  : createModule(io, choice, values, today()),
              toast,
              reload: (kind) => showModules(outlet, apartmentId, kind),
              ...(io === undefined || opener === undefined || reasons.length > 0 || assessFailed
                ? {}
                : {
                    importTemplates: importTemplatesInto(io, () =>
                      showModules(outlet, apartmentId),
                    ),
                  }),
            },
          });
        }
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  let historyTurn = 0;
  const showHistory = (outlet: HTMLElement, apartmentId: string): void => {
    const mine = (historyTurn += 1);
    const draw = (state: HistoryState): void => {
      if (mine === historyTurn && outlet.isConnected) renderHistory(outlet, state);
    };
    renderHistory(outlet, { kind: 'loading' });
    const retry = (): void => showHistory(outlet, apartmentId);
    // The bills outside every period (plan 87, addendum): with a folder; none if unreadable.
    const io = settlementIo;
    const outsideBills =
      io === undefined ? Promise.resolve([]) : outOfPeriods(io.store, apartmentId).catch(() => []);
    // Plan 95: the annualità imported from the old Excel; none if unreadable.
    const pastRows =
      io === undefined
        ? Promise.resolve([])
        : import('./past-import-data')
            .then((data) => data.loadPastRows(io.store, apartmentId))
            .catch(() => []);
    // «Importa annualità conclusa»: inside the app only, where the dialog and Python are; not
    // offered while the folder is read-only (as «Importa da un’altra cartella»).
    const writer = statementIo;
    const importPast =
      writer === undefined || reasons.length > 0 || assessFailed
        ? undefined
        : (slot: HTMLElement, opener: HTMLButtonElement): void => {
            opener.disabled = true;
            void Promise.all([
              import('./statement-reader-tauri'),
              import('./past-import'),
              import('./past-import-data'),
            ]).then(
              async ([reader, view, data]) => {
                const picked = await reader.pickOldWorkbook();
                opener.disabled = false;
                if (picked === null || !slot.isConnected) return;
                if (picked === undefined) {
                  toast(TEXT.unreadableFile);
                  return;
                }
                const file = data.readPastFile(picked.name, picked.table);
                if (file === undefined) {
                  toast(TEXT.noRegister);
                  return;
                }
                const panel = view.pastImportPanel(
                  file,
                  {
                    run: (choice) => data.importPastFile(writer, apartmentId, file, choice),
                    toast,
                    reload: retry,
                  },
                  () => {
                    slot.replaceChildren();
                    opener.focus();
                  },
                );
                slot.replaceChildren(panel);
                panel.querySelector<HTMLElement>('h2')?.focus();
              },
              () => {
                opener.disabled = false;
                toast(TEXT.folderUnread);
              },
            );
          };
    const extra = importPast === undefined ? {} : { importPast };
    const history = setupStore === undefined ? undefined : readOnce(setupStore);
    Promise.all([
      // All the periods of the history from one reading of the folder (read-cache.ts).
      loadHistory((label) => settlement(apartmentId, label, history), now().today),
      outsideBills,
      pastRows,
    ]).then(
      ([result, outside, past]) => {
        // Plan 88: «Documento» and «Collega il PDF» of a bill opened, inside the app only.
        const by = opener;
        const files =
          io === undefined || by === undefined
            ? {}
            : {
                openDocument: (document: FiledDocument) => opened(by.openFiled(io.store, document)),
                link: pickAndLink(
                  { link: (billId, pdf) => linkPdf(io, billId, pdf), toast, reload: retry },
                  () => import('./pdf-pick-tauri').then((picker) => picker.pickPdf()),
                ),
              };
        const ready = {
          apartmentId,
          outOfPeriods: outside,
          past,
          // Plan 96: the list of a period as Bollette reads it, when its row is opened.
          bills: (label: string) => bills(apartmentId, label),
          ...files,
          ...extra,
        };
        if (result.status === 'loaded') {
          draw({ kind: 'ready', rows: result.rows, ...ready });
        } else if (result.status === 'not-computable') {
          draw({ kind: 'not-computable', past, ...extra });
        } else if (result.status === 'missing') {
          draw({ kind: 'missing' });
        } else if (result.status === 'no-period') {
          draw({ kind: 'ready', rows: [], ...ready });
        } else draw({ kind: 'error', reason: result.status, onRetry: retry });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // The open panel of `openOver`, the outlet of its tab and what it opens under.
  let over: { panel: HTMLElement; outlet: HTMLElement; under: string | undefined } | undefined;
  /**
   * Puts the open panel right after what holds its opener (VISUAL-9), or over the tab while that
   * is not drawn. Called again after each drawing of the tab, which empties the outlet.
   */
  const placeOver = (): void => {
    if (over === undefined) return;
    const { panel, outlet, under } = over;
    if (!outlet.isConnected) {
      // Another page, or the frame drawn again after a save: the panel went with it.
      over = undefined;
      return;
    }
    const anchor = under === undefined ? null : outlet.querySelector(under);
    // Not moved when already there: a move takes the focus away from a field inside it.
    if (anchor === null) {
      if (outlet.previousElementSibling !== panel) outlet.before(panel);
    } else if (anchor.nextElementSibling !== panel) anchor.after(panel);
  };
  /**
   * «Modifica», «Aggiungi inquilino» and «Nuovo contratto» (plan 69): one panel at a time, read
   * from the folder when opened. `under`: what holds its opener inside the outlet (a selector), and
   * the panel opens right after it; without one (an opener above the outlet) over the screen of
   * the tab. Nothing without a folder to write to.
   */
  const openOver = <T>(
    outlet: HTMLElement,
    under: string | undefined,
    read: (store: SettlementIo['store']) => Promise<T | undefined>,
    make: (choices: T, io: SettlementIo, close: () => void) => HTMLElement,
    gone = TEXT.apartmentGone,
    unread = TEXT.apartmentUnread,
  ): void => {
    const io = settlementIo;
    if (io === undefined) return;
    // R605: the panel counts as open from the click (`panelOpen`), so a reading that ends while
    // its choices are read does not draw the page again and lose the click.
    const pending = el('span', 'over-pending');
    pending.hidden = true;
    outlet.before(pending);
    read(io.store).then(
      (choices) => {
        pending.remove();
        if (!outlet.isConnected) return;
        if (choices === undefined) {
          toast(gone);
          return;
        }
        document.querySelector('.over-panel')?.remove();
        // Forgotten at once: if `make` throws, a later drawing must not put the old panel back.
        over = undefined;
        const back = document.activeElement;
        const panel = make(choices, io, () => {
          // Closed for good: a later drawing of the tab does not put it back.
          if (over?.panel === panel) over = undefined;
          panel.remove();
          if (back instanceof HTMLElement && back.isConnected) back.focus();
        });
        panel.classList.add('over-panel');
        over = { panel, outlet, under };
        placeOver();
        panel.querySelector<HTMLElement>('h2')?.focus();
      },
      () => {
        pending.remove();
        toast(unread);
      },
    );
  };
  const editApartment = (outlet: HTMLElement, apartmentId: string): void =>
    openOver(
      outlet,
      // The pencil is in the head of the page, above the outlet.
      undefined,
      (store) => editChoices(store, apartmentId),
      (choices, io, close) =>
        apartmentEditPanel(
          choices,
          {
            ...apartmentEditActions(io, apartmentId),
            toast,
            reload: () => load(),
          },
          close,
        ),
    );
  const newContract = (outlet: HTMLElement, apartmentId: string): void =>
    openOver(
      outlet,
      ':scope > .settlement-bar',
      (store) => editChoices(store, apartmentId),
      (choices, io, close) =>
        contractNewPanel(
          choices,
          {
            // R552 review: who stays gets the folder of the new stay, as «Aggiungi inquilino».
            add: (input) =>
              addContract(io, apartmentId, input).then((out) => withFolders(io, out, apartmentId)),
            check: (input) => contractNewCheck(io, apartmentId, input),
            toast,
            reload: () => load(),
          },
          close,
        ),
    );
  const addTenantTo = (outlet: HTMLElement, apartmentId: string): void =>
    openOver(
      outlet,
      ':scope > .settlement-bar',
      (store) => editChoices(store, apartmentId),
      (choices, io, close) =>
        tenantAddPanel(
          { people: choices.people, rooms: choices.apartment.rooms, busyRooms: choices.busyRooms },
          {
            add: (stay) =>
              addTenant(io, apartmentId, stay).then((out) => withFolders(io, out, apartmentId)),
            check: (stay) => addTenantCheck(io, apartmentId, stay),
            toast,
            reload: () => load(),
          },
          close,
        ),
    );
  const editTenant = (outlet: HTMLElement, apartmentId: string, tenantId: string): void =>
    openOver(
      outlet,
      // The page of a tenant is not drawn again in place once shown: no `placeOver` there.
      ':scope > .tenant-head',
      (store) => tenantEditChoices(store, apartmentId, tenantId),
      (choices, io, close) =>
        tenantEditPanel(
          choices,
          {
            save: (input) => saveTenantEdit(io, apartmentId, tenantId, input),
            check: (input) => tenantEditCheck(io, apartmentId, tenantId, input),
            toast,
            reload: () => load(),
          },
          close,
        ),
      TEXT.tenantGone,
      TEXT.tenantUnread,
    );

  let tenantsTurn = 0;
  const showTenants = (outlet: HTMLElement, apartmentId: string, focusPeriod = false): void => {
    const mine = (tenantsTurn += 1);
    const draw = (state: TenantsState): void => {
      if (mine !== tenantsTurn || !outlet.isConnected) return;
      renderTenants(outlet, state);
      placeOver();
    };
    renderTenants(outlet, { kind: 'loading' });
    // At once, not when the list is read: a panel out of the page does not hold a reading (R605).
    placeOver();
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
        const ready: TenantsState = {
          kind: 'ready',
          view: result.view,
          periods: result.periods,
          apartmentId,
          focusPeriod,
          ...(settlementIo === undefined ? {} : { onAdd: () => addTenantTo(outlet, apartmentId) }),
          ...(settlementIo === undefined
            ? {}
            : { onNewContract: () => newContract(outlet, apartmentId) }),
          onPeriod: (label) => {
            tenantsPeriod.set(apartmentId, label);
            showTenants(outlet, apartmentId, true);
          },
        };
        draw(ready);
        // The receipts are read after the list is drawn: the box comes when they are there.
        const io = settlementIo;
        const lines =
          io === undefined
            ? Promise.resolve(DEMO_REGISTRATION)
            : registrationLines(io, fileText, apartmentId, result.view);
        lines.then(
          (found) => {
            // Put into the list as drawn, not drawn again: the focus and the scroll stay.
            if (mine !== tenantsTurn) return;
            addRegistration(outlet, {
              lines: found,
              save: (id, reg) =>
                io === undefined
                  ? Promise.resolve({ ok: false, text: DEV_ONLY })
                  : saveRegistration(io, id, reg),
              toast,
              reload: () => showTenants(outlet, apartmentId),
            });
          },
          // Without the receipts the list stays as it is.
          () => undefined,
        );
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Scadenze e pagamenti»: read again each time the page is shown.
  let payablesTurn = 0;
  // Kept while Robin is open: a write reads the page again, the filters stay (plan 44).
  let payablesView: PayablesView | undefined;
  // After a write the page is drawn again: the keyboard goes back to its title.
  let payablesFocus = false;
  const showPayables = (outlet: HTMLElement): void => {
    const mine = (payablesTurn += 1);
    const draw = (state: PayablesState): void => {
      if (mine === payablesTurn && outlet.isConnected) renderPayables(outlet, state);
    };
    renderPayables(outlet, { kind: 'loading' });
    const retry = (): void => showPayables(outlet);
    const io = settlementIo;
    // With the fixed data nothing is written: the panels open, the save says so.
    const none = (): Promise<ActionOutcome> => Promise.resolve({ ok: false, text: DEV_ONLY });
    payables().then(
      (result) => {
        // A newer drawing is on its way: this one must not take the focus meant for it.
        if (mine !== payablesTurn) return;
        if (result.status !== 'loaded') {
          draw({ kind: 'error', reason: result.status, onRetry: retry });
          return;
        }
        // Only the last drawing of a reload takes the focus (as the movements).
        const focusTitle = payablesFocus && !loading;
        if (focusTitle) payablesFocus = false;
        draw({
          kind: 'ready',
          rows: result.rows,
          apartments: result.apartments,
          imuYears: result.imuYears,
          f24s: result.f24s,
          today: now().today as ISODate,
          ...(payablesView === undefined ? {} : { view: payablesView }),
          onView: (view) => {
            payablesView = view;
          },
          focusTitle,
          actions: {
            add: io === undefined ? none : (fields) => addPayable(io, fields),
            edit: io === undefined ? none : (id, fields) => editPayable(io, id, fields),
            amount: io === undefined ? none : (id, expected) => setPayableAmount(io, id, expected),
            paid: io === undefined ? none : (id, on, note) => markPayablePaid(io, id, on, note),
            repeat: io === undefined ? none : (id, next) => repeatPayableItem(io, id, next),
            imu: io === undefined ? none : (fields) => saveImuYear(io, fields),
            ...(io === undefined ? {} : { imuEffects: (fields) => previewImuYear(io, fields) }),
            f24: io === undefined ? none : (input) => assignF24(io, input),
            remove: io === undefined ? none : (kind, id) => removeItem(io, kind, id),
            toast,
            reload: () => {
              payablesFocus = true;
              load();
            },
          },
        });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Tasse e stime»: read again each time the page is shown. The year and the taxpayer chosen
  // stay while Robin is open.
  let taxesTurn = 0;
  let taxesYear: string | undefined;
  let taxesTaxpayer: string | undefined;
  // After a write the page is drawn again: the keyboard goes back to its title.
  let taxesFocus = false;
  const showTaxes = (outlet: HTMLElement, focusYear = false): void => {
    const mine = (taxesTurn += 1);
    const io = settlementIo;
    // With the fixed data nothing is written: the panels open, the save says so.
    const none = (): Promise<ActionOutcome> => Promise.resolve({ ok: false, text: DEV_ONLY });
    const draw = (state: TaxesState): void => {
      if (mine === taxesTurn && outlet.isConnected) renderTaxes(outlet, state);
    };
    renderTaxes(outlet, { kind: 'loading' });
    const retry = (): void => showTaxes(outlet);
    taxes(taxesYear).then(
      (result) => {
        if (result.status !== 'loaded') {
          draw({ kind: 'error', reason: result.status, onRetry: retry });
          return;
        }
        const { year } = result;
        const apartmentNames = new Map(
          result.tables.flatMap((t) => t.apartments.map((a) => [a.id, a.name] as const)),
        );
        // Only the last drawing of a reload takes the focus (as the payables).
        const focusTitle = taxesFocus && !loading && mine === taxesTurn;
        if (focusTitle) taxesFocus = false;
        draw({
          kind: 'ready',
          year,
          thisYear: result.thisYear,
          years: result.years,
          tables: result.tables,
          focusTitle,
          actions:
            io === undefined
              ? {
                  estimate: none,
                  copy: none,
                  confirm: none,
                  assign: none,
                  unassign: none,
                  exportFile: none,
                  toast,
                  reload: load,
                }
              : {
                  ...taxActions(io, year),
                  assign: (debit, parts, more) =>
                    assignTaxParts(io, {
                      transactionId: debit.transactionId,
                      parts,
                      ...more,
                      amount: debit.amount,
                      imu: debit.imu,
                    }),
                  unassign: (debit) => removeItem(io, 'taxPayment', `taxp-${debit.transactionId}`),
                  reassign: {
                    preview: (debit, apartmentId) =>
                      previewReassign(io, {
                        transactionId: debit.transactionId,
                        apartmentId,
                        names: apartmentNames,
                      }),
                    run: (debit, apartmentId) =>
                      reassignF24Debit(io, {
                        transactionId: debit.transactionId,
                        apartmentId,
                        names: apartmentNames,
                      }),
                  },
                  exportFile: () => exportTaxes(io, { year, today: now().today as ISODate }),
                  toast,
                  reload: () => {
                    taxesFocus = true;
                    load();
                  },
                },
          ...(taxesTaxpayer === undefined ? {} : { taxpayer: taxesTaxpayer }),
          onTaxpayer: (taxpayer) => {
            taxesTaxpayer = taxpayer;
          },
          onYear: (year) => {
            taxesYear = year;
            showTaxes(outlet, true);
          },
          focusYear,
        });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: retry }),
    );
  };

  // «Saldo tra conti»: read again each time the page is shown.
  let balancesTurn = 0;
  // After a write the page is drawn again: the keyboard goes back to its title.
  let balancesFocus = false;
  const showBalances = (outlet: HTMLElement): void => {
    const mine = (balancesTurn += 1);
    const draw = (state: BalancesState): void => {
      if (mine === balancesTurn && outlet.isConnected) renderBalances(outlet, state);
    };
    renderBalances(outlet, { kind: 'loading' });
    const io = settlementIo;
    const by = opener;
    balances().then(
      (result) => {
        // A newer drawing is on its way: this one must not take the focus meant for it.
        if (mine !== balancesTurn) return;
        if (result.status !== 'loaded') {
          draw({ kind: 'error', reason: result.status, onRetry: () => showBalances(outlet) });
          return;
        }
        // Only the last drawing of a reload takes the focus (as the payables).
        const focusTitle = balancesFocus && !loading;
        if (focusTitle) balancesFocus = false;
        draw({
          kind: 'ready',
          cards: result.cards,
          accounts: result.accounts,
          pending: result.pending,
          today: now().today as ISODate,
          focusTitle,
          actions: {
            // «Documento» (plan 79): inside the app only.
            ...(io === undefined || by === undefined
              ? {}
              : {
                  open: (document: FiledDocument) => opened(by.openFiled(io.store, document)),
                }),
            // With the fixed data nothing is written: the panel opens, the save says so.
            repay:
              io === undefined
                ? () => Promise.resolve({ ok: false, text: DEV_ONLY })
                : (fields) => recordRepayment(io, fields),
            toast,
            reload: () => {
              balancesFocus = true;
              load();
            },
          },
        });
      },
      () => draw({ kind: 'error', reason: 'failed', onRetry: () => showBalances(outlet) }),
    );
  };

  // «Da rivedere · Movimenti»: read again each time the page is shown.
  let movementsTurn = 0;
  // After a confirmation the page is drawn again: the keyboard goes back to its title.
  let movementsFocus = false;
  // While the person stays on the page, a new drawing (after a confirmation, or the folder read
  // again) keeps the list on screen and the view where it was, until the new list is read.
  let movementsShown: HTMLElement | undefined;
  let movementsScroll = 0;
  const showMovements = (outlet: HTMLElement, movement?: string): void => {
    const mine = (movementsTurn += 1);
    // «Da rivedere» is this page too (review M1).
    if (inboxStale) void rescan(true);
    const kept = movementsShown !== undefined;
    const content = movementsShown ?? el('div', 'page');
    movementsShown = content;
    const heading = el('h1', '', pageTitle('da-rivedere'));
    heading.tabIndex = -1;
    // The same height as the head of «Documenti»: the tabs do not jump from one to the other.
    const head = movementsHead(heading);
    // R606 (F): the chip of what waits is on the tab; while the list is read again, the count of
    // before.
    const tabs = reviewTabs('movimenti');
    const counted = (rows: readonly unknown[]): void => {
      listed.movimenti = rows.length;
      setTabCount(tabs, 'movimenti', rows.length);
    };
    const slot = el('div', 'payables-slot');
    const names = el('div', 'names-fill');
    const statements = statementIo;
    if (statements !== undefined) {
      const open = el('button', 'btn btn-primary', TEXT.importStatement);
      open.type = 'button';
      open.addEventListener('click', () => {
        if (slot.childElementCount > 0) return;
        open.disabled = true;
        void Promise.all([import('./statement-import'), import('./statement-import-data')]).then(
          async ([view, data]) => {
            const reader = await import('./statement-reader-tauri');
            let file: StatementFile | undefined;
            const apartments = await data.importChoices(statements.store);
            open.disabled = false;
            if (!open.isConnected || slot.childElementCount > 0) return;
            const panel = view.statementImportPanel(
              apartments,
              {
                // Plan 94: read at once, the path never reaches the window; the panel gets the name.
                pick: async () => {
                  const read = await reader.pickStatementFile();
                  // Not read: said at once, and nothing shown as picked (re-review m3).
                  if (read === undefined) toast(TEXT.unreadableFile);
                  if (read === null || read === undefined) return null;
                  file = read;
                  return read.name;
                },
                run: async (_name, newAccount) => {
                  return file === undefined
                    ? { ok: false, text: TEXT.unreadableFile }
                    : data.importStatementFile(statements, file, newAccount);
                },
                toast,
                reload: () => {
                  movementsFocus = true;
                  load();
                },
              },
              () => {
                slot.replaceChildren();
                open.focus();
              },
            );
            slot.replaceChildren(panel);
            panel.querySelector<HTMLElement>('h2')?.focus();
          },
          () => {
            open.disabled = false;
            toast(TEXT.folderUnread);
          },
        );
      });
      head.append(open);
      // R492: the movements imported before Robin read the payer get it, when the person asks.
      void import('./statement-import-data').then(async (data) => {
        const count = await data.namesToFill(statements.store).catch(() => 0);
        if (count === 0 || mine !== movementsTurn || !names.isConnected) return;
        const read = el('button', 'btn btn-secondary', TEXT.readNames);
        read.type = 'button';
        read.addEventListener('click', () => {
          read.disabled = true;
          // No row is confirmed while the names are written: it would write the same movements.
          content.inert = true;
          void data
            .fillNames(statements)
            .catch((error: unknown) => ({ text: readOnlyText(error) ?? TEXT.namesUnread }))
            .then((outcome) => {
              toast(outcome.text, 'undo' in outcome ? outcome.undo : undefined);
              movementsFocus = true;
              load();
            });
        });
        names.replaceChildren(el('p', 'muted', TEXT.namesToRead(count)), read);
      });
    }
    // R518 (review I4): the excluded movement Cerca opened, above the list.
    const excluded = el('div', 'excluded-slot');
    const shownIo = movementsIo;
    if (movement !== undefined && shownIo !== undefined) {
      void import('./movements-data').then(async (data) => {
        const view = await data.excludedMovement(shownIo, movement).catch(() => undefined);
        if (mine !== movementsTurn || !excluded.isConnected) return;
        if (view === undefined) {
          excluded.replaceChildren(el('p', 'muted', TEXT.notExcluded));
          return;
        }
        excluded.replaceChildren(
          excludedCard(view, (operationId) => {
            void undo(operationId).then(
              (said) => {
                toast(undoText(said));
                if (undoWrote(said)) {
                  location.hash = routeHash({ page: 'movimenti' });
                  load();
                }
              },
              (error: unknown) => toast(readOnlyText(error) ?? TEXT.notUndone),
            );
          }),
        );
      });
    }
    outlet.replaceChildren(head, ...warningsShown(), names, slot, excluded, tabs, content);
    if (!kept) content.append(...skeleton('table', TEXT.loadingMovements));
    // The old list cannot be used while the new one is read: its rows may be confirmed already.
    content.inert = kept;
    const scroller = content.closest('.shell-content');
    if (scroller !== null) {
      if (kept) scroller.scrollTop = movementsScroll;
      scroller.addEventListener(
        'scroll',
        () => {
          // While the list is read again the view may shrink for a moment: that is not the person.
          if (movementsShown === content && !content.inert) movementsScroll = scroller.scrollTop;
        },
        { passive: true },
      );
    }
    const io = movementsIo;
    if (io === undefined) {
      // The answers of the page are said in the browser too, as inside the app.
      const demo = demoMovements();
      counted(demo.rows);
      renderMovements(content, { ...demo, toast, onDone: () => load() });
      return;
    }
    void import('./movements-data').then(async (m) => {
      const page = await m.loadMovementsPage(io).catch((): 'failed' => 'failed');
      if (mine !== movementsTurn || !content.isConnected) return;
      content.inert = false;
      // Only the last drawing of a reload takes the focus (as `afterAction`).
      if (movementsFocus && !loading) {
        movementsFocus = false;
        heading.focus({ preventScroll: kept });
      }
      if (page === 'refused') {
        counted([]);
        content.replaceChildren(el('p', 'banner-error', TEXT.movementsRefused));
        return;
      }
      if (page === 'failed') {
        // As the other pages: what happened, and «Riprova».
        counted([]);
        const failed = failure({ kind: 'error', reason: 'failed', onRetry: () => load() });
        // Choice 4 (R603): «Importa estratto conto» is the one primary of the page.
        if (statementIo !== undefined) {
          failed.querySelector('.btn-primary')?.classList.replace('btn-primary', 'btn-secondary');
        }
        content.replaceChildren(failed);
        return;
      }
      const core = await import('@bollette/core');
      // The rows an import set aside wait for a person too (audit BANK-1).
      counted([...page.rows, ...page.setAside]);
      renderMovements(content, {
        ...page,
        monthsFor: (row, tenantId) => m.monthsFor(io, row, tenantId),
        partsOf: (months, chosen, amount) => core.rentParts(months, chosen, amount),
        onConfirmMonths: (row, choice) => m.confirmMonths(io, row, choice),
        onConfirmBill: (row) => m.confirmBill(io, row),
        onRejectBill: (row) => m.rejectBill(io, row),
        onConfirmTransfer: (row, choice) => m.confirmGiro(io, row, choice),
        onConfirmExpense: (row, choice) => m.confirmExpense(io, row, choice),
        onConfirmTenant: (row, choice) => m.confirmTenantPayment(io, row, choice),
        onExclude: (ids, reason, wrote) => m.excludeAll(io, ids, reason, wrote),
        onDecide: (row, decision) => m.decideSetAside(io, row, decision),
        toast,
        onDone: () => {
          movementsFocus = true;
          load();
        },
      });
      if (kept && scroller !== null) scroller.scrollTop = movementsScroll;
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
    if (inboxStale) void rescan(true);
    // The tabs already there while it reads, as in «Movimenti»: nothing moves when it arrives.
    outlet.replaceChildren(
      el('h1', '', pageTitle('da-rivedere')),
      reviewTabs('documenti'),
      ...skeleton('document', TEXT.loadingDocuments),
    );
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
            ...(registerTrusted === undefined ? {} : { onRegisterTrusted: registerTrusted }),
            // «Apri il PDF» (R569): inside the app only, as «Apri» elsewhere (plan 79).
            ...(opener === undefined ? {} : { onOpenPdf: (path: string) => openAt(path)?.() }),
            // R565: as «Impostazioni», no write offered while the folder is read-only.
            writable: reasons.length === 0 && !assessFailed,
            ...(inboxEmpty === undefined
              ? {}
              : {
                  rescan: { run: rescan, busy: rescanning || readsUnderWay > 0, empty: emptyNow },
                }),
            toast,
            onWarn: (lines) => warn(lines),
            onDone: () => {
              // The data again (counter, Home), and with them this page: its drawings move the
              // keyboard to the document shown until the data have arrived.
              afterAction = true;
              load();
            },
          });
          // The tabs under the heading of the page (Figma 03).
          outlet
            .querySelector('.page-head')
            ?.after(...warningsShown(), reviewTabs('documenti', docs.length));
        };
        draw(Math.min(reviewIndex, Math.max(docs.length - 1, 0)), afterAction);
        checkInbox();
        if (!loading) afterAction = false;
      },
      () => {
        // A newer reading is on its way: it draws, not this one.
        if (mine !== reviewTurn) return;
        if (!loading) afterAction = false;
        // The tabs stay, as while it reads; said aloud, with a way to try again.
        const line = el('p', 'banner-error', TEXT.documentsUnread);
        line.setAttribute('role', 'alert');
        const retry = button(HOME.retry, () => {
          // The button goes with the page: the keyboard lands on what is read next.
          afterAction = true;
          showReview(outlet);
        });
        retry.classList.add('btn-small');
        outlet.replaceChildren(
          el('h1', '', pageTitle('da-rivedere')),
          reviewTabs('documenti'),
          line,
          retry,
        );
      },
    );
  };

  // Kept over the redraws of an undo, until another page.
  let logShown = OPERATIONS_STEP;
  // The filter of the history (R560): kept for the session.
  let logFilter: LogFilter = NO_FILTER;
  // «Guida» (R528): the pages of docs/wiki, loaded the first time the guide is opened.
  const showGuide = (outlet: HTMLElement, slug: string | undefined): void => {
    outlet.replaceChildren(
      el('h1', '', pageTitle('guida')),
      ...skeleton('text', TEXT.loadingGuide),
    );
    const hash = location.hash;
    guidePages().then(
      (pages) => {
        // Another page opened meanwhile: this one is not drawn over it.
        if (location.hash === hash) renderGuide(outlet, slug, pages);
      },
      () => {
        if (location.hash === hash) {
          outlet.replaceChildren(
            el('h1', '', pageTitle('guida')),
            el('p', 'muted', TEXT.guideUnread),
          );
        }
      },
    );
  };
  // «Cronologia»: the journal, read each time the page is shown.
  const showNotifications = (outlet: HTMLElement): void => {
    outlet.replaceChildren(
      el('h1', '', pageTitle('cronologia')),
      ...skeleton('list', TEXT.loadingLog),
    );
    const filterControls = (): Element[] => [
      ...outlet.querySelectorAll('.log-filters button, .log-filters select'),
    ];
    // The reading asked last: an older one that answers later is not drawn (two quick filters).
    let turn = 0;
    // The people last read: the «Chi» control keeps its choices when a reading fails.
    let knownPeople: { id: string; name: string }[] = [];
    // R562: the next drawing follows a choice made in the panel of «Filtra»: drawn open again.
    let filtersOpen = false;
    /** `from`: the first row added by «Mostra altre»; `control`: the filter just changed. */
    const show = (from?: number, control?: number): void => {
      const mine = (turn += 1);
      const apartments = data?.apartments.map(({ id, name }) => ({ id, name })) ?? [];
      people()
        .catch(() => undefined)
        .then((found) => {
          // A filter on an apartment or a person no longer there is dropped; one on a person
          // stays when the people could not be read.
          if (!['', '-', ...apartments.map((a) => a.id)].includes(logFilter.apartment)) {
            logFilter = { ...logFilter, apartment: '' };
          }
          if (
            found !== undefined &&
            !['', 'auto', ...found.map((u) => u.id)].includes(logFilter.who)
          ) {
            logFilter = { ...logFilter, who: '' };
          }
          if (found !== undefined) knownPeople = found;
          const users = knownPeople;
          // One more than shown, to know whether there are others.
          return operations(logShown + 1, logFilter).then((list) => ({
            list,
            users,
          }));
        })
        .then(
          ({ list, users }) => {
            if (mine !== turn) return;
            const open = filtersOpen;
            filtersOpen = false;
            renderNotifications(outlet, {
              operations: list.slice(0, logShown),
              today: now().today,
              filter: logFilter,
              filtersOpen: open,
              onFilter: (next, inPanel) => {
                filtersOpen = inPanel === true;
                logFilter = next;
                logShown = OPERATIONS_STEP;
                show(undefined, filterControls().indexOf(document.activeElement as Element));
              },
              choices: { apartments, people: users },
              avatarOf,
              ...(checkSelection === undefined ? {} : { onCheck: checkSelection }),
              onUndo: (id) =>
                undo(id).then((result) => {
                  if (undoWrote(result)) load();
                  return result;
                }),
              toast,
              ...(purpose === undefined
                ? {}
                : {
                    onPurpose: (id: string, to: TransferPurpose) =>
                      purpose(id, to).then((result) => {
                        if (result.ok) load();
                        return result;
                      }),
                  }),
              ...(list.length <= logShown
                ? {}
                : {
                    onMore: () => {
                      logShown += OPERATIONS_STEP;
                      show(logShown - OPERATIONS_STEP);
                    },
                  }),
              conguaglioHref: (apartmentId, label) =>
                routeHash({ page: 'appartamento', apartmentId, tab: 'conguaglio', period: label }),
            });
            // The page is drawn again: the keyboard stays on the filter it changed; after the «×»
            // of a chip, that is gone, on «Filtra» (R562).
            if (control !== undefined)
              (
                (filterControls()[control] as HTMLElement | undefined) ??
                outlet.querySelector<HTMLElement>('.log-filter-open')
              )?.focus();
            if (from === undefined) return;
            // The keyboard goes on from the first row added.
            const row = outlet.querySelectorAll<HTMLElement>('.log-row')[from];
            if (row === undefined) return;
            row.tabIndex = -1;
            row.focus();
          },
          () => {
            if (mine !== turn) return;
            filtersOpen = false;
            const more = outlet.querySelector<HTMLButtonElement>('.log-more');
            if (from !== undefined && more !== null) {
              // The list stays as it was.
              logShown = from;
              more.disabled = false;
              more.focus();
              toast(TEXT.moreUnread);
              return;
            }
            outlet.replaceChildren(
              el('h1', '', pageTitle('cronologia')),
              el('p', 'banner-error', TEXT.logUnread),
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
      : active?.closest('.group-pill select')
        ? '.group-pill select'
        : href === null
          ? undefined
          : `.sidebar a[href="${CSS.escape(href)}"]`;
    const inside = active !== null && root.contains(active);
    // The strip of the steps is the same element over every drawing: its button keeps the focus.
    const kept = active instanceof HTMLElement && strip.box.contains(active) ? active : null;
    // A change of apartment still waiting for its `hashchange` keeps its turn.
    const pending = focus;
    focus = 'none';
    const main = draw();
    if (pending === 'selector') focus = pending;
    if (inside || toContent) {
      const back =
        kept?.isConnected === true && !kept.hidden
          ? kept
          : same === undefined
            ? null
            : root.querySelector<HTMLElement>(same);
      // `main` without scrolling (it would go under the top bar); a side bar link into view.
      if (back !== null) back.focus();
      else main.focus({ preventScroll: true });
    }
  };
  // Plan 97 Task 4 (R527): the steps 2–5 of «Inizia da zero», a strip over the pages. What the
  // group has is read with the data; until then the strip is not shown.
  let setupShown: { step: SetupStep; view: SetupView } | 'done' | undefined;
  let setupFacts: SetupFacts | undefined;
  const saveStep = (step: SetupStep | 'done'): void => {
    machineSaved = machineSaved
      .then(() => updateMachineSettings(tauriSettingsBackend, { setupStep: step }))
      .catch(() => {
        // Not saved (outside the app, or the file): the step lasts until Robin closes.
      });
  };
  /** Back from «Robin è pronto» to the frame, at `hash`: a new page, as after `hashchange`. */
  const leave = (hash: string): void => {
    document.body.replaceChildren(root, toastHost);
    history.replaceState(null, '', hash);
    newPage();
    redraw(true);
  };
  /** After the 5th step: «Robin è pronto» (01d), then the Home; the Home at once if it says why. */
  const finish = (): void => {
    setupStep = 'done';
    setupShown = undefined;
    saveStep('done');
    strip.box.remove();
    const store = setupStore;
    if (store === undefined || userId === undefined) {
      leave('#/home');
      return;
    }
    // Read now: the last write (a bill) may have reloaded only its tab (final review M4); the
    // Home at once if it says why.
    readyData(store, now().today, userId).then(
      ({ summary, todo: rows }) => {
        const screen = el('div', 'shell first-run');
        const card = el('div', 'first-run-card');
        screen.append(card);
        document.body.replaceChildren(screen, toastHost);
        renderReady(card, { summary, todo: rows, onHome: () => leave('#/home'), onOpen: leave });
        card.append(presence);
        // Under 01d as under every screen of the first start.
        if (isTauri()) screen.append(updatesPanel(el('section', 'updates')));
      },
      () => leave('#/home'),
    );
  };
  /**
   * The step to show with what the group has: the ones done are passed and saved. Past the last
   * one, «Robin è pronto» opens only on a click (`byClick`, «Lo faccio dopo»); done by itself,
   * the strip says so and the page stays (review round 1, I1). The step on disk stays a number
   * until the summary is opened or the strip closed.
   */
  const settle = (byClick = false): void => {
    if (typeof setupStep !== 'number' || setupFacts === undefined) return;
    // The apartment undone during the steps (N1): back to the first of them, never «completati»
    // on an empty group. Only without a click: «Lo faccio dopo» on step 2 still ends the guide.
    if (!byClick && setupStep > 2 && setupFacts.apartments === 0) {
      setupStep = 2;
      saveStep(2);
    }
    const next = settleStep(setupStep, setupFacts);
    if (next === 'done') {
      if (byClick) finish();
      else {
        setupShown = 'done';
        strip.done();
      }
      return;
    }
    if (next.step !== setupStep) saveStep(next.step);
    setupStep = next.step;
    setupShown = next;
    strip.show(next.step, next.view, location.hash, stepRun(next.step));
  };
  // The bills step imports from the strip itself, on the Home and with one apartment to import
  // into; `importInto` reloads by itself (R602 (16)).
  const stepRun = (step: number): (() => void) | undefined => {
    if (step !== 5 || firstStart.size !== 1) return undefined;
    if (parseRoute(location.hash).page !== 'home') return undefined;
    const [only] = [...firstStart];
    return only === undefined ? undefined : importInto(only, () => undefined);
  };
  const strip = setupStrip({
    later: () => {
      if (typeof setupStep !== 'number') return;
      if (setupStep === 5) {
        finish();
        return;
      }
      setupStep = (setupStep + 1) as SetupStep;
      saveStep(setupStep);
      settle(true);
    },
    summary: finish,
    close: () => {
      setupStep = 'done';
      setupShown = undefined;
      saveStep('done');
      const inside = strip.box.contains(document.activeElement);
      strip.box.remove();
      // The keyboard goes on from the content, not from the body.
      if (inside) root.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
    },
  });
  const readSetup = (turn: number): void => {
    const store = setupStore;
    if (typeof setupStep !== 'number' || store === undefined) return;
    setupCounts(store, now().today as ISODate).then(
      (counts) => {
        if (turn !== loads) return;
        const first = data?.apartments[0]?.id;
        setupFacts = { ...counts, ...(first === undefined ? {} : { apartmentId: first }) };
        settle();
      },
      () => {
        // Not read: the step stays where it is, never moved on by a failure.
      },
    );
  };
  /** Another page: what a page kept of its last drawing goes (hashchange, back from 01d). */
  function newPage(): void {
    // The next opening of «Da rivedere» is a first opening.
    afterAction = false;
    inboxStale ||= inboxRetry;
    inboxRetry = false;
    movementsFocus = false;
    movementsShown = undefined;
    movementsScroll = 0;
    payablesFocus = false;
    balancesFocus = false;
    settingsFocus = nextSettingsFocus;
    nextSettingsFocus = undefined;
    logShown = OPERATIONS_STEP;
  }
  let loads = 0;
  // When the folder was last read whole, for the error of the Home (plan 85): this visit only.
  let lastLoaded: string | undefined;
  // Plan 94: the apartments with no bill yet (inside the app only), each offered the import.
  let firstStart = new Set<string>();
  // True while the data are being read again: the drawings of «Da rivedere» in between keep
  // the intent of the last action (see `afterAction`).
  let loading = false;
  // R605: a panel open inside the page holds what the person is typing, and a drawing of the
  // frame takes it away. So what Robin does alone (a reading that ends, the data read again
  // after it, a new version found) waits for the panel to go, by «Annulla», a save or another
  // page, and runs once then. Read from the page, never from a flag that could stay up: a
  // panel of the house (`formPanel` and the like), one over a tab, the row with a panel under it.
  // One inside something hidden (the tab of an inquilino left for another) does not count; a
  // panel over a tab still reading its choices (`over-pending`, hidden itself) does.
  const PANEL_OPEN = '.over-panel, .settle-panel, tr[aria-current="true"]';
  const panelOpen = (): boolean =>
    root.querySelector('.over-pending') !== null ||
    [...root.querySelectorAll(PANEL_OPEN)].some((panel) => panel.closest('[hidden]') === null);
  let held: { run: () => void; load: boolean } | undefined;
  const release = (): void => {
    held = undefined;
    freed.disconnect();
  };
  const freed = new MutationObserver(() => {
    if (held === undefined || panelOpen()) return;
    const { run } = held;
    release();
    run();
  });
  // The frame goes (R583): nothing is left waiting on it.
  window.addEventListener('pagehide', release, { once: true });
  /** Runs `run` now, or when no panel is open; a load waiting covers a drawing, never the reverse. */
  const whenFree = (run: () => void, isLoad = false): void => {
    if (!panelOpen()) {
      run();
      return;
    }
    if (held === undefined) {
      freed.observe(root, {
        childList: true,
        subtree: true,
        attributeFilter: ['hidden', 'aria-current'],
      });
    }
    if (held?.load !== true) held = { run, load: isLoad };
  };
  /** The data again after something the person did not ask for now. */
  const loadWhenFree = (): void => whenFree(() => load(), true);
  const load = (retry = false): void => {
    // Any reading of the data covers what was waiting (the person's own save included).
    release();
    const turn = (loads += 1);
    const failed = (reason: Extract<HomeState, { kind: 'error' }>['reason']): void => {
      home = {
        kind: 'error',
        reason,
        onRetry: () => load(true),
        ...(lastLoaded === undefined ? {} : { lastLoaded }),
        // The first start again, where a folder is chosen (plan 85): inside the app only.
        ...(onDisk ? { onOtherFolder: addGroupFolder } : {}),
        // Plan 104: the same «Cambia posizione» of the open group; a refusal is said in a toast.
        ...(onDisk && folder !== undefined
          ? {
              onMovedFolder: () =>
                void groupActions.relocate(folder).then(
                  (o) => {
                    if (o !== undefined && !o.ok) toast(o.text);
                  },
                  () => toast(NOT_SAVED),
                ),
            }
          : {}),
      };
    };
    home = { kind: 'loading' };
    // Every reading again reads the files of «Cerca» again too, when it next opens.
    filesRead = undefined;
    try {
      redraw(retry);
    } catch (error) {
      // A drawing that throws stops this load: no flag of an older load is left up.
      loading = false;
      throw error;
    }
    loading = true;
    // One reading of the folder for the whole load, each file once (read-cache.ts).
    const read = setupStore === undefined ? undefined : readOnce(setupStore);
    // Plan 94: the first start, no bill yet: the Home offers to import those of the year.
    const io = settlementIo;
    void (
      io === undefined || opener === undefined
        ? Promise.resolve(new Set<string>())
        : import('./import-pdfs-data').then((m) => m.apartmentsWithoutBills(read ?? io.store))
    )
      .catch(() => new Set<string>())
      .then((none) => {
        if (turn !== loads) return;
        const same = none.size === firstStart.size && [...none].every((id) => firstStart.has(id));
        firstStart = none;
        if (!same && parseRoute(location.hash).page === 'home') whenFree(redraw);
      });
    // Whatever the folder threw counts as unreachable; no detail is shown or logged, it may hold
    // paths.
    // A folder that cannot be assessed gets a banner that says so; the Home says what it read.
    void Promise.all([
      source(read).catch((): HomeData => ({ status: 'unreachable' })),
      assess(read).then(
        (found): ReadOnlyReason[] | undefined => found,
        () => undefined,
      ),
    ]).then(([result, found]) => {
      if (turn !== loads) return; // a newer load is on its way
      loading = false;
      reasons = found ?? [];
      assessFailed = found === undefined;
      // R565: nothing written alone while the folder is read-only (the banner says why); once it
      // is writable, at the start or after «Aggiorna i dati», the reading of the start runs once.
      if (!readStarted) {
        if (reasons.length === 0 && !assessFailed) {
          readStarted = true;
          readAtStart();
        } else if (!reviewListed) {
          reviewListed = true;
          void reviewDocs(true).catch(() => undefined);
        }
      }
      try {
        if (result.status === 'loaded') {
          home = { kind: 'ready', model: homeModel(result) };
          data = result;
          lastLoaded = new Date().toISOString();
          readSetup(turn);
        } else failed(result.status);
      } catch {
        // A mistake of the app: said as such, never as a problem of the folder.
        failed('failed');
      }
      // With a panel opened while the folder was read, drawn when it closes (R605).
      whenFree(() => {
        try {
          redraw();
        } catch {
          // If even the error screen cannot be drawn there is nothing left to show.
          failed('failed');
          try {
            redraw();
          } catch {
            // Nothing to add.
          }
        }
      });
    });
  };
  window.addEventListener('hashchange', () => {
    newPage();
    void draw();
  });
  // The PDFs of Da_smistare are read once, after the first assessment says the folder is
  // writable; then the data again; then the automatic reconciliation (after the bills, so their
  // debits can be matched). One message for both, so a toast does not cover the other.
  let scanned: string | undefined;
  // A folder that stops the reading often stops the reconciliation too: its refusal said once.
  let blocked = false;
  let readStarted = false;
  // Read-only: the documents already waiting are still read for «Da rivedere», once.
  let reviewListed = false;
  // The check of updates at start (plan 16b), once per launch (shared with the first start); in
  // parallel with the reading of Da_smistare, whose message never waits for it (R422).
  if (isTauri()) {
    void Promise.all([import('./updates'), import('./updates-tauri')])
      .then(([u, t]) => u.checkAtLaunch(tauriSettingsBackend, t.tauriUpdateBackend))
      .then((result) => {
        if (result.kind !== 'available') return;
        updateVersion = result.update.version;
        whenFree(redraw);
      })
      .catch(() => undefined);
  }
  const readAtStart = (): void => {
    const firstScan = reading(alone(scan));
    firstScan
      .then(
        (result) => {
          if (result === undefined) return;
          scanned =
            [
              inboxMessage(result),
              warn(inboxWarnings(result), inboxLeft(result), result.saidBefore),
            ]
              .join(' ')
              .trim() || undefined;
          // Files that only left Da_smistare draw nothing again: the button is told here.
          checkInbox();
          blocked = result.status === 'refused';
          const n = result.registered.length;
          if (n > 0 || result.waiting > 0 || result.status === 'refused') loadWhenFree();
        },
        () => {
          // A mistake of the app, not of the folder (no detail: it may hold paths).
          scanned = TEXT.scanFailed;
        },
      )
      .then(() =>
        reconcile().catch(() => ({
          // A mistake of the app is always said, even with the folder blocked.
          text: TEXT.reconcileFailed,
          refused: false,
        })),
      )
      .then((reconciled) => {
        // What Robin wrote alone is always said (R422).
        const message = [scanned, blocked && reconciled.refused ? undefined : reconciled.text]
          .filter((m) => m !== undefined)
          .join(' ');
        if (message !== '') toast(message);
        // R533: the documents waiting are read now, in the background, so «Da rivedere» opens at
        // once; the readings are kept for the session.
        return reviewDocs(true);
      })
      .catch(() => {
        // Nothing to add: each step says its own mistake; «Da rivedere» reads again when opened.
      });
  };
  load();
}
