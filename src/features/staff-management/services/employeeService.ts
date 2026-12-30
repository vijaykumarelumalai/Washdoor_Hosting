import { apiClient } from '../../../services/api/apiClient.ts';
import { apiObject } from '../../../services/api/apiResponse.ts';
import { staffApiPath } from '../config/staffApiConfig.ts';
import type {
  CreateEmployeeRequest,
  EmployeeDto,
  EmployeeListFilters,
  EmployeePage,
  StaffAuditDto,
  StaffAuditListFilters,
  StaffAuditPage,
  UpdateEmployeeRequest,
  UpdateEmployeeStatusRequest,
} from '../types/employee.types.ts';
import { toEmployeeFilterQuery, toStaffAuditFilterQuery } from '../types/employee.types.ts';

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

export async function listStaffAuditLogs(
  filters: StaffAuditListFilters = {},
  requestOptions?: { timeoutMs?: number },
): Promise<StaffAuditPage> {
  const response = await apiClient.get(
    staffApiPath(`/employees/audit${toStaffAuditFilterQuery(filters)}`),
    requestOptions?.timeoutMs ? { timeoutMs: requestOptions.timeoutMs } : undefined,
  );
  return apiObject<StaffAuditPage>(response);
}

export async function listAllStaffAuditLogs(
  filters: StaffAuditListFilters = {},
  onProgress?: (partialItems: StaffAuditDto[]) => void,
  requestOptions?: { timeoutMs?: number },
): Promise<StaffAuditDto[]> {
  const pageSize = Math.min(Math.max(filters.pageSize ?? 100, 1), 100);
  const first = await listStaffAuditLogs({ ...filters, pageNumber: 1, pageSize }, requestOptions);
  const items = [...first.items];
  onProgress?.([...items]);
  const totalPages = Math.max(1, first.totalPages ?? 1);
  const BATCH_SIZE = 3;
  for (let start = 2; start <= totalPages; start += BATCH_SIZE) {
    const pageNumbers: number[] = [];
    for (let page = start; page < start + BATCH_SIZE && page <= totalPages; page += 1) {
      pageNumbers.push(page);
    }
    const batch = await Promise.allSettled(
      pageNumbers.map(pageNumber => listStaffAuditLogs({ ...filters, pageNumber, pageSize }, requestOptions)),
    );
    let anyLoaded = false;
    for (const res of batch) {
      if (res.status === 'fulfilled') {
        items.push(...res.value.items);
        anyLoaded = true;
      }
    }
    if (anyLoaded) onProgress?.([...items]);
    else break;
  }
  return items;
}
