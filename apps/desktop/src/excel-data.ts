/**
 * «Excel» of an apartment (Figma 13, plan 62): the two files of one settlement period and whether
 * each is already there. Made again, a file is kept in `_app/excel_versioni` before the new one
 * takes its place (plan 90, R516); never another file.
 */
import { ApartmentSchema, excelFilePath, loadAll, ownersFilePath } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { excelPlace } from './bills-folder-data';
import { localStamp, writeConguaglioExcel } from './documents';
import { excelText, loadSettlementData } from './settlement-data';
import type { ActionOutcome, PeriodChoice, SettlementData, SettlementIo } from './settlement-data';
import type { TauriStore } from './tauri-store';

export interface ExcelFile {
  owners: boolean;
  /** Relative to the folder of the group. */
  path: string;
  exists: boolean;
  /** Where the tenants' file is written (plan 78): the year folder of the bills folder. */
  target?: string;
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
  const there = async (path: string) => (await store.newFileProblem(path)) === 'file-exists';
  const period = data.periods.find((p) => p.label === label);
  const old = excelFilePath(apartment, { label });
  const owners = ownersFilePath(apartment, { label });
  const files: ExcelFile[] = [
    period === undefined
      ? { owners: false, path: old, exists: await there(old) }
      : { owners: false, ...(await excelPlace(store, apartment, period)) },
    { owners: true, path: owners, exists: await there(owners) },
  ];
  return {
    status: 'loaded',
    view: { apartmentId: apartment.id, label, periods: data.periods, files },
  };
}

export async function writeExcel(
  io: Pick<SettlementIo, 'store' | 'clock'>,
  input: {
    apartmentId: string;
    periodLabel: string;
    owners: boolean;
    today: ISODate;
    /** The tenants' file only: where to write it instead of the old place. */
    path?: string;
  },
): Promise<ActionOutcome> {
  return excelText(await writeConguaglioExcel(io.store, { ...input, at: localStamp(io.clock()) }));
}
