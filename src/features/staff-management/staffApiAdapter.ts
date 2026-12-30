import { branchName } from './attendance/attendanceEngine';
import type { AttendanceDb } from './attendance/attendance.types';
import type { StaffDocument, StaffMember } from './staff.types';
import type { StoreOption } from '@/services/storeService';
import type { CreateEmployeeRequest, EmployeeDto, UpdateEmployeeRequest } from '@/features/staff-management/types/employee.types';
import type { DepartmentDto } from '@/features/staff-management/types/department.types';
import type { StaffDesignationDto } from '@/features/staff-management/types/staffDesignation.types';
import type {
  EmployeeCompensationProfileDto,
  UpdateCompensationRequest,
} from '@/features/staff-management/types/employeeCompensation.types';
import type {
  EmployeeEsiProfileDto,
  EmployeePfProfileDto,
  UpdateEsiProfileRequest,
  UpdatePfProfileRequest,
} from '@/features/staff-management/types/employeeStatutory.types';
import type {
  CreateEmployeeDocumentRequest,
  EmployeeDocumentDto,
} from '@/features/staff-management/types/employeeDocument.types';
import type { CreateSalaryRevisionRequest } from '@/features/staff-management/types/employeeSalaryRevision.types';
import type { CreatePerformanceReviewRequest } from '@/features/staff-management/types/employeePerformance.types';

export interface StaffHydration {
  departments: DepartmentDto[];
  designations: StaffDesignationDto[];
  stores: StoreOption[];
  compensation?: EmployeeCompensationProfileDto;
  pf?: EmployeePfProfileDto;
  esi?: EmployeeEsiProfileDto;
  documents?: EmployeeDocumentDto[];
}

export interface StaffReferenceIds {
  departmentId: string;
  designationId: string;
  primaryStoreId: string;
}

type StaffEditData = Omit<StaffMember, 'id'>;

type MaybeDate = string | undefined;

const asDate = (value: MaybeDate): string => (value && value.length >= 10 ? value.slice(0, 10) : '');
const asBoolean = (value: boolean | undefined): boolean => value === true;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function requireUuid(value: string, fieldLabel: string): string {
  const trimmed = value.trim();
  if (!isUuid(trimmed)) {
    throw new Error(`${fieldLabel} must be a valid backend record. Please reselect it.`);
  }
  return trimmed;
}

function optionalUuid(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return undefined;
  if (!isUuid(trimmed)) return undefined;
  return trimmed;
}

export function departmentName(id: string, departments: DepartmentDto[]): string {
  return departments.find(d => d.id === id)?.name ?? '';
}

export function designationName(id: string, designations: StaffDesignationDto[]): string {
  return designations.find(d => d.id === id)?.name ?? '';
}

export function storeName(id: string, stores: StoreOption[]): string {
  return stores.find(store => store.id === id)?.name ?? '';
}

export function staffBranchLabel(branchId: string, db: AttendanceDb, stores: StoreOption[]): string {
  const trimmed = branchId.trim();
  if (!trimmed) return '-';
  const store = storeName(trimmed, stores);
  if (store) return store;
  const local = branchName(db, trimmed);
  if (local && local !== trimmed) return local;
  return isUuid(trimmed) ? trimmed : '-';
}

export function toStaffMember(employee: EmployeeDto, hydration: StaffHydration): StaffMember {
  const comp = hydration.compensation;
  const pf = hydration.pf;
  const esi = hydration.esi;
  const documents = (hydration.documents ?? []).map<StaffDocument>(doc => ({
    type: doc.documentType,
    fileName: doc.fileName,
    expiry: asDate(doc.expiryDate),
    id: doc.id,
    storedFileId: doc.storedFileId,
    contentType: doc.contentType,
    fileSize: doc.fileSize,
  }));
  return {
    id: employee.id,
    code: employee.employeeCode,
    name: employee.fullName,
    phone: employee.phone ?? '',
    email: employee.email ?? '',
    dob: asDate(employee.dateOfBirth),
    gender: employee.gender ?? '',
    address: employee.address ?? '',
    refName: employee.referenceName ?? '',
    refPhone: employee.referencePhone ?? '',
    emergencyName: employee.emergencyName ?? '',
    emergencyPhone: employee.emergencyPhone ?? '',
    dept: departmentName(employee.departmentId ?? '', hydration.departments),
    role: designationName(employee.designationId ?? '', hydration.designations),
    branchId: employee.primaryStoreId ?? '',
    shiftId: employee.defaultShiftId ?? '',
    joinDate: asDate(employee.joinDate) ?? '',
    employmentType: (employee.employmentType ?? 'Full-time') as StaffMember['employmentType'],
    status: (employee.employmentStatus ?? 'Active') as StaffMember['status'],
    workHistory: employee.workHistory ?? '',
    salaryType: (comp?.salaryType ?? 'Monthly') as StaffMember['salaryType'],
    baseSalary: comp?.baseSalary ?? 0,
    payMode: comp?.payMode ?? 'Bank Transfer',
    divisor: comp?.workingDaysDivisor,
    weekWorkingDaysDivisor: comp?.weekWorkingDaysDivisor,
    otRate: comp?.otRate ?? 0,
    otMultiplier: comp?.otMultiplier,
    allowance: comp?.defaultAllowance ?? 0,
    pfApplicable: pf?.pfApplicable === true ? 'Yes' : 'No',
    pfUan: pf?.pfUan ?? '',
    pfMemberId: pf?.pfMemberId ?? '',
    pfPercent: comp?.pfPercent,
    esiApplicable: esi?.esiApplicable === true ? 'Yes' : 'No',
    esiNumber: esi?.esiNumber ?? '',
    esiPercent: comp?.esiPercent,
    bankName: comp?.bankName ?? '',
    accountHolder: comp?.accountHolder ?? '',
    accountNo: comp?.accountNumber ?? '',
    ifsc: comp?.ifscCode ?? '',
    bankBranch: comp?.bankBranch ?? '',
    upiApp: comp?.upiApp ?? '',
    upiId: comp?.upiId ?? '',
    upiMobile: comp?.upiMobile ?? '',
    crmAccess: asBoolean(employee.crmAccessEnabled),
    username: '',
    permissions: [],
    documents,
    rowVersion: employee.version,
    compensationVersion: comp?.version,
    pfVersion: pf?.version,
    esiVersion: esi?.version,
  };
}

export function resolveReferenceIds(
  data: StaffEditData,
  hydration: StaffHydration,
  allowUnassigned = false,
): StaffReferenceIds {
  const deptValue = data.dept.trim();
  const roleValue = data.role.trim();
  const branchValue = data.branchId.trim();

  const departmentId =
    hydration.departments.find(d => d.id === deptValue)?.id ??
    hydration.departments.find(d => d.name.toLowerCase() === deptValue.toLowerCase())?.id ??
    '';
  const designationId =
    hydration.designations.find(d => d.id === roleValue)?.id ??
    hydration.designations.find(d => d.name.toLowerCase() === roleValue.toLowerCase())?.id ??
    '';
  const primaryStoreId =
    hydration.stores.find(store => store.id === branchValue)?.id ??
    hydration.stores.find(store => store.name.toLowerCase() === branchValue.toLowerCase())?.id ??
    '';

  return {
    departmentId: allowUnassigned && !deptValue ? '' : requireUuid(departmentId, 'Department'),
    designationId: allowUnassigned && !roleValue ? '' : requireUuid(designationId, 'Role'),
    primaryStoreId: requireUuid(primaryStoreId, 'Branch'),
  };
}

export function toCreateEmployeeRequest(data: StaffEditData, ids: StaffReferenceIds): CreateEmployeeRequest {
  return {
    employeeCode: data.code.trim().toUpperCase(),
    fullName: data.name.trim(),
    phone: data.phone.trim(),
    email: data.email.trim() || undefined,
    dateOfBirth: asDate(data.dob) || undefined,
    gender: data.gender || undefined,
    address: data.address.trim() || undefined,
    referenceName: data.refName?.trim() || undefined,
    referencePhone: data.refPhone?.trim() || undefined,
    emergencyName: data.emergencyName.trim() || undefined,
    emergencyPhone: data.emergencyPhone.trim() || undefined,
    departmentId: ids.departmentId,
    designationId: ids.designationId,
    primaryStoreId: ids.primaryStoreId,
    userId: undefined,
    defaultShiftId: optionalUuid(data.shiftId),
    employmentType: data.employmentType,
    employmentStatus: data.status,
    joinDate: asDate(data.joinDate),
    workHistory: data.workHistory?.trim() || undefined,
    crmAccessEnabled: data.crmAccess,
    active: data.status !== 'Inactive',
  };
}

export function toUpdateEmployeeRequest(
  data: StaffEditData,
  ids: StaffReferenceIds,
  rowVersion: number,
): UpdateEmployeeRequest {
  return {
    ...toCreateEmployeeRequest(data, ids),
    designationId: ids.designationId || undefined, departmentId: ids.departmentId || undefined,
    rowVersion,
  };
}

export function isMaskedSecret(value: string | undefined | null): boolean {
  return typeof value === 'string' && (value.includes('*') || value.includes('•'));
}

export function toCompensationRequest(
  data: StaffEditData,
  rowVersion: number,
): UpdateCompensationRequest {
  const accountNumber = data.accountNo.trim();
  const parsedDivisor = Number(data.divisor);
  const parsedWeekDivisor = Number(data.weekWorkingDaysDivisor);
  return {
    salaryType: data.salaryType?.trim() || 'Monthly',
    baseSalary: Math.max(0, Number(data.baseSalary) || 0),
    payMode: data.payMode?.trim() || 'Bank Transfer',
    workingDaysDivisor: Number.isFinite(parsedDivisor) && parsedDivisor >= 1
      ? Math.max(1, Math.round(parsedDivisor)) : 26,
    weekWorkingDaysDivisor: Number.isFinite(parsedWeekDivisor) && parsedWeekDivisor >= 1
      ? Math.max(1, Math.round(parsedWeekDivisor)) : undefined,
    otRate: Math.max(0, Number(data.otRate ?? 0) || 0),
    otMultiplier: Number.isFinite(Number(data.otMultiplier)) && Number(data.otMultiplier) >= 0
      ? Number(data.otMultiplier) : undefined,
    pfPercent: Number.isFinite(Number(data.pfPercent)) && Number(data.pfPercent) >= 0
      ? Number(data.pfPercent) : undefined,
    esiPercent: Number.isFinite(Number(data.esiPercent)) && Number(data.esiPercent) >= 0
      ? Number(data.esiPercent) : undefined,
    defaultAllowance: Math.max(0, Number(data.allowance ?? 0) || 0),
    bankName: data.bankName.trim() || undefined,
    accountHolder: data.accountHolder?.trim() || undefined,
    accountNumber: isMaskedSecret(accountNumber) ? undefined : (accountNumber || undefined),
    ifscCode: data.ifsc.trim().toUpperCase() || undefined,
    bankBranch: data.bankBranch?.trim() || undefined,
    upiApp: data.upiApp || undefined,
    upiId: data.upiId?.trim() || undefined,
    upiMobile: data.upiMobile?.trim() || undefined,
    rowVersion,
  };
}

export function toPfProfileRequest(data: StaffEditData, rowVersion: number): UpdatePfProfileRequest {
  const uan = data.pfUan?.trim() || undefined;
  return {
    pfApplicable: data.pfApplicable === 'Yes',
    pfUan: isMaskedSecret(uan) ? undefined : uan,
    pfMemberId: data.pfMemberId?.trim() || undefined,
    rowVersion,
  };
}

export function toEsiProfileRequest(data: StaffEditData, rowVersion: number): UpdateEsiProfileRequest {
  const esiNumber = data.esiNumber?.trim() || undefined;
  return {
    esiApplicable: data.esiApplicable === 'Yes',
    esiNumber: isMaskedSecret(esiNumber) ? undefined : esiNumber,
    rowVersion,
  };
}

export function toDocumentRequest(doc: StaffDocument): CreateEmployeeDocumentRequest {
  if (!doc.storedFileId) throw new Error(`Upload the ${doc.type} file before saving.`);
  return {
    documentType: doc.type,
    fileName: doc.fileName,
    storedFileId: doc.storedFileId,
    contentType: doc.contentType,
    fileSize: doc.fileSize,
    expiryDate: asDate(doc.expiry) || undefined,
    clearExpiryDate: !doc.expiry || !String(doc.expiry).trim(),
    active: true,
  };
}

export function toSalaryRevisionRequest(data: StaffEditData, reason?: string): CreateSalaryRevisionRequest {
  return {
    effectiveFrom: asDate(data.joinDate) || new Date().toISOString().slice(0, 10),
    baseSalary: Number(data.baseSalary) || 0,
    salaryType: data.salaryType,
    allowance: Math.max(0, Number(data.allowance ?? 0) || 0),
    otRate: Math.max(0, Number(data.otRate ?? 0) || 0),
    payMode: data.payMode ?? 'Bank Transfer',
    workingDaysDivisor: Number.isFinite(Number(data.divisor)) && Number(data.divisor) >= 1
      ? Math.max(1, Number(data.divisor)) : undefined,
    reason: reason?.trim() || undefined,
  };
}

export function toPerformanceRequest(
  review: { period: string; orders: number; onTime: number; quality: number; punctuality: number; feedback: number; remarks: string; rowVersion?: number },
): CreatePerformanceReviewRequest & { rowVersion?: number } {
  return {
    period: review.period,
    ordersCompleted: review.orders,
    onTimePercent: review.onTime,
    qualityRating: review.quality,
    punctualityRating: review.punctuality,
    feedbackRating: review.feedback,
    remarks: review.remarks.trim() || undefined,
    ...(review.rowVersion !== undefined ? { rowVersion: review.rowVersion } : {}),
  };
}

