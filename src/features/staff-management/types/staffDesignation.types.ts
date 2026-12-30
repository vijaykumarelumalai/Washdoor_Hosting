import type { PagedResponse } from '../../../types/api.types';

export interface StaffDesignationDto {
  id: string;
  tenantId?: string;
  designationCode: string;
  name: string;
  description?: string;
  defaultCrmAccess: string;
  active?: boolean;
  version: number;
  createdAt?: string;
  createdBy?: string;
}

export interface CreateStaffDesignationRequest {
  designationCode: string;
  name: string;
  defaultCrmAccess: string;
  description?: string;
  active?: boolean;
}

export interface UpdateStaffDesignationRequest extends Partial<CreateStaffDesignationRequest> {
  rowVersion?: number;
}

export type StaffDesignationPage = PagedResponse<StaffDesignationDto>;
