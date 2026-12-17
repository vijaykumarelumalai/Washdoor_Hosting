import { branchName } from '../attendance/attendanceEngine';
import type { AttendanceDb } from '../attendance/attendance.types';
import type { StaffDocument, StaffMember } from './staff.types';
import type { StoreOption } from '@/services/storeService';
import type { CreateEmployeeRequest, EmployeeDto, UpdateEmployeeRequest } from '@/types/employee.types';
import type { DepartmentDto } from '@/types/department.types';
import type { StaffDesignationDto } from '@/types/staffDesignation.types';
import type {
  EmployeeCompensationProfileDto,
  UpdateCompensationRequest,
} from '@/types/employeeCompensation.types';
import type {
  EmployeeEsiProfileDto,
  EmployeePfProfileDto,
  UpdateEsiProfileRequest,
  UpdatePfProfileRequest,
} from '@/types/employeeStatutory.types';
import type {
  CreateEmployeeDocumentRequest,
  EmployeeDocumentDto,
} from '@/types/employeeDocument.types';
import type { CreateSalaryRevisionRequest } from '@/types/employeeSalaryRevision.types';
import type { CreatePerformanceReviewRequest } from '@/types/employeePerformance.types';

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
  const local = branchName(db, branchId);
  if (local && local !== branchId) return local;
  return storeName(branchId, stores) || branchId;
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
    divisor: comp?.workingDaysDivisor ?? 26,
    otRate: comp?.otRate ?? 0,
    allowance: comp?.defaultAllowance ?? 0,
    pfApplicable: pf?.pfApplicable === true ? 'Yes' : 'No',
    pfUan: pf?.pfUan ?? '',
    pfMemberId: pf?.pfMemberId ?? '',
    esiApplicable: esi?.esiApplicable === true ? 'Yes' : 'No',
    esiNumber: esi?.esiNumber ?? '',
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

export function resolveReferenceIds(data: StaffEditData, hydration: StaffHydration): StaffReferenceIds {
  return {
    departmentId:
      hydration.departments.find(d => d.name.toLowerCase() === data.dept.trim().toLowerCase())?.id ?? data.dept,
    designationId:
      hydration.designations.find(d => d.name.toLowerCase() === data.role.trim().toLowerCase())?.id ?? data.role,
    primaryStoreId:
      hydration.stores.find(store => store.name.toLowerCase() === data.branchId.trim().toLowerCase())?.id ??
      data.branchId,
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
    defaultShiftId: data.shiftId || undefined,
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
    rowVersion,
  };
}

export function toCompensationRequest(data: StaffEditData, rowVersion: number): UpdateCompensationRequest {
  return {
    salaryType: data.salaryType,
    baseSalary: Number(data.baseSalary) || 0,
    payMode: data.payMode ?? 'Bank Transfer',
    workingDaysDivisor: Math.max(1, Number(data.divisor ?? 26) || 26),
    otRate: Math.max(0, Number(data.otRate ?? 0) || 0),
    defaultAllowance: Math.max(0, Number(data.allowance ?? 0) || 0),
    bankName: data.bankName.trim() || undefined,
    accountHolder: data.accountHolder?.trim() || undefined,
    accountNumber: data.accountNo.trim(),
    ifscCode: data.ifsc.trim().toUpperCase(),
    bankBranch: data.bankBranch?.trim() || undefined,
    upiApp: data.upiApp || undefined,
    upiId: data.upiId?.trim() || undefined,
    upiMobile: data.upiMobile?.trim() || undefined,
    rowVersion,
  };
}

export function toPfProfileRequest(data: StaffEditData, rowVersion: number): UpdatePfProfileRequest {
  return {
    pfApplicable: data.pfApplicable === 'Yes',
    pfUan: data.pfUan?.trim() || undefined,
    pfMemberId: data.pfMemberId?.trim() || undefined,
    rowVersion,
  };
}

export function toEsiProfileRequest(data: StaffEditData, rowVersion: number): UpdateEsiProfileRequest {
  return {
    esiApplicable: data.esiApplicable === 'Yes',
    esiNumber: data.esiNumber?.trim() || undefined,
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
    workingDaysDivisor: Math.max(1, Number(data.divisor ?? 26) || 26),
    reason: reason?.trim() || undefined,
  };
}

export function toPerformanceRequest(
  review: { period: string; orders: number; onTime: number; quality: number; punctuality: number; feedback: number; remarks: string },
): CreatePerformanceReviewRequest {
  return {
    period: review.period,
    ordersCompleted: review.orders,
    onTimePercent: review.onTime,
    qualityRating: review.quality,
    punctualityRating: review.punctuality,
    feedbackRating: review.feedback,
    remarks: review.remarks.trim() || undefined,
  };
}
