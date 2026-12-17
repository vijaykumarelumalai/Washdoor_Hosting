import { apiClient } from './api/apiClient';
import { apiArray, apiObject } from './api/apiResponse';
import { staffApiPath } from '../app/config/staffApiConfig';
import type {
  CreateSalaryRevisionRequest,
  EmployeeSalaryRevisionDto,
} from '../types/employeeSalaryRevision.types';

function employeePath(employeeId: string): string {
  return `/employees/${encodeURIComponent(employeeId)}/salary-revisions`;
}

export async function listSalaryRevisions(employeeId: string): Promise<EmployeeSalaryRevisionDto[]> {
  const response = await apiClient.get(staffApiPath(employeePath(employeeId)));
  return apiArray<EmployeeSalaryRevisionDto>(response);
}

export async function createSalaryRevision(
  employeeId: string,
  body: CreateSalaryRevisionRequest,
): Promise<EmployeeSalaryRevisionDto> {
  const response = await apiClient.post(staffApiPath(employeePath(employeeId)), body);
  return apiObject<EmployeeSalaryRevisionDto>(response);
}
