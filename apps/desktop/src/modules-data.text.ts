import { APP_FIELDS } from '@bollette/core';
import type { ModuleKind } from '@bollette/core';
import type { DocumentRefusalReason } from './documents';
import { texts } from './i18n';
import { list } from './view-util';

/** The refusals said as a sentence; `unknown-fields` and `bad-value` also name the fields. */
type Refusal = Extract<
  DocumentRefusalReason,
  | 'newer-data'
  | 'inconsistent-store'
  | 'file-exists'
  | 'bad-default-folder'
  | 'write-interrupted'
  | 'bad-template-file'
  | 'missing-fields'
  | 'field-from-app'
  | 'template-too-large'
  | 'bad-template'
  | 'bad-placeholder'
  | 'unclosed-placeholder'
  | 'unfilled-elsewhere'
  | 'ambiguous-contract'
  | 'no-tenant-folder'
  | 'advance-without-note'
>;

/**
 * Where a form is written, Italian on disk whatever the language of the screens (the folders of
 * section 26): not in `texts()`.
 */
export const MODULE_FOLDERS = { contracts: 'Contratti', contract: 'Contratto' } as const;

/**
 * The texts of modules-data.ts, «Moduli». The names of the forms are the ones of section 26 in
 * Italian (the core's `MODULE_TITLES`); the Word documents keep the language of the tenant.
 */
export const TEXT = texts<{
  titles: Record<ModuleKind, string>;
  /** The names of the fields Robin fills; a placeholder of a template keeps its own name. */
  fields: Record<keyof typeof APP_FIELDS, string>;
  refused: Record<Refusal, string>;
  /** `fields`: the placeholders, names as written in the template. */
  unknownFields: (fields: readonly string[]) => string;
  badValue: (fields: readonly string[]) => string;
  failed: string;
  saved: (path: string) => string;
}>({
  it: {
    fields: APP_FIELDS,
    refused: {
      'newer-data': 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'file-exists': 'Questo modulo di oggi c’è già: spostalo o rinominalo per farne uno nuovo.',
      'bad-default-folder':
        'La cartella dell’inquilino non si può usare: controlla che non ci sia un file con lo stesso nome.',
      'write-interrupted':
        'La scrittura si è interrotta: cancella il file a metà nella cartella dell’inquilino e riprova.',
      'bad-template-file':
        'Il modello non si può leggere: scegli un altro file Word .docx o riprova.',
      'missing-fields': 'I dati o il modello sono cambiati: chiudi e prepara di nuovo il modulo.',
      'field-from-app': 'I dati o il modello sono cambiati: chiudi e prepara di nuovo il modulo.',
      'template-too-large': 'Il modello è troppo grande.',
      'bad-template': 'Il modello non è un file Word che Robin sa leggere.',
      'bad-placeholder': 'Nel modello un segnaposto è scritto male.',
      'unclosed-placeholder': 'Nel modello un segnaposto non è chiuso con }}.',
      'unfilled-elsewhere':
        'Nel modello c’è un segnaposto dove Robin non può scrivere, come un commento.',
      'ambiguous-contract': 'L’inquilino è in due contratti: controlla i contratti.',
      'no-tenant-folder':
        'Dal nome dell’inquilino non si ricava una cartella: serve almeno una lettera o una cifra.',
      'advance-without-note':
        'Per scrivere l’acconto a mano serve la nota, con {{nota_acconto}} nel modello.',
    },
    unknownFields: (fields) =>
      `Nel modello ci sono segnaposto che questo modulo non conosce${fields.length === 0 ? '' : `: ${list(fields)}`}.`,
    badValue: (fields) =>
      `Un dato ha caratteri che il modulo non può contenere${fields.length === 0 ? '' : `: ${list(fields)}`}.`,
    failed: 'Non è stato possibile preparare il modulo. Riprova tra poco.',
    saved: (path) => `Modulo salvato in ${path}.`,
    titles: {
      promessa: 'Cauzione e impegno (promessa di contratto)',
      subentro: 'Subentro e cauzione',
      'conferma-cauzione': 'Cauzione o conferma',
      'impegno-canone': 'Impegno canone',
      'aumento-prezzi': 'Comunicazione aumento prezzi',
      'conferma-disdetta': 'Conferma disdetta',
      restituzione: 'Restituzione cauzione e consegna chiavi',
      contratto: 'Contratto di locazione per studenti',
    },
  },
  en: {
    fields: {
      data_documento: 'Date of the document',
      appartamento: 'Apartment',
      locatore: 'Landlord',
      indirizzo: 'Address',
      posti: 'Beds',
      dati_catastali: 'Land registry data',
      iban: 'IBAN',
      inquilino: 'Tenant',
      posto: 'Bed',
      ingresso: 'Move-in',
      uscita_prevista: 'Expected move-out',
      affitto_mensile: 'Monthly rent',
      forfait_mensile: 'Monthly flat-rate contribution',
      canone_camera: 'Monthly rent of the room',
      tipo_contratto: 'Contract type',
      inizio_contratto: 'Start of the contract',
      fine_contratto: 'End of the contract',
      durata_contratto_mesi: 'Length of the contract (months)',
      firmato_il: 'Signed on',
      codice_registrazione: 'Registration code',
      registrato_il: 'Registered on',
      regime_fiscale: 'Tax regime',
      durata_residua_mesi: 'Remaining length (months)',
      importo_caparra: 'Amount of the deposit',
      acconto_spese_mensile: 'Monthly advance payment for expenses',
    },
    refused: {
      'newer-data': 'Some data are from a newer version of Robin: update Robin.',
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'file-exists': 'Today’s form already exists: move or rename it to make a new one.',
      'bad-default-folder':
        'The folder of the tenant cannot be used: check that there is no file with the same name.',
      'write-interrupted':
        'Writing stopped: delete the half-written file in the folder of the tenant and try again.',
      'bad-template-file':
        'The template cannot be read: choose another Word .docx file or try again.',
      'missing-fields': 'The data or the template have changed: close and prepare the form again.',
      'field-from-app': 'The data or the template have changed: close and prepare the form again.',
      'template-too-large': 'The template is too large.',
      'bad-template': 'The template is not a Word file Robin can read.',
      'bad-placeholder': 'A placeholder in the template is written wrongly.',
      'unclosed-placeholder': 'A placeholder in the template is not closed with }}.',
      'unfilled-elsewhere':
        'The template has a placeholder where Robin cannot write, such as a comment.',
      'ambiguous-contract': 'The tenant is in two contracts: check the contracts.',
      'no-tenant-folder':
        'No folder can be made from the name of the tenant: it needs at least one letter or digit.',
      'advance-without-note':
        'To write the advance payment by hand the note is needed, with {{nota_acconto}} in the template.',
    },
    unknownFields: (fields) =>
      `The template has placeholders this form does not know${fields.length === 0 ? '' : `: ${list(fields)}`}.`,
    badValue: (fields) =>
      `A value has characters the form cannot contain${fields.length === 0 ? '' : `: ${list(fields)}`}.`,
    failed: 'The form could not be prepared. Try again in a moment.',
    saved: (path) => `Form saved in ${path}.`,
    titles: {
      promessa: 'Deposit and commitment (contract promise)',
      subentro: 'Tenant change and deposit',
      'conferma-cauzione': 'Deposit or confirmation',
      'impegno-canone': 'Rent commitment',
      'aumento-prezzi': 'Notice of a price increase',
      'conferma-disdetta': 'Confirmation of notice to leave',
      restituzione: 'Deposit return and key handover',
      contratto: 'Student lease contract',
    },
  },
});
