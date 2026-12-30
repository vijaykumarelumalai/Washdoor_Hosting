import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import type { EmployeePfProfileDto, UpdatePfProfileRequest } from '../types/employeeStatutory.types';

export async function getPfProfile(employeeId: string): Promise<EmployeePfProfileDto> {
  const response = await apiClient.get(staffApiPath(`/employees/${encodeURIComponent(employeeId)}/pf-profile`));
  return apiObject<EmployeePfProfileDto>(response);
}

export async function updatePfProfile(
  employeeId: string,
  body: UpdatePfProfileRequest,
): Promise<EmployeePfProfileDto> {
  const response = await apiClient.put(
    staffApiPath(`/employees/${encodeURIComponent(employeeId)}/pf-profile`),
    body,
  );
  return apiObject<EmployeePfProfileDto>(response);
}
