/**
 * Plan 95: an invented «Lista bollette e conguagli» written as a real `.xlsx`, read by the Python
 * reader of the app (`python -I -m bollette_pdf table`) and then by `readPastWorkbook`, as the app
 * does. Skipped without a Python that runs `bollette_pdf`, except with REQUIRE_PYTHON=1.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { StatementTableSchema, cents, isoDate, readPastWorkbook, writeXlsx } from '../src/index';
import type { XlsxCell } from '../src/index';
import { pythonAvailability, runPython } from './helpers/python-extract';

const availability = pythonAvailability();
const t = (value: string): XlsxCell => ({ kind: 'text', value });
const euro = (n: number): XlsxCell => ({ kind: 'euro', value: cents(n) });
const date = (d: string): XlsxCell => ({ kind: 'date', value: isoDate(d) });

describe.skipIf(!availability.available)('an old Excel through the Python reader', () => {
  let root = '';
  let file = '';

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'bollette-vecchie-'));
    file = join(root, 'Lista bollette e conguagli_prova.xlsx');
    writeFileSync(
      file,
      writeXlsx({
        sheets: [
          {
            name: 'RegistroBollette 2023-2024',
            rows: [
              [t('Ultimo aggiornamento'), date('2024-10-02')],
              [
                t('Bolletta'),
                t('Tipo bolletta'),
                t('Importo'),
                t('Commissione banca'),
                t('Importo finale'),
                t('Data emissione'),
                t('Periodo bolletta'),
                t('Link'),
              ],
              [
                t('FINTO-9'),
                t('Enel'),
                euro(8450),
                euro(80),
                euro(8530),
                date('2023-12-05'),
                t('Ott - Nov 2023'),
                t('https://esempio.invalid/f'),
              ],
              [null, t('Internet'), euro(2500), null, null, null, t('Dicembre-23')],
            ],
          },
          {
            name: 'Conguagli',
            rows: [
              [t('Inquilini'), t('Camera'), t('Conguaglio da versare')],
              [t('Mario Prova'), t('Singola'), euro(-1250)],
            ],
          },
        ],
      }),
    );
  });

  afterAll(() => {
    if (root !== '') rmSync(root, { recursive: true, force: true });
  });

  it('reads the bills and the settlement rows', async () => {
    const output = await runPython(['-I', '-m', 'bollette_pdf', 'table', file], { cwd: root });
    const read = readPastWorkbook(StatementTableSchema.parse(JSON.parse(output)));
    expect(read.bills).toEqual([
      {
        row: 3,
        code: 'FINTO-9',
        type: 'Enel',
        category: 'elettricita',
        amount: 8450,
        fee: 80,
        finalAmount: 8530,
        issueDate: '2023-12-05',
        periodText: 'Ott - Nov 2023',
        from: '2023-10',
        to: '2023-11',
      },
      {
        row: 4,
        type: 'Internet',
        category: 'internet',
        amount: 2500,
        periodText: 'Dicembre-23',
        from: '2023-12',
        to: '2023-12',
      },
    ]);
    expect(read.settlements).toEqual([
      { row: 2, tenant: 'Mario Prova', room: 'Singola', due: -1250 },
    ]);
    expect(read.proposal).toEqual({ label: '2023', from: '2023-10', to: '2023-12' });
  }, 60_000);
});
