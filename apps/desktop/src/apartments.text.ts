import type { Contract } from '@bollette/core';
import { texts } from './i18n';
import { list } from './view-util';

type ContractType = Contract['type'];

/** The texts of apartments.ts, «Appartamenti». */
export const TEXT = texts<{
  subtitle: (beds: number, contracts: number, types: readonly ContractType[]) => string;
  noPeriod: string;
  contract: (title: string) => string;
  leaseYear: (title: string) => string;
  currentPeriod: string;
  tenants: string;
  landlord: string;
  cash: string;
  legend: string;
  status: string;
  apartment: string;
  open: string;
  view: string;
  views: { card: string; tabella: string };
  title: string;
  about: readonly [string, string];
  loading: string;
  add: string;
  unreadable: string;
  none: string;
}>({
  it: {
    subtitle: (beds, contracts, types) => {
      const posti = `${String(beds)} ${beds === 1 ? 'posto' : 'posti'}`;
      if (types.length === 0) return posti;
      const words = types.map((type) => (type === 'altro' ? 'di altro tipo' : type));
      return `${posti} · ${contracts === 1 ? 'contratto' : 'contratti'} ${list(words)}`;
    },
    noPeriod: 'Nessun periodo in corso',
    contract: (title) => `Contratto ${title}`,
    leaseYear: (title) => `Annualità ${title}`,
    currentPeriod: 'Periodo in corso',
    tenants: 'Inquilini',
    landlord: 'Locatore',
    cash: 'Saldo di cassa',
    legend: 'Legenda degli stati',
    status: 'Stato',
    apartment: 'Appartamento',
    open: 'Apri',
    view: 'Vista',
    views: { card: 'Card', tabella: 'Tabella' },
    title: 'Appartamenti',
    about: [
      'Ogni appartamento ha il suo conto, le sue regole e il suo periodo di conguaglio.',
      'Per correggere un appartamento aprilo e premi «Modifica»; gli inquilini si aggiungono da «Inquilini».',
    ],
    loading: 'Caricamento dei dati…',
    add: 'Aggiungi appartamento',
    unreadable: 'Non è stato possibile leggere la cartella. Riprova tra poco.',
    none: 'Non ci sono ancora appartamenti nel gruppo.',
  },
  en: {
    subtitle: (beds, contracts, types) => {
      const posti = `${String(beds)} ${beds === 1 ? 'bed' : 'beds'}`;
      if (types.length === 0) return posti;
      const words = types.map((type) => (type === 'altro' ? 'of another type' : type));
      return `${posti} · ${contracts === 1 ? 'contract' : 'contracts'} ${list(words)}`;
    },
    noPeriod: 'No current period',
    contract: (title) => `Contract ${title}`,
    leaseYear: (title) => `Lease year ${title}`,
    currentPeriod: 'Current period',
    tenants: 'Tenants',
    landlord: 'Landlord',
    cash: 'Cash balance',
    legend: 'Status legend',
    status: 'Status',
    apartment: 'Apartment',
    open: 'Open',
    view: 'View',
    views: { card: 'Cards', tabella: 'Table' },
    title: 'Apartments',
    about: [
      'Each apartment has its own account, its own rules and its own settlement period.',
      'To correct an apartment, open it and press «Edit»; tenants are added from «Tenants».',
    ],
    loading: 'Loading the data…',
    add: 'Add apartment',
    unreadable: 'The folder could not be read. Try again in a moment.',
    none: 'There are no apartments in the group yet.',
  },
});
