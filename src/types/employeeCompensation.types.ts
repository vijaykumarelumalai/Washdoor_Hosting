export interface EmployeeCompensationProfileDto {
  employeeId: string;
  tenantId?: string;
  salaryType?: string;
  baseSalary?: number;
  payMode?: string;
  workingDaysDivisor?: number;
  weekWorkingDaysDivisor?: number;
  otRate?: number;
  otMultiplier?: number;
  pfPercent?: number;
  esiPercent?: number;
  defaultAllowance?: number;
  bankName?: string;
  accountHolder?: string;
  accountNumber?: string;
  ifscCode?: string;
  bankBranch?: string;
  upiApp?: string;
  upiId?: string;
  upiMobile?: string;
  active?: boolean;
  version: number;
}

export interface UpdateCompensationRequest {
  salaryType: string;
  baseSalary: number;
  payMode: string;
  accountNumber?: string;
  ifscCode?: string;
  rowVersion: number;
  workingDaysDivisor?: number;
  weekWorkingDaysDivisor?: number;
  otRate?: number;
  otMultiplier?: number;
  pfPercent?: number;
  esiPercent?: number;
  defaultAllowance?: number;
  bankName?: string;
  accountHolder?: string;
  bankBranch?: string;
  upiApp?: string;
  upiId?: string;
  upiMobile?: string;
  active?: boolean;
}
