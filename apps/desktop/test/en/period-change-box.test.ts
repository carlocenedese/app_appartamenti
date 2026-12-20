import { describe, expect, it, vi } from 'vitest';
import { periodChangeBox, periodChangeGuard } from '../../src/period-change-box';
import type { PeriodChange } from '../../src/apartment-new-data';

const change: PeriodChange = {
  blocking: false,
  recoveries: [
    {
      id: 'r1',
      text: 'Recovery of € 50,00 of 15/11/2026, in the period «2026-27»',
      periodLabel: '2026-27',
      lost: true,
      choices: ['2026-27, 1° semestre'],
    },
    {
      id: 'r2',
      text: 'Recovery of € 20,00, in the period «2025-26»',
      periodLabel: '2025-26',
      lost: false,
      months: 'from October 2025 to March 2026',
      choices: [],
    },
  ],
  closings: [{ periodLabel: '2024-25', href: '#/x' }],
  relabels: [{ from: '2023-24', to: '2023-24, 1° semestre' }],
  files: ['A/Excel/a.xlsx', 'A/Excel/b.xlsx'],
};

describe('what depends on the periods, in English', () => {
  it('the lines of the box and the yes', () => {
    const box = document.createElement('div');
    const yes = document.createElement('input');
    box.append(...periodChangeBox(change, new Map(), yes));
    expect(box.querySelector('.field-help')?.textContent).toBe(
      'With the new periods this changes: settle it here, it is saved with the change.',
    );
    const lines = [...box.querySelectorAll('li')].map((li) => li.textContent);
    expect(lines).toEqual([
      'Recovery of € 50,00 of 15/11/2026, in the period «2026-27» · the period will no longer exist: Choose the new periodMove to «2026-27, 1° semestre»',
      'Recovery of € 20,00, in the period «2025-26» · the period will have other months, from October 2025 to March 2026: Stay in «2025-26»',
      'Closing of the period «2024-25»: it keeps the period it was made with, so while it is there the change cannot be made. Leave the periods as they are. Open the settlement 2024-25',
      'The closing of «2023-24» becomes «2023-24, 1° semestre»: same months.',
      'They stay where they are, they are not moved: A/Excel/a.xlsx, A/Excel/b.xlsx.',
    ]);
    expect(box.querySelector('select')?.getAttribute('aria-label')).toBe(
      'New period for: Recovery of € 50,00 of 15/11/2026, in the period «2026-27»',
    );
    expect(box.querySelector('.field-check span')?.textContent).toBe(
      'I confirm: what stays is fine as it is',
    );
  });

  it('the refusals of the guard before saving', async () => {
    const save = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Saved.' }));
    const guard = periodChangeGuard<object>({
      yesId: 'x',
      check: () => Promise.resolve(change),
      save,
      blocked: 'Blocked.',
    });
    document.body.replaceChildren(guard.box);
    expect((await guard.run({})).text).toBe(
      'Look at what depends on the previous periods, then save again.',
    );
    expect((await guard.run({})).text).toBe(
      'Choose the new period of the recoveries whose period will no longer exist.',
    );
    const select = guard.box.querySelector('select');
    if (select === null) throw new Error('no select');
    select.value = '2026-27, 1° semestre';
    expect((await guard.run({})).text).toBe(
      'Look at what depends on the previous periods and tick the confirmation.',
    );
    expect(save).not.toHaveBeenCalled();
  });
});
