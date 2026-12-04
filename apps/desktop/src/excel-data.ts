/**
 * «Excel» of an apartment (Figma 13, plan 62): the two files of one settlement period and whether
 * each is already there. Writing one never replaces another (R403).
 */
import { ApartmentSchema, excelFilePath, loadAll, ownersFilePath } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { writeConguaglioExcel } from './documents';
import { excelText, loadSettlementData } from './settlement-data';
import type { ActionOutcome, PeriodChoice, SettlementData, SettlementIo } from './settlement-data';
import type { TauriStore } from './tauri-store';

export interface ExcelFile {
  owners: boolean;
  /** Relative to the folder of the group. */
  path: string;
  exists: boolean;
}

export interface ExcelView {
  apartmentId: string;
  label: string;
  periods: PeriodChoice[];
  files: ExcelFile[];
}

export type ExcelData =
  | { status: 'loaded'; view: ExcelView }
  | { status: Exclude<SettlementData['status'], 'loaded' | 'period-refused'> };

/** The period shown is the one «Conguaglio» shows; a period it cannot compute keeps its files. */
export async function loadExcelPage(
  store: TauriStore,
  query: { apartmentId: string; periodLabel?: string; today: ISODate },
): Promise<ExcelData> {
  const data = await loadSettlementData(store, query);
  if (data.status !== 'loaded' && data.status !== 'period-refused') return { status: data.status };
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === query.apartmentId,
  );
  if (apartment === undefined) return { status: 'missing' };
  const label = data.status === 'loaded' ? data.view.label : data.label;
  const files: ExcelFile[] = [];
  for (const owners of [false, true]) {
    const path = (owners ? ownersFilePath : excelFilePath)(apartment, { label });
    files.push({ owners, path, exists: (await store.newFileProblem(path)) === 'file-exists' });
  }
  return {
    status: 'loaded',
    view: { apartmentId: apartment.id, label, periods: data.periods, files },
  };
}

export async function writeExcel(
  io: Pick<SettlementIo, 'store'>,
  input: { apartmentId: string; periodLabel: string; owners: boolean; today: ISODate },
): Promise<ActionOutcome> {
  return excelText(await writeConguaglioExcel(io.store, input));
}
