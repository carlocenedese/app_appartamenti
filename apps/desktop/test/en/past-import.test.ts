import { describe, expect, it, vi } from 'vitest';
import type { StatementCell } from '@bollette/core';
import { pastImportPanel } from '../../src/past-import';
import { readPastFile } from '../../src/past-import-data';
import type { PastFile } from '../../src/past-import-data';
import { infoText } from '../helpers/info';

const s = (v: string): StatementCell => ({ t: 's', v });
const n = (v: string): StatementCell => ({ t: 'n', v });
const TABLE = {
  v: 1,
  sheets: [
    {
      name: 'RegistroBollette 2022-2023',
      rows: [
        [s('Bolletta'), s('Tipo bolletta'), s('Importo'), s('Periodo bolletta')],
        [s('F-1'), s('Gas'), n('90'), s('Ott - Nov 2022')],
      ],
    },
    { name: 'Affitti Versati', rows: [] },
  ],
};

describe('«Importa annualità conclusa» in English', () => {
  it('the panel, the sheets read and the heads', () => {
    const file = readPastFile('Past.xlsx', TABLE) as PastFile;
    const panel = pastImportPanel(file, { run: vi.fn(), toast: vi.fn(), reload: vi.fn() }, vi.fn());
    document.body.replaceChildren(panel);
    expect(infoText(panel, 'About Import a finished lease year')).toBe(
      'Robin keeps it closed and read-only: it goes into no settlement or calculation, only into Past periods and the comparison of consumption. It can be undone from History.',
    );
    expect([...panel.querySelectorAll('.past-sheets li')].map((li) => li.textContent)).toEqual([
      'RegistroBollette 2022-2023: 1 bill read',
      'Affitti Versati: not read',
    ]);
    expect(panel.textContent).toContain('Read from Past.xlsx');
    expect([...panel.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual([
      'Leave out',
      'Row',
      'Code',
      'Type',
      'Amount',
      'Final amount',
      'Issued on',
      'Due date',
      'Period',
    ]);
    expect(panel.textContent).toContain(
      'Robin proposes the months from the first to the last bill read: correct them if needed.',
    );
  });
});
