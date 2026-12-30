import { apiClient } from '../../../services/api/apiClient';
import { apiArray, apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import type {
  CreatePerformanceReviewRequest,
  EmployeePerformanceReviewDto,
  UpdatePerformanceReviewRequest,
} from '../types/employeePerformance.types';

function employeePath(employeeId: string): string {
  return `/employees/${encodeURIComponent(employeeId)}/performance-reviews`;
}

export async function listPerformanceReviews(employeeId: string): Promise<EmployeePerformanceReviewDto[]> {
  const response = await apiClient.get(staffApiPath(employeePath(employeeId)));
  return apiArray<EmployeePerformanceReviewDto>(response);
}

export async function listAllPerformanceReviews(employeeIds: string[]): Promise<EmployeePerformanceReviewDto[]> {
  const pages = await Promise.all(employeeIds.map(id => listPerformanceReviews(id).catch(() => [])));
  return pages.flat();
}

export async function createPerformanceReview(
  employeeId: string,
  body: CreatePerformanceReviewRequest,
): Promise<EmployeePerformanceReviewDto> {
  const response = await apiClient.post(staffApiPath(employeePath(employeeId)), body);
  return apiObject<EmployeePerformanceReviewDto>(response);
}

export async function updatePerformanceReview(
  employeeId: string,
  reviewId: string,
  body: UpdatePerformanceReviewRequest,
): Promise<EmployeePerformanceReviewDto> {
  const response = await apiClient.put(
    staffApiPath(`${employeePath(employeeId)}/${encodeURIComponent(reviewId)}`),
    body,
  );
  return apiObject<EmployeePerformanceReviewDto>(response);
}
