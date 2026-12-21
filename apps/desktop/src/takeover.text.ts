import { texts } from './i18n';

/** The texts of takeover.ts: «Subentro» and the deposit statement on the page of a tenant. */
export const TEXT = texts<{
  lastMonthOf: (name: string) => string;
  chooseMonthOption: string;
  lastMonthHelp: string;
  lastMonthIn: string;
  lastMonthInHelp: string;
  noEnd: string;
  who: string;
  choosePersonOption: string;
  newPerson: string;
  name: string;
  writeName: string;
  rentHelp: (amount: string) => string;
  forfaitHelp: (amount: string) => string;
  rent: string;
  forfait: string;
  deposit: string;
  record: string;
  intro: (name: string, room: string | undefined) => string;
  introAbout: string;
  submit: string;
  chooseMonth: string;
  chooseLastMonthIn: string;
  choosePerson: string;
  title: string;
  when: string;
  statement: string;
  updated: string;
  item: string;
  writeItem: string;
  addDeduction: string;
  notSaved: string;
  deductionAbout: string;
  add: string;
  date: string;
  withheld: string;
  withheldIntro: string;
  canUndo: string;
  recordShort: string;
  writeInSettings: string;
  toRequest: string;
  balance: (owed: boolean) => string;
  waiting: (n: number) => string;
  provisional: string;
  provisionalAbout: string;
  provisionalLabel: string;
  toCheck: string;
  removeDeductions: string;
  notRecomputed: string;
}>({
  it: {
    lastMonthOf: (name) => `Ultimo mese di ${name}`,
    chooseMonthOption: 'Scegli il mese',
    lastMonthHelp: 'Chi entra comincia dal mese dopo, con la stessa camera.',
    lastMonthIn: 'Ultimo mese di chi entra',
    lastMonthInHelp: 'Al massimo la fine del contratto. Non è quella di chi esce.',
    noEnd: 'Nessuna fine per ora',
    who: 'Chi entra',
    choosePersonOption: 'Scegli la persona',
    newPerson: 'Una persona nuova…',
    name: 'Nome di chi entra',
    writeName: 'Scrivi il nome di chi entra.',
    rentHelp: (amount) => `In euro. Chi esce: ${amount} al mese.`,
    forfaitHelp: (amount) => `In euro. Chi esce: ${amount} al mese. Anche 0,00.`,
    rent: 'Affitto al mese',
    forfait: 'Forfait spese al mese',
    deposit: 'Caparra attesa',
    record: 'Registra un subentro',
    intro: (name, room) =>
      `${name} esce${room === undefined ? '' : ` da ${room}`} e un’altra persona prende il posto, nello stesso contratto.`,
    introAbout: 'Robin chiude la presenza di chi esce e apre quella di chi entra.',
    submit: 'Registra il subentro',
    chooseMonth: 'Scegli il mese.',
    chooseLastMonthIn: 'Scegli l’ultimo mese di chi entra.',
    choosePerson: 'Scegli la persona.',
    title: 'Subentro',
    when: 'Quando un’altra persona prende il posto prima della fine del contratto.',
    statement: 'Prospetto della caparra',
    updated: 'Prospetto aggiornato.',
    item: 'Voce',
    writeItem: 'Scrivi di che cosa si tratta.',
    addDeduction: 'Aggiungi una trattenuta',
    notSaved: 'Non viene salvata: serve a questo prospetto.',
    deductionAbout: 'Si toglie da quello che torna a chi esce.',
    add: 'Aggiungi',
    date: 'Data',
    withheld: 'Caparra trattenuta',
    withheldIntro:
      'Robin registra la caparra come restituita a € 0,00 e segna il conguaglio per la parte che copre.',
    canUndo: 'Si può annullare.',
    recordShort: 'Registra',
    writeInSettings: 'Scrivilo in Impostazioni',
    toRequest: 'Da richiedere o da verificare a parte:',
    balance: (owed) => (owed ? 'Saldo, da ricevere' : 'Saldo, da bonificare'),
    waiting: (n) =>
      n === 1
        ? 'Una spesa da recuperare non è ancora pagata: non è nel saldo.'
        : `${String(n)} spese da recuperare non sono ancora pagate: non sono nel saldo.`,
    provisional: 'Conguaglio provvisorio. Mesi senza una bolletta nel conto, non stimati:',
    provisionalAbout: 'La bolletta che arriva dopo si chiede a parte.',
    provisionalLabel: 'Conguaglio provvisorio',
    toCheck: 'Da verificare, non nel saldo:',
    removeDeductions: 'Togli le trattenute aggiunte',
    notRecomputed: 'Non è stato possibile ricalcolare. Riprova tra poco.',
  },
  en: {
    lastMonthOf: (name) => `Last month of ${name}`,
    chooseMonthOption: 'Choose the month',
    lastMonthHelp: 'The tenant moving in starts the month after, with the same room.',
    lastMonthIn: 'Last month of the tenant moving in',
    lastMonthInHelp: 'At most the end of the contract, not when the tenant moving out leaves.',
    noEnd: 'No end for now',
    who: 'Who moves in',
    choosePersonOption: 'Choose the person',
    newPerson: 'A new person…',
    name: 'Name of the tenant moving in',
    writeName: 'Write the name of the tenant moving in.',
    rentHelp: (amount) => `In euros. Tenant moving out: ${amount} per month.`,
    forfaitHelp: (amount) => `In euros. Tenant moving out: ${amount} per month. 0,00 is allowed.`,
    rent: 'Rent per month',
    forfait: 'Flat-rate contribution per month',
    deposit: 'Expected deposit',
    record: 'Record a tenant change',
    intro: (name, room) =>
      `${name} leaves${room === undefined ? '' : ` ${room}`} and another person takes their place, in the same contract.`,
    introAbout:
      'Robin closes the stay of the tenant moving out and opens one for the tenant moving in.',
    submit: 'Record the tenant change',
    chooseMonth: 'Choose the month.',
    chooseLastMonthIn: 'Choose the last month of the tenant moving in.',
    choosePerson: 'Choose the person.',
    title: 'Tenant change',
    when: 'When another person takes a tenant’s place before the end of the contract.',
    statement: 'Deposit statement',
    updated: 'Statement updated.',
    item: 'Item',
    writeItem: 'Write what it is.',
    addDeduction: 'Add a deduction',
    notSaved: 'It is not saved: it is only for this statement.',
    deductionAbout: 'It is taken from what goes back to the tenant moving out.',
    add: 'Add',
    date: 'Date',
    withheld: 'Deposit withheld',
    withheldIntro:
      'Robin records the deposit as returned at € 0,00 and marks the settlement for the part it covers.',
    canUndo: 'It can be undone.',
    recordShort: 'Record',
    writeInSettings: 'Write it in Settings',
    toRequest: 'To request or to verify separately:',
    balance: (owed) => (owed ? 'Balance, to receive' : 'Balance, to transfer'),
    waiting: (n) =>
      n === 1
        ? 'One expense to recover is not paid yet: it is not in the balance.'
        : `${String(n)} expenses to recover are not paid yet: they are not in the balance.`,
    provisional: 'Provisional settlement. Months without a bill in the account, not estimated:',
    provisionalAbout: 'The bill that arrives later is asked for separately.',
    provisionalLabel: 'Provisional settlement',
    toCheck: 'To verify, not in the balance:',
    removeDeductions: 'Remove the deductions added',
    notRecomputed: 'It could not be calculated again. Try again in a moment.',
  },
});
