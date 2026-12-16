import { apiClient } from './apiClient';
import type { PayrollEmployee } from '../../features/payroll/payroll.types';

interface ApiEmployee {
  id: string;
  employeeCode: string;
  name: string;
  branchId: string | null;
  departmentId: string | null;
  shiftId: string | null;
  model: string;
  rate: number;
  otRate: number;
  allowance: number;
  statutory: boolean;
  status: string;
  joinedDate: string | null;
  notes: string | null;
}

interface ApiNameItem {
  id: string;
  name: string;
}

interface ApiPeriodDto {
  id: string;
  startDate: string;
  endDate: string;
  status: string;
  finalizedAt?: string | null;
}

interface ApiWorkDto {
  employeeId: string;
  presentDays: number | string;
  absentDays: number | string;
  paidDays: number | string;
  hours: number | string;
  units: number | string;
  srcPresentDays: number | string;
  srcAbsentDays: number | string;
  srcPaidDays: number | string;
  srcHours: number | string;
  srcUnits: number | string;
  overrideReason?: string | null;
}

type ApiListResponse<T> = T[] | { items?: T[] };

function unwrapList<T>(res: ApiListResponse<T>): T[] {
  return Array.isArray(res) ? res : (res.items ?? []);
}

export async function fetchEmployees(pageNumber = 1, pageSize = 15): Promise<PayrollEmployee[]> {
  const res = (await apiClient.get(
    `/payroll/employees?pageNumber=${pageNumber}&pageSize=${pageSize}`,
  )) as { items: ApiEmployee[] };

  return res.items.map((e) => ({
    id: e.id,
    code: e.employeeCode,
    name: e.name,
    branch: e.branchId ?? '',
    department: e.departmentId ?? undefined,
    shift: e.shiftId ?? undefined,
    model: e.model as PayrollEmployee['model'],
    rate: e.rate,
    otRate: e.otRate,
    allowance: e.allowance,
    statutory: e.statutory,
    status: e.status as PayrollEmployee['status'],
    active: e.status === 'Active',
    joined: e.joinedDate ?? undefined,
    notes: e.notes ?? '',
  }));
}

export async function fetchNames(kind: 'branches' | 'departments'): Promise<Record<string, string>> {
  const res = (await apiClient.get(`/payroll/${kind}?pageNumber=1&pageSize=100`)) as ApiListResponse<ApiNameItem>;
  const list = unwrapList(res);
  return Object.fromEntries(list.map((x) => [x.id, x.name]));
}

export interface ApiPeriodRow {
  id: string;
  start: string;
  end: string;
  status: 'Open' | 'Finalized';
  finalizedAt?: string;
}

export async function fetchPeriods(): Promise<ApiPeriodRow[]> {
  const res = (await apiClient.get('/payroll/periods?pageNumber=1&pageSize=100')) as ApiListResponse<ApiPeriodDto>;
  const list = unwrapList(res);
  return list.map((x) => ({
    id: x.id,
    start: x.startDate,
    end: x.endDate,
    status: x.status === 'Finalized' ? 'Finalized' : 'Open',
    finalizedAt: x.finalizedAt ? new Date(x.finalizedAt).toLocaleString() : undefined,
  }));
}

export interface ApiWork {
  employeeId: string;
  present: number;
  absent: number;
  paid: number;
  hours: number;
  units: number;
  src: { present: number; absent: number; paid: number; hours: number; units: number };
  overrideReason: string | null;
}

export async function fetchWorkRecords(periodId: string): Promise<ApiWork[]> {
  const res = (await apiClient.get(`/payroll/periods/${periodId}/work-records`)) as ApiListResponse<ApiWorkDto>;
  const list = unwrapList(res);
  return list.map((x) => ({
    employeeId: x.employeeId,
    present: Number(x.presentDays),
    absent: Number(x.absentDays),
    paid: Number(x.paidDays),
    hours: Number(x.hours),
    units: Number(x.units),
    src: {
      present: Number(x.srcPresentDays),
      absent: Number(x.srcAbsentDays),
      paid: Number(x.srcPaidDays),
      hours: Number(x.srcHours),
      units: Number(x.srcUnits),
    },
    overrideReason: x.overrideReason ?? null,
  }));
}

export async function findApiPeriodId(start: string, end: string): Promise<string | null> {
  const list = await fetchPeriods();
  return list.find((x) => x.start === start && x.end === end)?.id ?? null;
}

export async function updateWorkRecord(
  periodId: string,
  empId: string,
  vals: { present: number; absent: number; paid: number; hours: number; units: number },
  overrideReason: string,
): Promise<void> {
  await apiClient.put(`/payroll/periods/${periodId}/work-records/${empId}`, {
    presentDays: vals.present,
    absentDays: vals.absent,
    paidDays: vals.paid,
    hours: vals.hours,
    units: vals.units,
    overrideReason,
  });
}

export async function importAttendance(
  periodId: string,
  items: { employeeId: string; present: number; absent: number; paid: number; hours: number; units: number }[],
): Promise<void> {
  await apiClient.post(
    `/payroll/periods/${periodId}/work-records/import-attendance`,
    items.map((x) => ({
      employeeId: x.employeeId,
      presentDays: x.present,
      absentDays: x.absent,
      paidDays: x.paid,
      hours: x.hours,
      units: x.units,
    })),
  );
}

export async function createPeriod(startDate: string, endDate: string): Promise<ApiPeriodRow> {
  const x = (await apiClient.post('/payroll/periods', { startDate, endDate })) as ApiPeriodDto;
  return {
    id: x.id,
    start: x.startDate,
    end: x.endDate,
    status: x.status === 'Finalized' ? 'Finalized' : 'Open',
    finalizedAt: x.finalizedAt ? new Date(x.finalizedAt).toLocaleString() : undefined,
  };
}

export async function finalizePeriod(periodId: string): Promise<ApiPeriodRow> {
  const x = (await apiClient.post(`/payroll/periods/${periodId}/finalize`, {})) as ApiPeriodDto;
  return {
    id: x.id,
    start: x.startDate,
    end: x.endDate,
    status: 'Finalized',
    finalizedAt: x.finalizedAt ? new Date(x.finalizedAt).toLocaleString() : new Date().toLocaleString(),
  };
}

export async function reopenPeriod(periodId: string): Promise<ApiPeriodRow> {
  const x = (await apiClient.post(`/payroll/periods/${periodId}/reopen`, {})) as ApiPeriodDto;
  return {
    id: x.id,
    start: x.startDate,
    end: x.endDate,
    status: 'Open',
  };
}

export async function deletePeriod(periodId: string): Promise<void> {
  await apiClient.delete(`/payroll/periods/${periodId}`);
}
