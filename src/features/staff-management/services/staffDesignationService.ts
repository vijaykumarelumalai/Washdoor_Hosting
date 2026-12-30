import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import { toPageQuery } from '../../../types/api.types';
import type { PagedRequest } from '../../../types/api.types';
import type {
  CreateStaffDesignationRequest,
  StaffDesignationDto,
  StaffDesignationPage,
  UpdateStaffDesignationRequest,
} from '../types/staffDesignation.types';

export async function listStaffDesignations(request: PagedRequest = {}): Promise<StaffDesignationPage> {
  const response = await apiClient.get(staffApiPath(`/staff-designations${toPageQuery(request)}`));
  return apiObject<StaffDesignationPage>(response);
}

export async function listAllStaffDesignations(): Promise<StaffDesignationDto[]> {
  const pageSize = 100;
  const first = await listStaffDesignations({ pageNumber: 1, pageSize });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await listStaffDesignations({ pageNumber: page, pageSize });
    items.push(...next.items);
  }
  return items;
}

export async function getStaffDesignation(id: string): Promise<StaffDesignationDto> {
  const response = await apiClient.get(staffApiPath(`/staff-designations/${encodeURIComponent(id)}`));
  return apiObject<StaffDesignationDto>(response);
}

export async function createStaffDesignation(body: CreateStaffDesignationRequest): Promise<StaffDesignationDto> {
  const response = await apiClient.post(staffApiPath('/staff-designations'), body);
  return apiObject<StaffDesignationDto>(response);
}

export async function updateStaffDesignation(
  id: string,
  body: UpdateStaffDesignationRequest,
): Promise<StaffDesignationDto> {
  const response = await apiClient.put(staffApiPath(`/staff-designations/${encodeURIComponent(id)}`), body);
  return apiObject<StaffDesignationDto>(response);
}

export async function deleteStaffDesignation(id: string): Promise<void> {
  await apiClient.delete(staffApiPath(`/staff-designations/${encodeURIComponent(id)}`));
}
