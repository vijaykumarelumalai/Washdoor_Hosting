import type { Branch as AttBranch, Employee as AttEmployee } from '../features/attendance/attendance.types.ts';
import type { EProfile, EStatus, Model, PayrollEmployee } from '../features/payroll/payroll.types.ts';
import type { DepartmentDto } from '../types/department.types.ts';
import type { EmployeeDto } from '../types/employee.types.ts';
import type { EmployeeCompensationProfileDto } from '../types/employeeCompensation.types.ts';
import type { EmployeeEsiProfileDto, EmployeePfProfileDto } from '../types/employeeStatutory.types.ts';
import type { StaffDesignationDto } from '../types/staffDesignation.types.ts';
import { listAllDepartments } from './departmentService';
import { getCompensation } from './employeeCompensationService';
import { getEsiProfile } from './employeeEsiService';
import { getPfProfile } from './employeePfService';
import { listAllEmployees } from './employeeService';
import { listAllStaffDesignations } from './staffDesignationService';
import { listStores, type StoreOption } from './storeService.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_INDEX_MAP: Record<string, number> = {
  '0': 0, sun: 0, sunday: 0,
  '1': 1, mon: 1, monday: 1,
  '2': 2, tue: 2, tuesday: 2,
  '3': 3, wed: 3, wednesday: 3,
  '4': 4, thu: 4, thursday: 4,
  '5': 5, fri: 5, friday: 5,
  '6': 6, sat: 6, saturday: 6,
};

export interface StaffProfileBundle {
  employee: EmployeeDto;
  compensation: EmployeeCompensationProfileDto | null;
  pf: EmployeePfProfileDto | null;
  esi: EmployeeEsiProfileDto | null;
}

export interface LoadedStaffMasterData {
  stores: StoreOption[];
  departments: DepartmentDto[];
  designations: StaffDesignationDto[];
  employees: StaffProfileBundle[];
  attendanceBranches: AttBranch[];
  attendanceEmployees: AttEmployee[];
  payrollBranches: string[];
  payrollEmployees: PayrollEmployee[];
}

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function parseWeeklyOffDays(raw?: string | null): number[] | undefined {
  if (!raw || !raw.trim()) return undefined;
  const parsed = raw
    .split(/[,;|/\s]+/)
    .map(token => DAY_INDEX_MAP[token.trim().toLowerCase()])
    .filter((num): num is number => Number.isInteger(num));
  return parsed.length > 0 ? Array.from(new Set(parsed)).sort((a, b) => a - b) : undefined;
}

export function formatWeeklyOffDays(days: number[]): string {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return Array.from(new Set(days))
    .filter(d => d >= 0 && d <= 6)
    .sort((a, b) => a - b)
    .map(d => labels[d])
    .join(',');
}

export function mapSalaryTypeToModel(salaryType?: string): Model {
  const norm = (salaryType ?? '').trim().toLowerCase();
  if (norm === 'weekly') return 'weekly';
  if (norm === 'daily') return 'daily';
  if (norm === 'hourly') return 'hourly';
  if (norm === 'garment' || norm === 'garment-based') return 'garment';
  if (norm === 'delivery' || norm === 'delivery-based') return 'delivery';
  if (norm === 'contract') return 'contract';
  return 'monthly';
}

export function mapEmploymentStatus(employmentStatus?: string, active?: boolean): EStatus {
  if (active === false) return 'Inactive';
  return (employmentStatus ?? '').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';
}

function buildPayrollProfile(
  emp: EmployeeDto,
  comp: EmployeeCompensationProfileDto | null,
  pf: EmployeePfProfileDto | null,
  esi: EmployeeEsiProfileDto | null,
): EProfile {
  return {
    mobile: emp.phone ?? '',
    email: emp.email ?? '',
    dob: emp.dateOfBirth ?? '',
    address: emp.address ?? '',
    refName: emp.referenceName ?? '',
    refContact: emp.referencePhone ?? '',
    emergencyName: emp.emergencyName ?? '',
    emergencyContact: emp.emergencyPhone ?? '',
    payMode: comp?.payMode ?? 'Bank Transfer',
    divisor: comp?.workingDaysDivisor ?? 26,
    weekWorkingDaysDivisor: comp?.weekWorkingDaysDivisor,
    otMultiplier: comp?.otMultiplier,
    pfPercent: comp?.pfPercent,
    esiPercent: comp?.esiPercent,
    workHistory: emp.workHistory ?? '',
    pfApplicable: pf?.pfApplicable ? 'Yes' : 'No',
    pfUan: pf?.pfUan ?? '',
    pfMemberId: pf?.pfMemberId ?? '',
    esiApplicable: esi?.esiApplicable ? 'Yes' : 'No',
    esiNumber: esi?.esiNumber ?? '',
    bankName: comp?.bankName ?? '',
    accountHolder: comp?.accountHolder ?? '',
    accountNo: comp?.accountNumber ?? '',
    ifsc: comp?.ifscCode ?? '',
    bankBranch: comp?.bankBranch ?? '',
    upiApp: comp?.upiApp ?? '',
    upiId: comp?.upiId ?? '',
    upiMobile: comp?.upiMobile ?? '',
    docs: { idProof: '', addressProof: '', photo: '', resume: '' },
  };
}

async function safeSubResource<T>(loader: () => Promise<T>): Promise<T | null> {
  try {
    return await loader();
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 404 || status === 400) return null;
    return null;
  }
}

interface RawMasterBundle {
  stores: StoreOption[];
  departments: DepartmentDto[];
  designations: StaffDesignationDto[];
  bundles: StaffProfileBundle[];
}

const MASTER_BUNDLE_TTL_MS = 15000;
let cachedMasterBundle: { data: RawMasterBundle; loadedAt: number } | null = null;
let inFlightMasterBundle: Promise<RawMasterBundle> | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('washdoor:staff-changed', () => {
    cachedMasterBundle = null;
  });
}

async function fetchRawMasterBundle(force = false): Promise<RawMasterBundle> {
  if (!force && cachedMasterBundle && Date.now() - cachedMasterBundle.loadedAt < MASTER_BUNDLE_TTL_MS) {
    return cachedMasterBundle.data;
  }
  if (force || !inFlightMasterBundle) {
    const tracked = (async () => {
      const [stores, departments, designations, employeeDtos] = await Promise.all([
        listStores(),
        listAllDepartments(),
        listAllStaffDesignations(),
        listAllEmployees(),
      ]);

      const bundles: StaffProfileBundle[] = await Promise.all(
        employeeDtos.map(async employee => {
          const [compensation, pf, esi] = await Promise.all([
            safeSubResource(() => getCompensation(employee.id)),
            safeSubResource(() => getPfProfile(employee.id)),
            safeSubResource(() => getEsiProfile(employee.id)),
          ]);
          return { employee, compensation, pf, esi };
        }),
      );

      const data: RawMasterBundle = { stores, departments, designations, bundles };
      cachedMasterBundle = { data, loadedAt: Date.now() };
      return data;
    })().finally(() => {
      if (inFlightMasterBundle === tracked) inFlightMasterBundle = null;
    });
    inFlightMasterBundle = tracked;
    return tracked;
  }
  return inFlightMasterBundle;
}

/**
 * Fetches authoritative Staff Management master data from backend endpoints
 * (`/employees`, `/store-settings`, `/departments`, `/staff-designations`,
 * and per-employee compensation/PF/ESI sub-resources) so Attendance and Payroll
 * never invoke duplicate master CRUD routes.
 */
export async function loadAuthoritativeMasterData(fallbackShiftId = '', force = false): Promise<LoadedStaffMasterData> {
  const { stores, departments, designations, bundles } = await fetchRawMasterBundle(force);

  const storeById = new Map<string, StoreOption>(stores.map(s => [s.id, s]));
  const deptById = new Map<string, DepartmentDto>(departments.map(d => [d.id, d]));
  const desigById = new Map<string, StaffDesignationDto>(designations.map(d => [d.id, d]));

  const attendanceBranches: AttBranch[] = stores.map(store => ({
    id: store.id,
    name: store.name,
  }));

  const payrollBranches: string[] = Array.from(
    new Set(stores.map(store => store.name.trim()).filter(Boolean)),
  );

  const attendanceEmployees: AttEmployee[] = bundles.map(({ employee, compensation }) => {
    const branchId = employee.primaryStoreId && storeById.has(employee.primaryStoreId)
      ? employee.primaryStoreId
      : (stores[0]?.id ?? employee.primaryStoreId ?? '');
    const deptName = (employee.departmentId ? deptById.get(employee.departmentId)?.name : undefined) ?? 'General';
    const roleName = (employee.designationId ? desigById.get(employee.designationId)?.name : undefined)
      ?? employee.staffCategory
      ?? 'Staff';
    const rawJoin = employee.joinDate;
    const joinDate = typeof rawJoin === 'string' && rawJoin.trim().length >= 10
      ? rawJoin.trim().slice(0, 10)
      : undefined;
    return {
      id: employee.id,
      code: employee.employeeCode,
      name: employee.fullName,
      branchId,
      dept: deptName,
      role: roleName,
      shiftId: employee.defaultShiftId || fallbackShiftId,
      joinDate,
      weeklyOff: parseWeeklyOffDays(employee.weeklyOffDays),
      rate: Number(compensation?.baseSalary ?? 0),
    };
  });

  const payrollEmployees: PayrollEmployee[] = bundles.map(({ employee, compensation, pf, esi }) => {
    const storeName = (employee.primaryStoreId ? storeById.get(employee.primaryStoreId)?.name : undefined) ?? '-';
    const deptName = (employee.departmentId ? deptById.get(employee.departmentId)?.name : undefined) ?? 'General';
    const model = mapSalaryTypeToModel(compensation?.salaryType);
    const rate = Number(compensation?.baseSalary ?? 0);
    const otRate = Number(compensation?.otRate ?? 0);
    const allowance = Number(compensation?.defaultAllowance ?? 0);
    const statutory = Boolean(pf?.pfApplicable || esi?.esiApplicable);
    return {
      id: employee.id,
      code: employee.employeeCode,
      name: employee.fullName,
      branchId: employee.primaryStoreId,
      branch: storeName,
      department: deptName,
      model,
      rate,
      otRate,
      allowance,
      statutory,
      notes: employee.notes ?? '',
      status: mapEmploymentStatus(employee.employmentStatus, employee.active),
      profile: buildPayrollProfile(employee, compensation, pf, esi),
    };
  });

  return {
    stores,
    departments,
    designations,
    employees: bundles,
    attendanceBranches,
    attendanceEmployees,
    payrollBranches,
    payrollEmployees,
  };
}

