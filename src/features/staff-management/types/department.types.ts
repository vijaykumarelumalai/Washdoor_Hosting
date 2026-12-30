import type { PagedResponse } from '../../../types/api.types';

export interface DepartmentDto {
  id: string;
  tenantId?: string;
  departmentCode: string;
  name: string;
  description?: string;
  headEmployeeId?: string;
  active?: boolean;
  version: number;
  createdAt?: string;
  createdBy?: string;
}

export interface CreateDepartmentRequest {
  departmentCode: string;
  name: string;
  description?: string;
  headEmployeeId?: string;
  active?: boolean;
}

export interface UpdateDepartmentRequest extends Partial<CreateDepartmentRequest> {
  rowVersion?: number;
}

export type DepartmentPage = PagedResponse<DepartmentDto>;
