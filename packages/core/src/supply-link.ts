/** An apartment proposed for a supply, and what pointed to it. */
export interface ApartmentSuggestion {
  apartmentId: string;
  origin: 'catasto' | 'indirizzo';
}

export interface SupplyDraft {
  label: string;
  rows: { apartmentId: string; basisPoints: number }[];
  note: string;
}

/** Basis points as an Italian percentage with two decimals: 3333 -> «33,33%». */
function percent(basisPoints: number): string {
  return `${Math.trunc(basisPoints / 100)},${String(basisPoints % 100).padStart(2, '0')}%`;
}

/** One row per suggestion (100% for a single one); with none, one empty row to fill in. */
export function newDraft(label: string, suggested: { apartmentId: string }[]): SupplyDraft {
  const rows =
    suggested.length === 0
      ? [{ apartmentId: '', basisPoints: 0 }]
      : suggested.map((s) => ({
          apartmentId: s.apartmentId,
          basisPoints: suggested.length === 1 ? 10000 : 0,
        }));
  return { label, rows, note: '' };
}

export function draftTotal(draft: SupplyDraft): number {
  return draft.rows.reduce((sum, r) => sum + r.basisPoints, 0);
}

/** The first thing wrong with the draft, in Italian, or undefined when it can be saved. */
export function draftProblem(draft: SupplyDraft): string | undefined {
  if (draft.rows.length === 0) return 'Scegli almeno un appartamento.';
  if (draft.rows.some((r) => r.apartmentId === '')) return "Scegli l'appartamento di ogni riga.";
  if (new Set(draft.rows.map((r) => r.apartmentId)).size !== draft.rows.length) {
    return 'Lo stesso appartamento compare due volte.';
  }
  if (draft.rows.some((r) => !Number.isInteger(r.basisPoints) || r.basisPoints < 1)) {
    return 'Ogni riga deve avere almeno 0,01%.';
  }
  const total = draftTotal(draft);
  if (total < 10000) {
    return `Il totale è ${percent(total)}: manca il ${percent(10000 - total)}`;
  }
  if (total > 10000) {
    return `Il totale è ${percent(total)}: sono ${percent(total - 10000)} di troppo`;
  }
  return undefined;
}
