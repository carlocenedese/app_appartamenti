import type {
  ExcludeReason,
  IncomeProposal,
  MatchProposal,
  OutgoingKind,
  OutgoingProposal,
  TransferProposal,
  TransferPurpose,
} from '@bollette/core';
import { texts } from './i18n';
import type { TenantPaymentKind } from './movements-data';
import { list } from './view-util';

/** The refusals of the core these panels can meet, by their code. */
export type Refusal =
  | 'leftover'
  | 'stale-proposal'
  | 'unknown-proposal'
  | 'no-presence'
  | 'tenant-not-allowed'
  | 'split-mismatch'
  | 'refund-over-credit'
  | 'no-rent-credit'
  | 'unknown-apartment'
  | 'rule-conflict-dates'
  | 'leg-not-allowed'
  | 'transaction-used'
  | 'class-has-dependents'
  | 'invalid-matches'
  | 'inconsistent-store'
  | 'not-decidable';

/** A full stop at the end, not a second one after a name like «Giulia R.». */
const sentence = (text: string): string => (text.endsWith('.') ? text : `${text}.`);

/** The texts of movements.ts, «Da rivedere · Movimenti» and the card of an excluded movement. */
export const TEXT = texts<{
  incomeReasons: Record<IncomeProposal['reason'], string>;
  matchReasons: Record<MatchProposal['reason'], string>;
  transferReasons: Record<TransferProposal['reason'], string>;
  /** Each purpose with what it does to the balance. */
  purposes: Record<TransferPurpose, readonly [label: string, effect: string]>;
  /** What is in sight, and the reason in the tip of the state (R543). */
  outgoingReasons: Record<OutgoingProposal['reason'], readonly [shown: string, reason: string]>;
  outgoingKinds: Record<OutgoingKind, string>;
  /** Each kind with what it does. */
  tenantKinds: Record<TenantPaymentKind, readonly [label: string, effect: string]>;
  excludeReasons: Record<ExcludeReason, string>;
  refusals: Record<Refusal, string>;
  notConfirmed: string;
  confirmFailed: string;
  /** A choice with what it does, for an «i»: «Label»: what it does. */
  meaning: (label: string, effect: string) => string;
  required: (label: string) => string;
  missingLabel: string;
  missing: (n: number) => string;
  heldLabel: string;
  held: string;
  /** Audit BANK-1: the rows an import set aside; what they are and what the two actions do. */
  setAsideLabel: string;
  setAsideInfo: readonly string[];
  /** In sight, at the moment of acting: neither action has an «Annulla»; the repairs are in the «i». */
  setAsideUndo: string;
  /**
   * The stored movements a row looks like, in the bank's words, one a person excluded said so;
   * empty without any.
   */
  setAsideTwins: (twins: readonly { description: string; excluded: boolean }[]) => string;
  setAsidePending: string;
  keep: string;
  /** With the bank's words: rows that look alike share day and amount. */
  keepOf: (date: string, amount: string, description: string) => string;
  excludeSetAsideOf: (date: string, amount: string, description: string) => string;
  kept: string;
  setAsideExcluded: string;
  nothing: string;
  selected: (n: number) => string;
  reason: string;
  exclude: string;
  /** Choice 21 (R603): «Escludi» on a row «Da escludere», its full name, its panel. */
  excludeRow: string;
  excludeRowOf: (date: string, amount: string) => string;
  excludeTitle: string;
  /** Choice 10 (R603): a required choice left empty, said under it. */
  missingChoice: string;
  /** Choice 23 (R603): the two-way switch of an outgoing. */
  outgoingWay: string;
  notExcluded: (n: number) => string;
  excluded: (n: number) => string;
  excludeFailed: string;
  head: readonly [
    select: string,
    date: string,
    movement: string,
    amount: string,
    proposal: string,
    action: string,
  ];
  selectRow: (date: string, amount: string) => string;
  accountOf: (apartment: string) => string;
  toConfirm: string;
  /** «A o B»: who may have paid. */
  either: (names: readonly string[]) => string;
  tenantToChoose: string;
  chooseMonths: string;
  chooseMonthsOf: (date: string, amount: string) => string;
  classify: string;
  classifyOf: (date: string, amount: string) => string;
  differentAmount: string;
  /** `difference`: «+ € 2,00», absent when equal; `replaces`: a class given by hand goes. */
  matchLine: (
    what: string,
    expected: string,
    difference: string | undefined,
    replaces: boolean,
  ) => string;
  match: string;
  matchTo: (what: string) => string;
  matched: (what: string) => string;
  matchFailed: string;
  notThisBill: string;
  notThisBillOf: (what: string) => string;
  notSaved: string;
  transferLine: (from: string, to: string) => string;
  confirm: string;
  confirmTransferOf: (date: string, amount: string) => string;
  toClassify: string;
  toExclude: string;
  staleRow: (reason: string) => string;
  /** The day, amount and account of a movement; `apartment` empty: no longer in the group. */
  movementLine: (date: string, amount: string, apartment: string) => string;
  classifyTitle: string;
  expenseInfo: (incoming: boolean) => string;
  type: string;
  chooseType: string;
  isF24: string;
  f24Info: string;
  apartment: string;
  chooseApartment: string;
  rememberCounterparty: string;
  /** `conflict`: a rule may already be there, and the new one closes it. */
  rememberInfo: (incoming: boolean, conflict: boolean) => string;
  toTenant: string;
  tenantWarning: (hasTenants: boolean) => string;
  /**
   * What classifying for `apartment` does to the balance; `account` is the apartment of the
   * account, empty when it left the group. Empty when it changes nothing.
   */
  expenseEffect: (
    f24: boolean,
    own: boolean,
    incoming: boolean,
    apartment: string,
    account: string,
  ) => string;
  classified: (remembered: boolean) => string;
  cancel: string;
  requiredField: string;
  tenantTitle: string;
  tenantInfo: string;
  isExpense: string;
  tenant: string;
  chooseTenant: string;
  what: string;
  month: string;
  recordPayment: string;
  depositReturned: string;
  settlementRefunded: string;
  splitHelp: (amount: string) => string;
  note: string;
  noteHelp: string;
  chooseWhat: string;
  chooseMonth: string;
  overCredit: (credit: string) => string;
  splitMismatch: (amount: string) => string;
  writeNote: string;
  /** `settlement`: what was marked with the deposit (`settlementMessage`). */
  tenantPaid: (settlement?: string) => string;
  transferTitle: string;
  transferAbout: (date: string, amount: string, from: string, to: string) => string;
  purpose: string;
  choosePurpose: string;
  sameFlat: string;
  otherLeg: string;
  chooseMovement: string;
  thisMovement: string;
  choose: string;
  completesOf: (date: string) => string;
  another: string;
  lateInfo: string;
  legInfo: string;
  noLeg: string;
  aboutOtherLeg: string;
  otherLegInfo: (days: number) => string;
  completes: string;
  goesWith: (date: string) => string;
  /** Repayments typed by hand of the same amount between the same accounts: `days` in figures. */
  manualWarning: (days: readonly string[]) => string;
  rememberPair: string;
  rememberPairInfo: string;
  transferConfirmed: string;
  monthsTitle: string;
  transferOf: (date: string, amount: string) => string;
  loadingMonths: string;
  unknownPayer: string;
  aboutPayer: string;
  payerInfo: string;
  monthsFailed: string;
  monthsInfo: string;
  confirmProposal: string;
  chooseOneMonth: (amount: string) => string;
  /**
   * What the months chosen take: `left` the amount still to share, `ignored` the months (in
   * words) that take nothing.
   */
  monthsSummary: (
    amount: string,
    months: number,
    tenant: string,
    left: string | undefined,
    ignored: readonly string[],
  ) => string;
  monthsGroup: string;
  alreadyPaid: (month: string) => string;
  rememberPayerFor: (tenant: string) => string;
  rememberPayer: string;
  rememberPayerInfo: string;
  /** `check`: months to look at, in words, and whether one is already paid. */
  transferRecorded: (
    tenant: string,
    check?: { months: readonly string[]; paid: boolean },
  ) => string;
  excludedTitle: string;
  excludedLine: (reason: string) => string;
  sendBack: string;
}>({
  it: {
    incomeReasons: {
      'new-payer': 'pagante mai visto',
      'multi-tenant': 'il pagante paga per più inquilini',
      'name-only-payer': 'pagante riconosciuto solo dal nome',
      'invalid-iban': 'IBAN del pagante non valido',
      'amount-differs': "l'importo non è affitto più forfait di un mese",
      late: 'arrivato dopo il mese dovuto',
      'month-paid': 'il mese è già pagato',
      'not-present': "l'inquilino non era presente quel mese",
      'earlier-open': 'prima c’è un altro bonifico da rivedere',
      'not-covered': 'il mese non è coperto per intero dagli estratti',
      undone: 'un collegamento di questo bonifico è stato annullato',
    },
    matchReasons: {
      'no-supplier': 'il fornitore non è nella causale',
      'amount-differs': 'importo diverso',
      classified: 'il movimento era già classificato',
      'has-dependents': 'il movimento è già collegato ad altri dati',
      undone: 'un collegamento automatico di questo movimento è stato annullato',
    },
    transferReasons: {
      'late-leg': 'può essere l’altro movimento di un giroconto già registrato',
      'new-pair': 'nessuno scopo ricordato tra questi due conti in questo verso',
      'several-legs': 'più movimenti possono formare questo giroconto',
      'purpose-conflict': 'tra questi conti ci sono giroconti con scopi diversi',
      undone: 'un collegamento automatico di questo movimento è stato annullato',
    },
    purposes: {
      saldo: [
        'Restituzione tra conti',
        'Conta in «Saldo tra conti» come restituzione dal primo conto al secondo.',
      ],
      mutuo: ['Mutuo', 'Non tocca il saldo tra conti.'],
      altro: ['Altro', 'Non tocca il saldo tra conti.'],
    },
    outgoingReasons: {
      'new-counterparty': [
        'Uscita',
        'nessuna regola ricordata per questa controparte su questo conto',
      ],
      'no-counterparty': ['Uscita', 'senza controparte'],
      'rule-conflict': ['Uscita', 'regole diverse ricordate per questa controparte'],
      undone: ['Uscita', 'un collegamento automatico è stato annullato'],
      f24: ['F24', 'sempre da confermare'],
    },
    outgoingKinds: {
      utenze: 'Utenze',
      tasse: 'Tasse',
      condominio: 'Condominio',
      mutuo: 'Mutuo',
      altro: 'Altro',
    },
    tenantKinds: {
      caparra: [
        'Caparra restituita',
        'Se il versamento della caparra è registrato, Robin la conta restituita per l’importo del movimento e non ne ricalcola più il prospetto.',
      ],
      conguaglio: [
        'Conguaglio restituito',
        'Conta nel conguaglio del periodo che comprende il mese scelto. Se quel periodo è già chiuso, il saldo va segnato anche in «Conguaglio».',
      ],
      insieme: [
        'Caparra e conguaglio insieme',
        'Sono due pagamenti, la caparra restituita e il conguaglio restituito, per gli importi scritti qui.',
      ],
      rimborso: [
        'Rimborso di affitto pagato in più',
        'Riduce il credito dell’inquilino in quel mese, per l’importo del movimento.',
      ],
      altro: [
        'Altro',
        'Resta tra i pagamenti dell’inquilino: non tocca affitto, conguaglio né caparra.',
      ],
    },
    excludeReasons: {
      doppione: 'Doppione',
      'non-contabilizzato': 'Non contabilizzato',
      'non-reale': 'Non reale',
      privato: 'Privato',
    },
    refusals: {
      leftover:
        'Un mese è stato pagato nel frattempo: Robin ha riletto i mesi, controlla la proposta.',
      'stale-proposal': 'La proposta è cambiata: ricarica la pagina.',
      'unknown-proposal': 'La proposta non c’è più: ricarica la pagina.',
      'no-presence': "L'inquilino non è presente in quell'appartamento.",
      'tenant-not-allowed':
        'Questo inquilino non è ammesso per questo movimento: ricarica la pagina.',
      'split-mismatch': 'Caparra e conguaglio devono fare insieme l’importo del movimento.',
      'refund-over-credit':
        'Il rimborso supera il credito di quel mese, che nel frattempo è cambiato. Chiudi e riapri la riga.',
      'no-rent-credit':
        'In quel mese l’inquilino non ha più un credito di affitto: ricarica la pagina.',
      'unknown-apartment': 'Questo appartamento non è più nel gruppo: scegline un altro.',
      'rule-conflict-dates':
        'Per questa controparte c’è già una regola che comincia da questo giorno o dopo: conferma senza «Ricorda questa controparte».',
      'leg-not-allowed':
        'Quel movimento non può più essere l’altra parte di questo giroconto: ricarica la pagina.',
      'transaction-used': 'Il movimento è già usato altrove: ricarica la pagina.',
      'class-has-dependents':
        'Il movimento è collegato a una tassa, a una scadenza pagata o a un recupero: prima va tolto quel collegamento.',
      'invalid-matches': 'Le somme non tornano con gli altri abbinamenti di questa bolletta.',
      'inconsistent-store': 'La cartella va controllata: per ora non si scrive.',
      'not-decidable': 'Questa riga non è più da decidere: ricarica la pagina.',
    },
    notConfirmed: 'Non è stato possibile confermare. Riprova tra poco.',
    confirmFailed: 'Non è stato possibile confermare. Riprova tra poco.',
    meaning: (label, effect) => `«${label}»: ${effect.charAt(0).toLowerCase()}${effect.slice(1)}`,
    required: (label) => `${label} *`,
    missingLabel: 'Documento mancante',
    missing: (n) =>
      n === 1
        ? 'Un’uscita classificata «Utenze» o «Condominio» non ha ancora la sua bolletta o rata: non conta nel conguaglio finché il documento non arriva ed è abbinato.'
        : `${String(n)} uscite classificate «Utenze» o «Condominio» non hanno ancora la loro bolletta o rata: non contano nel conguaglio finché il documento non arriva ed è abbinato.`,
    heldLabel: 'Commissioni di periodi chiusi',
    held: 'Commissione di una bolletta di un periodo chiuso: non contata.',
    setAsideLabel: 'Righe messe da parte',
    setAsideInfo: [
      'Importando un estratto, Robin ha messo da parte queste righe: hanno lo stesso conto, giorno e importo di un movimento che ha già, oppure la banca le segna ancora come prenotate.',
      '«Tieni»: è un altro movimento, e Robin lo registra. «Escludi»: è lo stesso movimento, e la riga non viene registrata.',
      'Tenuta per errore: escludi il movimento che la riga ha scritto, con «Escludi con motivo» e il motivo «Doppione»; se è già abbinato o classificato, prima annulla quella conferma da Cronologia.',
      'Esclusa per errore: annulla l’importazione dell’estratto da Cronologia e importalo di nuovo; se dei suoi movimenti sono già confermati, prima vanno annullate quelle conferme. Anche un estratto successivo con la stessa riga la riporta qui.',
    ],
    setAsideUndo: '«Tieni» ed «Escludi» non hanno «Annulla».',
    setAsideTwins: (twins) =>
      twins.length === 0
        ? ''
        : `Già in Robin, stesso giorno e importo: ${twins
            .map((t) => (t.excluded ? `${t.description} (escluso)` : t.description))
            .join(' · ')}`,
    setAsidePending: 'Riga ancora prenotata dalla banca.',
    keep: 'Tieni',
    keepOf: (date, amount, description) => `Tieni la riga del ${date} di ${amount}: ${description}`,
    excludeSetAsideOf: (date, amount, description) =>
      `Escludi la riga del ${date} di ${amount}: ${description}`,
    kept: 'Riga tenuta: il movimento è stato registrato.',
    setAsideExcluded: 'Riga esclusa.',
    nothing: 'Nessun movimento da rivedere qui.',
    selected: (n) =>
      n === 0
        ? 'Nessun movimento selezionato'
        : n === 1
          ? '1 movimento selezionato'
          : `${String(n)} movimenti selezionati`,
    reason: 'Motivo',
    exclude: 'Escludi con motivo',
    excludeRow: 'Escludi',
    excludeRowOf: (date, amount) => `Escludi il movimento del ${date} di ${amount}`,
    excludeTitle: 'Escludi il movimento',
    missingChoice: 'Scegli una voce dell’elenco.',
    outgoingWay: 'Che cos’è',
    notExcluded: (n) =>
      n === 1
        ? 'Un movimento non si può escludere: forse è già usato altrove, o la cartella va controllata.'
        : `${String(n)} movimenti non si possono escludere: forse sono già usati altrove, o la cartella va controllata.`,
    excluded: (n) => (n === 1 ? 'Movimento escluso.' : `${String(n)} movimenti esclusi.`),
    excludeFailed: 'Non è stato possibile escludere. Riprova tra poco.',
    head: ['Seleziona', 'Data', 'Movimento', 'Importo', 'Proposta di Robin', 'Azione'],
    selectRow: (date, amount) => `Seleziona il movimento del ${date} di ${amount}`,
    accountOf: (apartment) => `Conto ${apartment}`,
    toConfirm: 'Da confermare',
    either: (names) => names.join(' o '),
    tenantToChoose: 'Inquilino da scegliere',
    chooseMonths: 'Scegli i mesi',
    chooseMonthsOf: (date, amount) => `Scegli i mesi del bonifico del ${date} di ${amount}`,
    classify: 'Classifica',
    classifyOf: (date, amount) => `Classifica il movimento del ${date} di ${amount}`,
    differentAmount: 'Importo diverso',
    matchLine: (what, expected, difference, replaces) =>
      `${what} · ${expected}${difference === undefined ? '' : ` (${difference})`}${replaces ? '; abbinando, la classificazione data a mano viene tolta' : ''}`,
    match: 'Abbina',
    matchTo: (what) => `Abbina a ${what}`,
    matched: (what) => `Abbinato a ${what}. Si annulla da Cronologia.`,
    matchFailed: 'Non è stato possibile abbinare. Riprova tra poco.',
    notThisBill: 'Non è questa bolletta',
    notThisBillOf: (what) => `Non è questa bolletta: ${what}`,
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    transferLine: (from, to) => `Giroconto da ${from} a ${to}`,
    confirm: 'Conferma',
    confirmTransferOf: (date, amount) => `Conferma il giroconto del ${date} di ${amount}`,
    toClassify: 'Da classificare',
    toExclude: 'Da escludere',
    staleRow: (reason) => `Un estratto più recente non lo riporta: motivo proposto «${reason}».`,
    movementLine: (date, amount, apartment) =>
      `${date} · ${amount} · conto di ${apartment || 'un appartamento non più nel gruppo'}`,
    classifyTitle: 'Classifica il movimento',
    expenseInfo: (incoming) =>
      incoming
        ? 'Dice di che cosa è l’entrata e di quale appartamento, per esempio un rimborso di un fornitore. Non crea costi nel conguaglio e non registra pagamenti degli inquilini: se è un affitto, usa «Scegli i mesi».'
        : 'Dice di che cosa è la spesa e di quale appartamento. Non crea costi nel conguaglio e non registra pagamenti agli inquilini.',
    type: 'Tipo',
    chooseType: 'Scegli il tipo',
    isF24: 'È un F24',
    f24Info:
      'Un F24 è sempre «Tasse» e si conferma ogni volta: non si ricorda. Se paga l’IMU, confermalo per l’appartamento del conto: poi, se l’IMU dell’anno è inserita, lo assegni alla sua rata in «Scadenze e pagamenti».',
    apartment: 'Appartamento',
    chooseApartment: 'Scegli l’appartamento',
    rememberCounterparty: 'Ricorda questa controparte',
    rememberInfo: (incoming, conflict) =>
      `Le altre ${incoming ? 'entrate' : 'uscite'} uguali su questo conto (quelle già in elenco, alla prossima apertura di Robin, e le prossime) si classificano da sole così, tranne quelle di cui è stata annullata una classificazione automatica.${
        conflict
          ? ' Se prima era ricordata una regola diversa, finisce il giorno prima di questo movimento e la nuova vale da lì in poi.'
          : ''
      }`,
    toTenant: 'Pagamento a inquilino',
    tenantWarning: (hasTenants) =>
      `Attenzione: la controparte è un conto da cui paga un inquilino. Se è una restituzione di caparra o di conguaglio, non classificarla qui: ${
        hasTenants
          ? 'scegli «Pagamento a inquilino». Ci trovi solo gli inquilini dell’appartamento di questo conto.'
          : 'Robin non la registra da questo conto.'
      }`,
    expenseEffect: (f24, own, incoming, apartment, account) => {
      const owed =
        account === ''
          ? ''
          : incoming
            ? `: ${account} deve questo importo a ${apartment}`
            : `: ${apartment} deve questo importo a ${account}`;
      return f24
        ? own
          ? 'Resta sul conto che l’ha pagato, tra le voci ancora da chiarire di «Saldo tra conti». Se paga l’IMU di più appartamenti andrà diviso tra loro dalla rata dell’IMU: Robin non lo fa ancora.'
          : `Conta per intero in «Saldo tra conti»${owed}. Poi non si potrà più assegnare a una rata dell’IMU.`
        : own
          ? ''
          : `Entra in «Saldo tra conti»${owed}.`;
    },
    classified: (remembered) =>
      remembered
        ? 'Movimento classificato e controparte ricordata. Si annulla da Cronologia.'
        : 'Movimento classificato. Si annulla da Cronologia.',
    cancel: 'Annulla',
    requiredField: '* Campo obbligatorio',
    tenantTitle: 'Pagamento a un inquilino',
    tenantInfo:
      'Registra tutto il movimento come pagamento a un inquilino di questo appartamento. Non si ricorda: si conferma ogni volta.',
    isExpense: 'Spesa',
    tenant: 'Inquilino',
    chooseTenant: 'Scegli l’inquilino',
    what: 'Che cosa',
    month: 'Mese',
    recordPayment: 'Registra il pagamento',
    depositReturned: 'Caparra restituita',
    settlementRefunded: 'Conguaglio restituito',
    splitHelp: (amount) => `In euro. Con la caparra deve fare ${amount}.`,
    note: 'Nota',
    noteHelp: 'Perché il rimborso supera il credito.',
    chooseWhat: 'Scegli che cosa',
    chooseMonth: 'Scegli il mese',
    overCredit: (credit) =>
      `Attenzione: il movimento supera il credito di ${credit}. La differenza toglie soldi all’affitto: quel mese, o un altro che quel di più coprirebbe, può risultare non pagato. Per confermare scrivi una nota.`,
    splitMismatch: (amount) => `Caparra e conguaglio devono fare insieme ${amount}.`,
    writeNote: 'Scrivi una nota.',
    tenantPaid: (settlement) =>
      settlement === undefined
        ? 'Pagamento all’inquilino registrato. Si annulla da Cronologia.'
        : `Pagamento all’inquilino registrato. ${settlement} Si annulla da Cronologia.`,
    transferTitle: 'Conferma il giroconto',
    transferAbout: (date, amount, from, to) => `${date} · ${amount} · da ${from} a ${to}`,
    purpose: 'Scopo',
    choosePurpose: 'Scegli lo scopo',
    sameFlat: 'Non tocca il saldo tra conti: i due conti sono dello stesso appartamento.',
    otherLeg: 'Movimento sull’altro conto',
    chooseMovement: 'Scegli il movimento',
    thisMovement: 'Questo movimento',
    choose: 'Scegli',
    completesOf: (date) => `È l’altro movimento del giroconto del ${date}`,
    another: 'È un altro giroconto',
    lateInfo:
      'Tra questi due conti c’è un giroconto dello stesso importo a cui manca l’altro movimento. Se è quello, lo stesso denaro si conta una volta sola, con lo scopo scelto qui.',
    legInfo:
      'Se nessuno è l’altro movimento, sistema prima quei movimenti nelle loro righe: poi qui non saranno più proposti.',
    noLeg: 'Robin non trova l’altro movimento negli estratti.',
    aboutOtherLeg: 'Informazioni sull’altro movimento',
    otherLegInfo: (days) =>
      `Se l’altro estratto lo riporta come giroconto da questo conto, con lo stesso importo e una data entro ${String(days)} giorni da questo movimento, si collega da solo.`,
    completes:
      'Completa un giroconto già registrato con l’altro movimento: il suo scopo diventa quello scelto qui.',
    goesWith: (date) => `Va insieme al movimento del ${date} sull’altro conto.`,
    manualWarning: (days) => {
      const [there, which] =
        days.length === 1
          ? ['c’è già una restituzione registrata a mano', 'è']
          : [`ci sono già ${String(days.length)} restituzioni registrate a mano`, 'una è'];
      return `Attenzione: tra questi due conti ${there} dello stesso importo (${list(days)}). Se ${which} questo stesso giroconto, annullala da Cronologia prima di confermarlo come restituzione, oppure confermalo come «Altro» senza «Ricorda questi due conti»: altrimenti conterebbe due volte.`;
    },
    rememberPair: 'Ricorda questi due conti',
    rememberPairInfo:
      'Finché in questo verso hanno un solo scopo, gli altri giroconti tra loro (quelli già in elenco, alla prossima apertura di Robin, e i prossimi) si registrano da soli con quello; se poi cambi lo scopo di uno di loro da Cronologia, i prossimi prendono quello nuovo.',
    transferConfirmed: 'Giroconto confermato. Si annulla da Cronologia.',
    monthsTitle: 'Effetto della conferma',
    transferOf: (date, amount) => `Bonifico del ${date} di ${amount}.`,
    loadingMonths: 'Carico i mesi…',
    unknownPayer: 'Robin non sa chi ha pagato.',
    aboutPayer: 'Informazioni sul pagante',
    payerInfo:
      'Né il nome né l’importo portano a un inquilino. Scegli chi è; se non è nella lista, aggiungilo prima nell’appartamento.',
    monthsFailed: 'Non è stato possibile leggere i mesi. Premi «Annulla» e riprova tra poco.',
    monthsInfo:
      'Robin propone i mesi scoperti, dal più vecchio. Puoi cambiarli prima di confermare.',
    confirmProposal: 'Conferma la proposta',
    chooseOneMonth: (amount) => `Scegli almeno un mese per ${amount}.`,
    monthsSummary: (amount, months, tenant, left, ignored) => {
      const extra =
        ignored.length < 2
          ? ignored.join('')
          : `${ignored.slice(0, -1).join(', ')} e ${ignored.at(-1) ?? ''}`;
      return (
        `${amount} = ${months === 1 ? '1 mese' : `${String(months)} mesi`} di affitto e forfait di ${tenant}` +
        (left === undefined ? '' : `; restano ${left}: scegli un altro mese.`) +
        (ignored.length === 0
          ? ''
          : `; ${extra} ${ignored.length === 1 ? 'resta' : 'restano'} senza importo: ${ignored.length === 1 ? 'toglilo' : 'toglili'}.`)
      );
    },
    monthsGroup: 'Mesi pagati da questo bonifico',
    alreadyPaid: (month) => `${month} · già pagato`,
    rememberPayerFor: (tenant) => `Ricorda questo pagante per ${tenant}`,
    rememberPayer: 'Ricorda questo pagante',
    rememberPayerInfo: 'I prossimi bonifici uguali si registrano da soli, con Annulla.',
    transferRecorded: (tenant, check) =>
      sentence(`Bonifico registrato per ${tenant}`) +
      (check === undefined
        ? ''
        : ` Controlla ${check.months.join(', ')}: ${
            check.paid ? 'risulta già pagato' : "l'inquilino non era presente"
          }.`),
    excludedTitle: 'Movimento escluso',
    excludedLine: (reason) => `Escluso: ${reason}. Non conta nei dati.`,
    sendBack: 'Riporta in Da rivedere',
  },
  en: {
    incomeReasons: {
      'new-payer': 'payer never seen before',
      'multi-tenant': 'the payer pays for several tenants',
      'name-only-payer': 'payer recognised by name only',
      'invalid-iban': 'the payer’s IBAN is not valid',
      'amount-differs': 'the amount is not one month of rent plus flat-rate contribution',
      late: 'arrived after the month it was due',
      'month-paid': 'the month is already paid',
      'not-present': 'the tenant was not there that month',
      'earlier-open': 'an earlier bank transfer is still to review',
      'not-covered': 'the month is not fully covered by the bank statements',
      undone: 'a link of this bank transfer was undone',
    },
    matchReasons: {
      'no-supplier': 'the supplier is not in the description',
      'amount-differs': 'different amount',
      classified: 'the transaction was already classified',
      'has-dependents': 'the transaction is already linked to other data',
      undone: 'an automatic link of this transaction was undone',
    },
    transferReasons: {
      'late-leg': 'it may be the other transaction of an internal transfer already recorded',
      'new-pair': 'no purpose remembered between these two accounts in this direction',
      'several-legs': 'several transactions may make up this internal transfer',
      'purpose-conflict':
        'there are internal transfers with different purposes between these accounts',
      undone: 'an automatic link of this transaction was undone',
    },
    purposes: {
      saldo: [
        'Repayment between accounts',
        'Counts in «Balance between accounts» as a repayment from the first account to the second.',
      ],
      mutuo: ['Mortgage', 'Does not touch the balance between accounts.'],
      altro: ['Other', 'Does not touch the balance between accounts.'],
    },
    outgoingReasons: {
      'new-counterparty': ['Outgoing', 'no rule remembered for this counterparty on this account'],
      'no-counterparty': ['Outgoing', 'no counterparty'],
      'rule-conflict': ['Outgoing', 'different rules remembered for this counterparty'],
      undone: ['Outgoing', 'an automatic link was undone'],
      f24: ['F24', 'always to confirm'],
    },
    outgoingKinds: {
      utenze: 'Utilities',
      tasse: 'Taxes',
      condominio: 'Building fees',
      mutuo: 'Mortgage',
      altro: 'Other',
    },
    tenantKinds: {
      caparra: [
        'Deposit returned',
        'If the payment of the deposit is recorded, Robin counts it as returned for the amount of the transaction and no longer recalculates its deposit statement.',
      ],
      conguaglio: [
        'Settlement refunded',
        'Counts in the settlement of the period that includes the chosen month. If that period is already closed, the balance payment must also be recorded in «Settlement».',
      ],
      insieme: [
        'Deposit and settlement together',
        'Two payments, the deposit returned and the settlement refunded, for the amounts written here.',
      ],
      rimborso: [
        'Refund of overpaid rent',
        'Reduces the tenant’s credit in that month, by the amount of the transaction.',
      ],
      altro: [
        'Other',
        'Stays among the tenant’s payments: it does not touch rent, settlement or deposit.',
      ],
    },
    excludeReasons: {
      doppione: 'Duplicate',
      'non-contabilizzato': 'Not booked',
      'non-reale': 'Not real',
      privato: 'Private',
    },
    refusals: {
      leftover:
        'A month was paid in the meantime: Robin read the months again, check the proposal.',
      'stale-proposal': 'The proposal has changed: reload the page.',
      'unknown-proposal': 'The proposal is no longer there: reload the page.',
      'no-presence': 'The tenant does not live in that apartment.',
      'tenant-not-allowed': 'This tenant is not allowed for this transaction: reload the page.',
      'split-mismatch':
        'Deposit and settlement must come to the amount of the transaction together.',
      'refund-over-credit':
        'The refund is above the credit of that month, which has changed in the meantime. Close the row and open it again.',
      'no-rent-credit': 'In that month the tenant no longer has a rent credit: reload the page.',
      'unknown-apartment': 'This apartment is no longer in the group: choose another one.',
      'rule-conflict-dates':
        'There is already a rule for this counterparty that starts on this day or later: confirm without «Remember this counterparty».',
      'leg-not-allowed':
        'That transaction can no longer be the other side of this internal transfer: reload the page.',
      'transaction-used': 'The transaction is already used elsewhere: reload the page.',
      'class-has-dependents':
        'The transaction is linked to a tax, to a paid due date or to a recovery: that link must be removed first.',
      'invalid-matches': 'The sums do not add up with the other matches of this bill.',
      'inconsistent-store': 'The folder needs checking: nothing is written for now.',
      'not-decidable': 'This row no longer needs a decision: reload the page.',
    },
    notConfirmed: 'It could not be confirmed. Try again in a moment.',
    confirmFailed: 'It could not be confirmed. Try again in a moment.',
    meaning: (label, effect) => `«${label}»: ${effect.charAt(0).toLowerCase()}${effect.slice(1)}`,
    required: (label) => `${label} *`,
    missingLabel: 'Missing document',
    missing: (n) =>
      n === 1
        ? 'An outgoing classified «Utilities» or «Building fees» does not have its bill or instalment yet: it does not count in the settlement until the document arrives and is matched.'
        : `${String(n)} outgoings classified «Utilities» or «Building fees» do not have their bill or instalment yet: they do not count in the settlement until the document arrives and is matched.`,
    heldLabel: 'Bank fees of closed periods',
    held: 'Bank fee of a bill of a closed period: not counted.',
    setAsideLabel: 'Rows set aside',
    setAsideInfo: [
      'While importing a bank statement, Robin set these rows aside: they have the same account, day and amount as a transaction it already has, or the bank still marks them as pending.',
      '«Keep»: it is another transaction, and Robin records it. «Exclude»: it is the same transaction, and the row is not recorded.',
      'Kept by mistake: exclude the transaction the row wrote, with «Exclude with reason» and the reason «Duplicate»; if it is already matched or classified, first undo that confirmation from History.',
      'Excluded by mistake: undo the import of the bank statement from History and import it again; if some of its transactions are already confirmed, those confirmations must be undone first. A later bank statement with the same row also brings it back here.',
    ],
    setAsideUndo: '«Keep» and «Exclude» have no «Undo».',
    setAsideTwins: (twins) =>
      twins.length === 0
        ? ''
        : `Already in Robin, same day and amount: ${twins
            .map((t) => (t.excluded ? `${t.description} (excluded)` : t.description))
            .join(' · ')}`,
    setAsidePending: 'Row still pending at the bank.',
    keep: 'Keep',
    keepOf: (date, amount, description) => `Keep the row of ${date} for ${amount}: ${description}`,
    excludeSetAsideOf: (date, amount, description) =>
      `Exclude the row of ${date} for ${amount}: ${description}`,
    kept: 'Row kept: the transaction has been recorded.',
    setAsideExcluded: 'Row excluded.',
    nothing: 'No transactions to review here.',
    selected: (n) =>
      n === 0
        ? 'No transaction selected'
        : n === 1
          ? '1 transaction selected'
          : `${String(n)} transactions selected`,
    reason: 'Reason',
    exclude: 'Exclude with reason',
    excludeRow: 'Exclude',
    excludeRowOf: (date, amount) => `Exclude the transaction of ${date} for ${amount}`,
    excludeTitle: 'Exclude the transaction',
    missingChoice: 'Choose one from the list.',
    outgoingWay: 'What it is',
    notExcluded: (n) =>
      n === 1
        ? 'One transaction cannot be excluded: maybe it is already used elsewhere, or the folder needs checking.'
        : `${String(n)} transactions cannot be excluded: maybe they are already used elsewhere, or the folder needs checking.`,
    excluded: (n) => (n === 1 ? 'Transaction excluded.' : `${String(n)} transactions excluded.`),
    excludeFailed: 'The transactions could not be excluded. Try again in a moment.',
    head: ['Select', 'Date', 'Transaction', 'Amount', 'Robin’s proposal', 'Action'],
    selectRow: (date, amount) => `Select the transaction of ${date} for ${amount}`,
    accountOf: (apartment) => `${apartment} account`,
    toConfirm: 'To confirm',
    either: (names) =>
      names.length < 2
        ? names.join('')
        : `${names.slice(0, -1).join(', ')} or ${names.at(-1) ?? ''}`,
    tenantToChoose: 'Tenant to choose',
    chooseMonths: 'Choose the months',
    chooseMonthsOf: (date, amount) =>
      `Choose the months of the bank transfer of ${date} for ${amount}`,
    classify: 'Classify',
    classifyOf: (date, amount) => `Classify the transaction of ${date} for ${amount}`,
    differentAmount: 'Different amount',
    matchLine: (what, expected, difference, replaces) =>
      `${what} · ${expected}${difference === undefined ? '' : ` (${difference})`}${replaces ? '; matching it removes the classification given by hand' : ''}`,
    match: 'Match',
    matchTo: (what) => `Match to ${what}`,
    matched: (what) => `Matched to ${what}. It can be undone from History.`,
    matchFailed: 'The transaction could not be matched. Try again in a moment.',
    notThisBill: 'Not this bill',
    notThisBillOf: (what) => `Not this bill: ${what}`,
    notSaved: 'The change could not be saved. Try again in a moment.',
    transferLine: (from, to) => `Internal transfer from ${from} to ${to}`,
    confirm: 'Confirm',
    confirmTransferOf: (date, amount) => `Confirm the internal transfer of ${date} for ${amount}`,
    toClassify: 'To classify',
    toExclude: 'To exclude',
    staleRow: (reason) =>
      `A more recent bank statement does not show it: proposed reason «${reason}».`,
    movementLine: (date, amount, apartment) =>
      `${date} · ${amount} · account of ${apartment || 'an apartment no longer in the group'}`,
    classifyTitle: 'Classify the transaction',
    expenseInfo: (incoming) =>
      incoming
        ? 'It says what the money coming in is for and which apartment it belongs to, for example a refund from a supplier. It creates no costs in the settlement and records no payments from tenants: if it is rent, use «Choose the months».'
        : 'It says what the expense is for and which apartment it belongs to. It creates no costs in the settlement and records no payments to tenants.',
    type: 'Type',
    chooseType: 'Choose the type',
    isF24: 'It is an F24',
    f24Info:
      'An F24 is always «Taxes» and is confirmed every time: it is not remembered. If it pays the IMU, confirm it for the apartment of the account: then, once the IMU of the year is entered, you assign it to its instalment in «Due dates and payments».',
    apartment: 'Apartment',
    chooseApartment: 'Choose the apartment',
    rememberCounterparty: 'Remember this counterparty',
    rememberInfo: (incoming, conflict) =>
      `The other identical ${incoming ? 'credits' : 'outgoings'} on this account (those already in the list, the next time Robin opens, and the next ones) are classified like this by themselves, except those whose automatic classification was undone.${
        conflict
          ? ' If a different rule was remembered before, it ends the day before this transaction and the new one applies from then on.'
          : ''
      }`,
    toTenant: 'Payment to a tenant',
    tenantWarning: (hasTenants) =>
      `Note: the counterparty is an account a tenant pays from. If it is the return of a deposit or a settlement refund, do not classify it here: ${
        hasTenants
          ? 'choose «Payment to a tenant». There you only find the tenants of the apartment of this account.'
          : 'Robin does not record it from this account.'
      }`,
    expenseEffect: (f24, own, incoming, apartment, account) => {
      const owed =
        account === ''
          ? ''
          : incoming
            ? `: ${account} owes this amount to ${apartment}`
            : `: ${apartment} owes this amount to ${account}`;
      return f24
        ? own
          ? 'It stays on the account that paid it, among the items still to clear up in «Balance between accounts». If it pays the IMU of several apartments, it will have to be split between them from the IMU instalment: Robin does not do this yet.'
          : `It counts in full in «Balance between accounts»${owed}. Then it can no longer be assigned to an IMU instalment.`
        : own
          ? ''
          : `It goes into «Balance between accounts»${owed}.`;
    },
    classified: (remembered) =>
      remembered
        ? 'Transaction classified and counterparty remembered. It can be undone from History.'
        : 'Transaction classified. It can be undone from History.',
    cancel: 'Cancel',
    requiredField: '* Required field',
    tenantTitle: 'Payment to a tenant',
    tenantInfo:
      'It records the whole transaction as a payment to a tenant of this apartment. It is not remembered: it is confirmed every time.',
    isExpense: 'Expense',
    tenant: 'Tenant',
    chooseTenant: 'Choose the tenant',
    what: 'What',
    month: 'Month',
    recordPayment: 'Record the payment',
    depositReturned: 'Deposit returned',
    settlementRefunded: 'Settlement refunded',
    splitHelp: (amount) => `In euros. Together with the deposit it must come to ${amount}.`,
    note: 'Note',
    noteHelp: 'Why the refund is above the credit.',
    chooseWhat: 'Choose what',
    chooseMonth: 'Choose the month',
    overCredit: (credit) =>
      `Note: the transaction is above the credit of ${credit}. The difference takes money from the rent: that month, or another one the extra would cover, may turn out unpaid. To confirm, write a note.`,
    splitMismatch: (amount) => `Deposit and settlement must come to ${amount} together.`,
    writeNote: 'Write a note.',
    tenantPaid: (settlement) =>
      settlement === undefined
        ? 'Payment to the tenant recorded. It can be undone from History.'
        : `Payment to the tenant recorded. ${settlement} It can be undone from History.`,
    transferTitle: 'Confirm the internal transfer',
    transferAbout: (date, amount, from, to) => `${date} · ${amount} · from ${from} to ${to}`,
    purpose: 'Purpose',
    choosePurpose: 'Choose the purpose',
    sameFlat:
      'It does not touch the balance between accounts: both accounts belong to the same apartment.',
    otherLeg: 'Transaction on the other account',
    chooseMovement: 'Choose the transaction',
    thisMovement: 'This transaction',
    choose: 'Choose',
    completesOf: (date) => `It is the other transaction of the internal transfer of ${date}`,
    another: 'It is another internal transfer',
    lateInfo:
      'Between these two accounts there is an internal transfer of the same amount that lacks its other transaction. If it is that one, the same money is counted once only, with the purpose chosen here.',
    legInfo:
      'If none is the other transaction, sort those transactions out in their own rows first: then they will no longer be proposed here.',
    noLeg: 'Robin cannot find the other transaction in the bank statements.',
    aboutOtherLeg: 'About the other transaction',
    otherLegInfo: (days) =>
      `If the other bank statement shows it as an internal transfer from this account, with the same amount and a date within ${String(days)} days of this transaction, it is linked by itself.`,
    completes:
      'It completes an internal transfer already recorded with its other transaction: its purpose becomes the one chosen here.',
    goesWith: (date) => `It goes with the transaction of ${date} on the other account.`,
    manualWarning: (days) =>
      days.length === 1
        ? `Note: between these two accounts there is already a repayment recorded by hand for the same amount (${list(days)}). If it is this same internal transfer, undo it from History before confirming this one as a repayment, or confirm this one as «Other» without «Remember these two accounts»: otherwise it would count twice.`
        : `Note: between these two accounts there are already ${String(days.length)} repayments recorded by hand for the same amount (${list(days)}). If one of them is this same internal transfer, undo it from History before confirming this one as a repayment, or confirm this one as «Other» without «Remember these two accounts»: otherwise it would count twice.`,
    rememberPair: 'Remember these two accounts',
    rememberPairInfo:
      'As long as they have only one purpose in this direction, the other internal transfers between them (those already in the list, the next time Robin opens, and the next ones) are recorded by themselves with it; if you then change the purpose of one of them from History, the next ones take the new one.',
    transferConfirmed: 'Internal transfer confirmed. It can be undone from History.',
    monthsTitle: 'What confirming does',
    transferOf: (date, amount) => `Bank transfer of ${date} for ${amount}.`,
    loadingMonths: 'Loading the months…',
    unknownPayer: 'Robin does not know who paid.',
    aboutPayer: 'About the payer',
    payerInfo:
      'Neither the name nor the amount leads to a tenant. Choose who it is; if they are not in the list, add them to the apartment first.',
    monthsFailed: 'The months could not be read. Press «Cancel» and try again in a moment.',
    monthsInfo:
      'Robin proposes the months not yet paid, oldest first. You can change them before confirming.',
    confirmProposal: 'Confirm the proposal',
    chooseOneMonth: (amount) => `Choose at least one month for ${amount}.`,
    monthsSummary: (amount, months, tenant, left, ignored) =>
      `${amount} = ${months === 1 ? '1 month' : `${String(months)} months`} of rent and flat-rate contribution of ${tenant}` +
      (left === undefined ? '' : `; ${left} left: choose another month.`) +
      (ignored.length === 0
        ? ''
        : `; ${list(ignored)} ${ignored.length === 1 ? 'stays without an amount: remove it' : 'stay without an amount: remove them'}.`),
    monthsGroup: 'Months paid by this bank transfer',
    alreadyPaid: (month) => `${month} · already paid`,
    rememberPayerFor: (tenant) => `Remember this payer for ${tenant}`,
    rememberPayer: 'Remember this payer',
    rememberPayerInfo: 'The next identical bank transfers are recorded by themselves, with Undo.',
    transferRecorded: (tenant, check) =>
      sentence(`Bank transfer recorded for ${tenant}`) +
      (check === undefined
        ? ''
        : ` Check ${list(check.months)}: ${
            check.paid ? 'already paid' : 'the tenant was not there'
          }.`),
    excludedTitle: 'Excluded transaction',
    excludedLine: (reason) => `Excluded: ${reason}. It does not count in the data.`,
    sendBack: 'Send back for review',
  },
});
