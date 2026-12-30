import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import type { SalaryPreviewRequest, StatutorySalaryPreviewDto } from '../types/statutoryRule.types';

export async function previewSalary(
  employeeId: string,
  body: SalaryPreviewRequest,
): Promise<StatutorySalaryPreviewDto> {
  const response = await apiClient.post(
    staffApiPath(`/employees/${encodeURIComponent(employeeId)}/salary-preview`),
    body,
  );
  return apiObject<StatutorySalaryPreviewDto>(response);
}
