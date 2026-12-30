import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import type { EmployeeCompensationProfileDto, UpdateCompensationRequest } from '../types/employeeCompensation.types';

export async function getCompensation(employeeId: string): Promise<EmployeeCompensationProfileDto> {
  const response = await apiClient.get(staffApiPath(`/employees/${encodeURIComponent(employeeId)}/compensation`));
  return apiObject<EmployeeCompensationProfileDto>(response);
}

export async function updateCompensation(
  employeeId: string,
  body: UpdateCompensationRequest,
): Promise<EmployeeCompensationProfileDto> {
  const response = await apiClient.put(
    staffApiPath(`/employees/${encodeURIComponent(employeeId)}/compensation`),
    body,
  );
  return apiObject<EmployeeCompensationProfileDto>(response);
}
