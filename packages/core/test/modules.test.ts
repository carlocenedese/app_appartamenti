import { describe, expect, it } from 'vitest';
import { apartmentFolder, inApartmentFolder } from '../src/accounts';
import { docxPlaceholders, readZip } from '../src/docx';
import {
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  TenantCardSchema,
  TenantSchema,
} from '../src/model';
import {
  APP_FIELDS,
  ASKED_FIELDS,
  MODULE_KINDS,
  generateModule,
  MATCH_THRESHOLD,
  freeName,
  formStem,
  isArchived,
  moduleFileOf,
  signedFileName,
  textScore,
  moduleFilePath,
  personFolder,
  tenantFolderPath,
  moduleValues,
  starterDocx,
} from '../src/modules';
import type { ModuleData } from '../src/modules';
import { isoDate, yearMonth } from '../src/period';
import { docx, inflateRaw } from './helpers/docx';

// Invented data: names, codes and amounts of no real person or contract.
const apartment = ApartmentSchema.parse({
  id: 'apt-nord',
  v: 1,
  rev: 1,
  name: 'Casa Nord',
  locatore: 'user1',
  posti: 2,
  rooms: ['A', 'B'],
  annualitaStart: { month: 10, day: 1 },
  address: 'Via Inventata 1',
  cadastre: [{ sheet: '1', parcel: '2', sub: '3' }],
});
const tenant = TenantSchema.parse({ id: 'ten-1', v: 1, rev: 1, name: 'Anna Prova' });
const tenancy = TenancySchema.parse({
  id: 'pres-1',
  v: 1,
  rev: 1,
  apartmentId: 'apt-nord',
  tenantId: 'ten-1',
  room: 'A',
  from: '2026-08',
  to: '2027-09',
  monthlyRent: 30000,
  monthlyForfait: 8000,
  expectedDeposit: 50000,
});
const contract = ContractSchema.parse({
  id: 'ctr-1',
  v: 1,
  rev: 1,
  apartmentId: 'apt-nord',
  type: '4+4',
  start: '2023-10',
  end: '2027-09',
  settlement: 'annuale',
  durationMonths: 48,
  signedOn: '2023-09-20',
  registration: { code: 'COD-INVENTATO', date: '2023-09-25' },
  taxRegime: 'cedolare',
  tenancyIds: ['pres-1'],
  rent: [
    { from: '2023-10', monthlyRent: 100000, monthlyAdvance: 20000 },
    { from: '2026-10', monthlyRent: 110000, monthlyAdvance: 25000 },
  ],
});
const data: ModuleData = { apartment, tenant, tenancy, contract, ibans: ['IT00INVENTATO'] };
const today = isoDate('2026-11-16');

describe('moduleValues', () => {
  it('fills the app fields from the records, in Italian formats', () => {
    expect(moduleValues(data, today)).toEqual({
      data_documento: '16/11/2026',
      appartamento: 'Casa Nord',
      locatore: 'user1',
      indirizzo: 'Via Inventata 1',
      posti: '2',
      dati_catastali: 'foglio 1, particella 2, sub 3',
      iban: 'IT00INVENTATO',
      inquilino: 'Anna Prova',
      posto: 'A',
      ingresso: '08/2026',
      uscita_prevista: '09/2027',
      affitto_mensile: '€ 300,00',
      forfait_mensile: '€ 80,00',
      canone_camera: '€ 380,00',
      tipo_contratto: '4+4',
      inizio_contratto: '10/2023',
      fine_contratto: '09/2027',
      durata_contratto_mesi: '48',
      firmato_il: '20/09/2023',
      codice_registrazione: 'COD-INVENTATO',
      registrato_il: '25/09/2023',
      regime_fiscale: 'cedolare',
      importo_caparra: '€ 500,00',
      // From 08/2026, the later of entry and start, to 09/2027 (R312).
      durata_residua_mesi: '14',
      // The advance of the contract in the month of the document (R312).
      acconto_spese_mensile: '€ 250,00',
    });
  });

  it('remaining duration from the later of entry and contract start, to the end (R312)', () => {
    // From 08/2026 to 09/2027: 14 months, whatever the day of the document.
    expect(moduleValues(data, isoDate('2026-07-20')).durata_residua_mesi).toBe('14');
    expect(moduleValues(data, today).durata_residua_mesi).toBe('14');
    // A tenancy before the start of the contract: from the start, 10/2023 to 09/2027.
    const early = TenancySchema.parse({ ...tenancy, from: '2023-09' });
    expect(moduleValues({ ...data, tenancy: early }, today).durata_residua_mesi).toBe('48');
    // An entry after the end: nothing.
    const late = TenancySchema.parse({ ...tenancy, from: '2027-10', to: undefined });
    expect(moduleValues({ ...data, tenancy: late }, today)).not.toHaveProperty(
      'durata_residua_mesi',
    );
  });

  it('the advance of the contract in the month of the document; none before its first entry', () => {
    expect(moduleValues(data, isoDate('2026-09-30')).acconto_spese_mensile).toBe('€ 200,00');
    expect(moduleValues(data, isoDate('2023-09-30'))).not.toHaveProperty('acconto_spese_mensile');
  });

  it('fills the asked fields of the tenant card when it has them (R311)', () => {
    const card = TenantCardSchema.parse({
      id: 'ten-1',
      v: 1,
      rev: 1,
      taxCode: 'CODICE-PROVA',
      birthPlace: 'Città Inventata',
      birthDate: '2005-02-03',
      residence: 'Via Finta 2',
      idDocument: { number: 'DOC-PROVA', issuer: 'Comune Inventato', expiresOn: '2030-01-31' },
    });
    expect(moduleValues({ ...data, card }, today)).toMatchObject({
      codice_fiscale: 'CODICE-PROVA',
      luogo_nascita: 'Città Inventata',
      data_nascita: '03/02/2005',
      residenza: 'Via Finta 2',
      documento_numero: 'DOC-PROVA',
      documento_ente: 'Comune Inventato',
      documento_scadenza: '31/01/2030',
    });
    const typed = generateModule({
      kind: 'promessa',
      template: starterDocx('promessa'),
      data: { ...data, card },
      supplied: { codice_fiscale: 'ALTRO' },
      today,
      inflateRaw,
    });
    expect(typed).toEqual({
      status: 'refused',
      reason: 'field-from-app',
      fields: ['codice_fiscale'],
    });
  });

  it('an advance typed instead of the contract one needs a note printed in the document (R312)', () => {
    const run = (template: Uint8Array, supplied: Record<string, string>) =>
      generateModule({
        kind: 'aumento-prezzi',
        template,
        data,
        supplied: { nuovo_canone: 'x', ...supplied },
        today,
        inflateRaw,
      }).status;
    const withNote = docx([['{{nuovo_canone}} {{acconto_spese_mensile}} {{nota_acconto}}']]);
    const withoutNote = docx([['{{nuovo_canone}} {{acconto_spese_mensile}}']]);
    expect(run(withNote, { acconto_spese_mensile: '€ 30,00' })).toBe('refused');
    expect(run(withNote, { acconto_spese_mensile: '€ 30,00', nota_acconto: 'Accordo' })).toBe('ok');
    // A template without {{nota_acconto}} would lose the note: refused.
    expect(run(withoutNote, { acconto_spese_mensile: '€ 30,00', nota_acconto: 'Accordo' })).toBe(
      'refused',
    );
    // The contract advance needs no note.
    expect(run(withoutNote, {})).toBe('ok');
  });

  it('leaves out what the records do not have', () => {
    const bare = moduleValues(
      {
        apartment: ApartmentSchema.parse({ ...apartment, address: undefined, cadastre: undefined }),
        tenant,
        tenancy: TenancySchema.parse({
          ...tenancy,
          room: undefined,
          to: undefined,
          expectedDeposit: undefined,
        }),
        ibans: ['IT01', 'IT02'],
      },
      today,
    );
    expect(Object.keys(bare).sort()).toEqual([
      'affitto_mensile',
      'appartamento',
      'canone_camera',
      'data_documento',
      'forfait_mensile',
      'ingresso',
      'inquilino',
      'locatore',
      'posti',
    ]);
  });

  it('has no remaining duration when the tenancy starts after the contract end', () => {
    const late = TenancySchema.parse({ ...tenancy, from: '2027-10', to: undefined });
    expect(
      moduleValues({ ...data, tenancy: late }, isoDate('2027-01-01')).durata_residua_mesi,
    ).toBeUndefined();
  });

  it('only names app fields it knows', () => {
    expect(Object.keys(moduleValues(data, today)).every((k) => k in APP_FIELDS)).toBe(true);
  });
});

describe('generateModule', () => {
  const run = (template: Uint8Array, supplied: Record<string, string> = {}) =>
    generateModule({ kind: 'promessa', template, data, supplied, today, inflateRaw });

  it('fills app and asked fields', () => {
    const template = docx([['{{inquilino}} {{codice_fiscale}} {{canone_camera}}']]);
    const result = run(template, { codice_fiscale: 'XXXINVENTATO' });
    if (result.status !== 'ok') throw new Error(result.reason);
    expect(result).toMatchObject({ fields: 3, appFields: 2, askedFields: 1 });
    const body = readZip(result.bytes, inflateRaw).find((e) => e.path === 'word/document.xml');
    expect(new TextDecoder().decode(body?.data)).toContain('Anna Prova XXXINVENTATO € 380,00');
  });

  it('refuses a placeholder the module does not know', () => {
    expect(run(docx([['{{nome_a_caso}} {{saldo}}']]))).toEqual({
      status: 'refused',
      reason: 'unknown-fields',
      fields: ['nome_a_caso', 'saldo'],
    });
  });

  it('refuses supplied keys the module does not know with their count only', () => {
    // A tax code and a phone number written as keys by mistake: never echoed back.
    const result = run(docx([['{{inquilino}}']]), {
      rssmra80a01h501u: 'codice_fiscale',
      '3331234567': 'telefono',
    });
    expect(result).toEqual({ status: 'refused', reason: 'unknown-values', count: 2 });
    expect(JSON.stringify(result)).not.toMatch(/rssmra|333123/);
  });

  it('refuses a supplied value for a field the app already fills', () => {
    expect(run(docx([['{{inquilino}}']]), { inquilino: 'Altro' })).toEqual({
      status: 'refused',
      reason: 'field-from-app',
      fields: ['inquilino'],
    });
  });

  it('accepts a supplied value for an app field the records lack', () => {
    const noAddress = {
      ...data,
      apartment: ApartmentSchema.parse({ ...apartment, address: undefined }),
    };
    const result = generateModule({
      kind: 'restituzione',
      template: docx([['{{indirizzo}} {{saldo}}']]),
      data: noAddress,
      supplied: { indirizzo: 'Via Scritta 2', saldo: '€ 1,00' },
      today,
      inflateRaw,
    });
    expect(result).toMatchObject({ status: 'ok', appFields: 0, askedFields: 2 });
  });

  it('refuses missing values with the field names', () => {
    expect(run(docx([['{{codice_fiscale}} {{indirizzo}}']]))).toEqual({
      status: 'refused',
      reason: 'missing-fields',
      fields: ['codice_fiscale'],
    });
  });

  it('passes the template refusals through', () => {
    expect(run(new Uint8Array(3))).toMatchObject({ reason: 'bad-template' });
  });
});

describe('starterDocx', () => {
  it('is a template with every field of the module and no legal text', () => {
    for (const kind of MODULE_KINDS) {
      const result = docxPlaceholders(starterDocx(kind), inflateRaw);
      expect(result).toEqual({
        status: 'ok',
        fields: [...Object.keys(APP_FIELDS), ...ASKED_FIELDS[kind]].sort(),
      });
    }
  });

  it('fills with generateModule once every asked field is given', () => {
    const supplied = Object.fromEntries(ASKED_FIELDS.promessa.map((f) => [f, 'x']));
    const full = {
      ...supplied,
    };
    const result = generateModule({
      kind: 'promessa',
      template: starterDocx('promessa'),
      data,
      supplied: full,
      today,
      inflateRaw,
    });
    expect(result.status).toBe('ok');
  });
});

describe('tenantFolderPath and moduleFilePath (R494, plan 74, plan 94)', () => {
  // Plan 94: always Robin's own folder of the apartment, never a folder of the owners.
  const own = `${apartmentFolder(apartment.name)}/Contratti`;
  it('puts the folder in <Appartamento>/Contratti/<AAAA-AAAA>/Inquilini/<Nome>', () => {
    // From August 2026 with a start in October: the lease year 2025-2026.
    expect(tenantFolderPath(apartment, tenancy, tenant)).toBe(
      `${own}/2025-2026/Inquilini/Anna Prova`,
    );
    expect(tenantFolderPath(apartment, { from: yearMonth('2026-10') }, tenant)).toBe(
      `${own}/2026-2027/Inquilini/Anna Prova`,
    );
    // A start in January: still two years, as the Excel folder (R480).
    const january = { ...apartment, annualitaStart: { month: 1, day: 1 } };
    expect(tenantFolderPath(january, tenancy, tenant)).toBe(
      `${own}/2026-2027/Inquilini/Anna Prova`,
    );
    expect(tenantFolderPath({ ...apartment, name: 'CON' }, tenancy, { name: 'Zoë: è/ok?' })).toBe(
      'Appartamento_CON/Contratti/2025-2026/Inquilini/Zoë è ok',
    );
  });

  it('tells a path inside the apartment folder from one outside it (plan 94)', () => {
    const base = apartmentFolder(apartment.name);
    expect(inApartmentFolder(apartment, `${base}/Contratti/2025-2026/Inquilini/Anna`)).toBe(true);
    expect(inApartmentFolder(apartment, base)).toBe(false);
    expect(inApartmentFolder(apartment, `${base}-due/Contratti`)).toBe(false);
    expect(inApartmentFolder(apartment, 'Casa uno/04.Affitti/2025-2026/Inquilini/Anna')).toBe(
      false,
    );
    // Compared in NFC: an accent written in two ways is the same folder.
    const nfd = `${apartmentFolder('Città')}/Contratti`.normalize('NFD');
    expect(inApartmentFolder({ name: 'Città' }, nfd)).toBe(true);
  });

  it('keeps spaces and accents in a person folder, never what Windows forbids', () => {
    expect(personFolder('  Zoë  d’Arco ')).toBe('Zoë d’Arco');
    expect(personFolder('a<b>c:d"e|f?g*h')).toBe('a b c d e f g h');
    expect(personFolder('Anna.')).toBe('Anna');
    expect(personFolder('CON')).toBe('CON_');
    expect(personFolder('___')).toBe('');
    expect(personFolder('李 明')).toBe('李 明');
    expect(personFolder('a'.repeat(59) + '😀b')).toBe('a'.repeat(59) + '😀');
  });

  it('writes a form as <AAAAMMGG>_<Nome>__<modulo>.docx, the contract in <anno>/Contratto', () => {
    expect(moduleFilePath(data, 'conferma-cauzione', today)).toBe(
      `${own}/2025-2026/Inquilini/Anna Prova/20261116_Anna Prova__cauzione_conferma.docx`,
    );
    expect(
      moduleFilePath({ ...data, folder: `${own}/X/Inquilini/Anna` }, 'conferma-disdetta', today),
    ).toBe(`${own}/X/Inquilini/Anna/20261116_Anna Prova__conferma_disdetta.docx`);
    expect(moduleFilePath({ ...data, folder: 'altrove' }, 'contratto', today)).toBe(
      `${own}/2025-2026/Contratto/20261116_Anna Prova__contratto.docx`,
    );
  });

  it('reads back both styles of file name', () => {
    expect(moduleFileOf('20260926_Persona Uno__cauzione_conferma.pdf')).toEqual({
      on: '2026-09-26',
      kind: 'conferma-cauzione',
      signed: false,
    });
    expect(moduleFileOf('2026-11-16_subentro.docx')).toEqual({
      on: '2026-11-16',
      kind: 'subentro',
      signed: false,
    });
    expect(moduleFileOf('20261116__contratto.docx')).toEqual({
      on: '2026-11-16',
      kind: 'contratto',
      signed: false,
    });
    expect(moduleFileOf('20260926_Persona Uno__ricevuta.pdf')).toBeUndefined();
    expect(moduleFileOf('contratto.pdf')).toBeUndefined();
    expect(moduleFileOf('20261399_X__subentro.docx')).toBeUndefined();
    expect(moduleFileOf('2026-02-30_subentro.docx')).toBeUndefined();
  });

  it('knows signed names, free names and the text score', () => {
    const formText =
      'Il sottoscritto conferma di avere ricevuto la somma indicata a titolo di deposito cauzionale per la locazione dell appartamento, impegnandosi a restituirla alla fine del contratto salvo danni accertati';
    expect(moduleFileOf('20260926_Persona uno__cauzione_conferma_firmato.pdf')).toEqual({
      on: '2026-09-26',
      kind: 'conferma-cauzione',
      signed: true,
    });
    expect(moduleFileOf('20260926_Persona uno__cauzione_conferma.pdf')?.signed).toBe(false);
    expect(moduleFileOf('20260926_Persona uno__cauzione_conferma_firmato.docx')).toBeUndefined();
    expect(signedFileName('20260926_Persona uno__restituzione.docx')).toBe(
      '20260926_Persona uno__restituzione_firmato.pdf',
    );
    expect(freeName('a.pdf', new Set(['a.pdf', 'a (2).pdf']))).toBe('a (3).pdf');
    // A copy made by freeName is still a form (plan 76, I2).
    expect(moduleFileOf('20260926_Persona uno__restituzione (2).pdf')).toEqual({
      on: '2026-09-26',
      kind: 'restituzione',
      signed: false,
    });
    expect(moduleFileOf('20260926_Persona uno__restituzione_firmato (3).pdf')?.signed).toBe(true);
    expect(moduleFileOf('20260926_Persona uno__restituzione(2).pdf')).toBeUndefined();
    expect(formStem('2026-11-16_subentro.docx')).toBe('20261116__subentro');
    expect(formStem('20261001_Persona uno__restituzione (2).docx')).toBe(
      '20261001_Persona uno__restituzione',
    );
    expect(formStem('scan.pdf')).toBeUndefined();
    expect(signedFileName('2026-11-16_conferma-cauzione.docx')).toBe(
      '20261116__cauzione_conferma_firmato.pdf',
    );
    expect(freeName('b.pdf', new Set(['a.pdf']))).toBe('b.pdf');
    expect(textScore(formText + ' firma Persona uno', formText)).toBe(1);
    expect(textScore('Bonifico istantaneo 500,00', formText)).toBeLessThan(MATCH_THRESHOLD);
    expect(textScore('CAUZIONE città', 'cauzione citta')).toBe(0);
  });

  it('gives no path for a tenant name with no letter or digit', () => {
    expect(
      moduleFilePath({ ...data, tenant: { ...tenant, name: '___' } }, 'promessa', today),
    ).toBeUndefined();
    expect(tenantFolderPath(apartment, tenancy, { name: '___' })).toBeUndefined();
  });
});

describe('_archivio names (plan 77)', () => {
  it('isArchived', () => {
    expect(isArchived('Ricevuta proroga_archivio.pdf')).toBe(true);
    expect(isArchived('X_ARCHIVIO (2).pdf')).toBe(true);
    expect(isArchived('archivio.pdf')).toBe(false);
    expect(isArchived('X_archivio_firmato.pdf')).toBe(false);
  });
  it('an archived signed form is not a form', () => {
    expect(
      moduleFileOf('20260926_Persona uno__cauzione_conferma_firmato_archivio.pdf'),
    ).toBeUndefined();
  });
});
