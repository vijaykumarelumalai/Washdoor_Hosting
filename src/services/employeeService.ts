import { apiClient } from './api/apiClient';
import { apiObject } from './api/apiResponse';
import { staffApiPath } from '../app/config/staffApiConfig';
import type {
  CreateEmployeeRequest,
  EmployeeDto,
  EmployeeListFilters,
  EmployeePage,
  UpdateEmployeeRequest,
  UpdateEmployeeStatusRequest,
} from '../types/employee.types';
import { toEmployeeFilterQuery } from '../types/employee.types';

export async function listEmployees(filters: EmployeeListFilters = {}): Promise<EmployeePage> {
  const response = await apiClient.get(staffApiPath(`/employees${toEmployeeFilterQuery(filters)}`));
  return apiObject<EmployeePage>(response);
}

export async function listAllEmployees(filters: EmployeeListFilters = {}): Promise<EmployeeDto[]> {
  const pageSize = Math.min(Math.max(filters.pageSize ?? 100, 1), 100);
  const first = await listEmployees({ ...filters, pageNumber: 1, pageSize });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await listEmployees({ ...filters, pageNumber: page, pageSize });
    items.push(...next.items);
  }
  return items;
}

export async function getEmployee(id: string): Promise<EmployeeDto> {
  const response = await apiClient.get(staffApiPath(`/employees/${encodeURIComponent(id)}`));
  return apiObject<EmployeeDto>(response);
}

export async function createEmployee(body: CreateEmployeeRequest): Promise<EmployeeDto> {
  const response = await apiClient.post(staffApiPath('/employees'), body);
  return apiObject<EmployeeDto>(response);
}

export async function updateEmployee(id: string, body: UpdateEmployeeRequest): Promise<EmployeeDto> {
  const response = await apiClient.put(staffApiPath(`/employees/${encodeURIComponent(id)}`), body);
  return apiObject<EmployeeDto>(response);
}

export async function deleteEmployee(id: string): Promise<void> {
  await apiClient.delete(staffApiPath(`/employees/${encodeURIComponent(id)}`));
}

export async function updateEmployeeStatus(id: string, body: UpdateEmployeeStatusRequest): Promise<EmployeeDto> {
  const response = await apiClient.patch(staffApiPath(`/employees/${encodeURIComponent(id)}/status`), body);
  return apiObject<EmployeeDto>(response);
}
