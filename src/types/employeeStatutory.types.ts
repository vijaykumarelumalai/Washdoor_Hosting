export interface EmployeePfProfileDto {
  employeeId: string;
  tenantId?: string;
  pfApplicable?: boolean;
  pfUan?: string;
  pfMemberId?: string;
  pfWageMode?: string;
  declaredPfWage?: number;
  customEmployeePfPct?: number;
  customEmployerPfPct?: number;
  epsEligible?: boolean;
  epsExemptReason?: string;
  pfEnrollmentDate?: string;
  pfExitDate?: string;
  active?: boolean;
  version: number;
}

export interface UpdatePfProfileRequest {
  pfApplicable?: boolean;
  pfUan?: string;
  pfMemberId?: string;
  pfWageMode?: string;
  declaredPfWage?: number;
  customEmployeePfPct?: number;
  customEmployerPfPct?: number;
  epsEligible?: boolean;
  epsExemptReason?: string;
  pfEnrollmentDate?: string;
  pfExitDate?: string;
  active?: boolean;
  rowVersion: number;
}

export interface EmployeeEsiProfileDto {
  employeeId: string;
  tenantId?: string;
  esiApplicable?: boolean;
  esiNumber?: string;
  personWithDisability?: boolean;
  esiWageMode?: string;
  declaredEsiWage?: number;
  customEmployeeEsiPct?: number;
  customEmployerEsiPct?: number;
  activeContributionPeriod?: string;
  periodLockedEligible?: boolean;
  dispensaryName?: string;
  esiEnrollmentDate?: string;
  active?: boolean;
  version: number;
}

export interface UpdateEsiProfileRequest {
  esiApplicable?: boolean;
  esiNumber?: string;
  personWithDisability?: boolean;
  esiWageMode?: string;
  declaredEsiWage?: number;
  customEmployeeEsiPct?: number;
  customEmployerEsiPct?: number;
  activeContributionPeriod?: string;
  periodLockedEligible?: boolean;
  dispensaryName?: string;
  esiEnrollmentDate?: string;
  active?: boolean;
  rowVersion: number;
}
