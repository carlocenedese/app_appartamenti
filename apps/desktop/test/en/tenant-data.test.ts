import { describe, expect, it } from 'vitest';
import type { Cents, YearMonth } from '@bollette/core';
import { reminderText } from '../../src/tenant-data';
import { monthName } from '../../src/view-util';

describe('the reminder for the tenant with the screens in English (plan 106)', () => {
  it('stays fully Italian: months and «e»', () => {
    // The screens are in English here.
    expect(monthName('2026-10')).toBe('October 2026');
    expect(
      reminderText('Anna V.', [{ month: '2026-10' as YearMonth, amount: 48000 as Cents }]),
    ).toBe(
      'Ciao Anna,\nnon mi risulta ancora arrivato l’affitto di ottobre 2026 (€ 480,00).\nPuoi controllare? Se l’hai già pagato, mandami la ricevuta del bonifico.\nGrazie!',
    );
    expect(
      reminderText('Anna V.', [
        { month: '2026-09' as YearMonth, amount: 48000 as Cents },
        { month: '2026-10' as YearMonth, amount: 48000 as Cents },
        { month: '2026-11' as YearMonth, amount: 50000 as Cents },
      ]),
    ).toContain(
      'gli affitti di settembre 2026 (€ 480,00), ottobre 2026 (€ 480,00) e novembre 2026 (€ 500,00), in tutto € 1.460,00.',
    );
  });
});
