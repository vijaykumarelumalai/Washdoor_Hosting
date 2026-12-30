import type { PagedRequest, PagedResponse } from '../../../types/api.types.ts';

export interface EmployeeDto {
  id: string;
  tenantId?: string;
  employeeCode: string;
  fullName: string;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  referenceName?: string;
  referencePhone?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  departmentId?: string;
  designationId?: string;
  primaryStoreId?: string;
  userId?: string;
  defaultShiftId?: string;
  employmentType?: string;
  employmentStatus?: string;
  joinDate?: string;
  exitDate?: string;
  workHistory?: string;
  weeklyOffDays?: string;
  staffCategory?: string;
  serviceZone?: string;
  city?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  crmAccessEnabled?: boolean;
  notes?: string;
  active?: boolean;
  version: number;
  createdAt?: string;
  createdBy?: string;
  lastModifiedAt?: string;
}

export interface CreateEmployeeRequest {
  employeeCode: string;
  fullName: string;
  phone: string;
  departmentId: string;
  designationId: string;
  primaryStoreId: string;
  employmentType: string;
  employmentStatus: string;
  joinDate: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  referenceName?: string;
  referencePhone?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  userId?: string;
  defaultShiftId?: string;
  exitDate?: string;
  workHistory?: string;
  weeklyOffDays?: string;
  staffCategory?: string;
  serviceZone?: string;
  city?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  crmAccessEnabled?: boolean;
  notes?: string;
  active?: boolean;
}

export interface UpdateEmployeeRequest extends Partial<CreateEmployeeRequest> {
  rowVersion: number;
  clearDesignation?: boolean; clearDepartment?: boolean;
}

export interface UpdateEmployeeStatusRequest {
  employmentStatus: string;
  rowVersion: number;
  active?: boolean;
}

export interface EmployeeListFilters extends PagedRequest {
  departmentId?: string;
  designationId?: string;
  storeId?: string;
  employmentStatus?: string;
  employmentType?: string;
}

export type EmployeePage = PagedResponse<EmployeeDto>;

export function toEmployeeFilterQuery(filters: EmployeeListFilters): string {
  const params = new URLSearchParams();
  if (filters.pageNumber !== undefined) params.set('pageNumber', String(filters.pageNumber));
  if (filters.pageSize !== undefined) params.set('pageSize', String(filters.pageSize));
  if (filters.search) params.set('search', filters.search);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.sortDescending !== undefined) params.set('sortDescending', String(filters.sortDescending));
  if (filters.departmentId) params.set('departmentId', filters.departmentId);
  if (filters.designationId) params.set('designationId', filters.designationId);
  if (filters.storeId) params.set('storeId', filters.storeId);
  if (filters.employmentStatus) params.set('employmentStatus', filters.employmentStatus);
  if (filters.employmentType) params.set('employmentType', filters.employmentType);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export interface StaffAuditDto {
  id: string;
  at: string;
  action: string;
  target: string;
  detail: string;
  who: string;
  entityName?: string;
  entityId?: string;
  employeeId?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
}

export interface StaffAuditListFilters extends PagedRequest {
  action?: string;
}

export type StaffAuditPage = PagedResponse<StaffAuditDto>;

export function toStaffAuditFilterQuery(filters: StaffAuditListFilters): string {
  const params = new URLSearchParams();
  if (filters.pageNumber !== undefined) params.set('pageNumber', String(filters.pageNumber));
  if (filters.pageSize !== undefined) params.set('pageSize', String(filters.pageSize));
  if (filters.search) params.set('search', filters.search);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.sortDescending !== undefined) params.set('sortDescending', String(filters.sortDescending));
  if (filters.action) params.set('action', filters.action);
  const query = params.toString();
  return query ? `?${query}` : '';
}
