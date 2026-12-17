export interface EmployeeSalaryRevisionDto {
  id: string;
  employeeId: string;
  tenantId?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  salaryType?: string;
  baseSalary: number;
  allowance?: number;
  otRate?: number;
  payMode?: string;
  workingDaysDivisor?: number;
  reason?: string;
  changedBy?: string;
  active?: boolean;
  version: number;
}

export interface CreateSalaryRevisionRequest {
  effectiveFrom: string;
  baseSalary: number;
  effectiveTo?: string;
  salaryType?: string;
  allowance?: number;
  otRate?: number;
  payMode?: string;
  workingDaysDivisor?: number;
  reason?: string;
}
