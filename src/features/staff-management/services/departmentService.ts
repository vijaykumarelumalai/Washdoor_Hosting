import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import { toPageQuery } from '../../../types/api.types';
import type {
  CreateDepartmentRequest,
  DepartmentDto,
  DepartmentPage,
  UpdateDepartmentRequest,
} from '../types/department.types';
import type { PagedRequest } from '../../../types/api.types';

export async function listDepartments(request: PagedRequest = {}): Promise<DepartmentPage> {
  const response = await apiClient.get(staffApiPath(`/departments${toPageQuery(request)}`));
  return apiObject<DepartmentPage>(response);
}

export async function listAllDepartments(): Promise<DepartmentDto[]> {
  const pageSize = 100;
  const first = await listDepartments({ pageNumber: 1, pageSize });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await listDepartments({ pageNumber: page, pageSize });
    items.push(...next.items);
  }
  return items;
}

export async function getDepartment(id: string): Promise<DepartmentDto> {
  const response = await apiClient.get(staffApiPath(`/departments/${encodeURIComponent(id)}`));
  return apiObject<DepartmentDto>(response);
}

export async function createDepartment(body: CreateDepartmentRequest): Promise<DepartmentDto> {
  const response = await apiClient.post(staffApiPath('/departments'), body);
  return apiObject<DepartmentDto>(response);
}

export async function updateDepartment(id: string, body: UpdateDepartmentRequest): Promise<DepartmentDto> {
  const response = await apiClient.put(staffApiPath(`/departments/${encodeURIComponent(id)}`), body);
  return apiObject<DepartmentDto>(response);
}

export async function deleteDepartment(id: string): Promise<void> {
  await apiClient.delete(staffApiPath(`/departments/${encodeURIComponent(id)}`));
}
