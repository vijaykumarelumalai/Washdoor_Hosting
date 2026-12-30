import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import type { EmployeeEsiProfileDto, UpdateEsiProfileRequest } from '../types/employeeStatutory.types';

export async function getEsiProfile(employeeId: string): Promise<EmployeeEsiProfileDto> {
  const response = await apiClient.get(staffApiPath(`/employees/${encodeURIComponent(employeeId)}/esi-profile`));
  return apiObject<EmployeeEsiProfileDto>(response);
}

export async function updateEsiProfile(
  employeeId: string,
  body: UpdateEsiProfileRequest,
): Promise<EmployeeEsiProfileDto> {
  const response = await apiClient.put(
    staffApiPath(`/employees/${encodeURIComponent(employeeId)}/esi-profile`),
    body,
  );
  return apiObject<EmployeeEsiProfileDto>(response);
}
