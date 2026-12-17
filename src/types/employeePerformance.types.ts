export interface EmployeePerformanceReviewDto {
  id: string;
  employeeId: string;
  tenantId?: string;
  period: string;
  ordersCompleted?: number;
  onTimePercent?: number;
  qualityRating?: number;
  punctualityRating?: number;
  feedbackRating?: number;
  remarks?: string;
  rating?: number;
  active?: boolean;
  version: number;
}

export interface CreatePerformanceReviewRequest {
  period: string;
  ordersCompleted?: number;
  onTimePercent?: number;
  qualityRating?: number;
  punctualityRating?: number;
  feedbackRating?: number;
  remarks?: string;
}

export interface UpdatePerformanceReviewRequest extends Partial<CreatePerformanceReviewRequest> {
  rowVersion?: number;
}
