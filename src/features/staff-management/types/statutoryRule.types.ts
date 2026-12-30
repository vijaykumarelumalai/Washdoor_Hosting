import type { PagedResponse } from '../../../types/api.types';

export interface PfContributionRuleDto {
  id: string;
  tenantId?: string;
  ruleFamily: string;
  ruleCode: string;
  ruleName: string;
  effectiveFrom: string;
  effectiveTo?: string;
  employeeEpfPct: number;
  employerTotalPct: number;
  employerEpsPct: number;
  employerEpfBalancePct: number;
  employerEpfAdminPct?: number;
  employerEdliPct?: number;
  employerEdliAdminPct?: number;
  statutoryWageCeiling: number;
  maxMonthlyEpsCap: number;
  epsAgeCutoff?: number;
  roundingMode: string;
  authorityReference: string;
  approvalStatus?: string;
  approvedBy?: string;
  approvedAt?: string;
  active?: boolean;
  version: number;
}

export interface CreatePfRuleRequest {
  ruleFamily: string;
  ruleCode: string;
  ruleName: string;
  effectiveFrom: string;
  employeeEpfPct: number;
  employerTotalPct: number;
  employerEpsPct: number;
  employerEpfBalancePct: number;
  statutoryWageCeiling: number;
  maxMonthlyEpsCap: number;
  roundingMode: string;
  authorityReference: string;
  effectiveTo?: string;
  employerEpfAdminPct?: number;
  employerEdliPct?: number;
  employerEdliAdminPct?: number;
  epsAgeCutoff?: number;
}

export interface EsiContributionRuleDto {
  id: string;
  tenantId?: string;
  ruleFamily: string;
  ruleCode: string;
  ruleName: string;
  effectiveFrom: string;
  effectiveTo?: string;
  employeeEsiPct: number;
  employerEsiPct: number;
  wageCeilingGeneral: number;
  wageCeilingPwd: number;
  lowWageDailyExemptLimit: number;
  roundingMode: string;
  authorityReference: string;
  approvalStatus?: string;
  approvedBy?: string;
  approvedAt?: string;
  active?: boolean;
  version: number;
}

export interface CreateEsiRuleRequest {
  ruleFamily: string;
  ruleCode: string;
  ruleName: string;
  effectiveFrom: string;
  employeeEsiPct: number;
  employerEsiPct: number;
  wageCeilingGeneral: number;
  wageCeilingPwd: number;
  lowWageDailyExemptLimit: number;
  roundingMode: string;
  authorityReference: string;
  effectiveTo?: string;
}

export interface SalaryPreviewRequest {
  grossSalary: number;
  wageDate: string;
  basicWage?: number;
  pfEligibleWage?: number;
  esiEligibleWage?: number;
  overtimeWage?: number;
  salaryAdvance?: number;
  otherDeductions?: number;
  payableDays?: number;
}

export interface StatutorySalaryPreviewDto {
  grossSalary: number;
  pfEligibleWages: number;
  employeePf: number;
  employerEpf: number;
  employerEps: number;
  employerEdli: number;
  employerAdmin: number;
  totalPfContribution: number;
  totalPfRemittance: number;
  esiEligibleWages: number;
  employeeEsi: number;
  employerEsi: number;
  totalEsiContribution: number;
  totalEmployerLiability: number;
  estimatedNetSalary: number;
  statutoryBreakdown?: Record<string, number>;
}

export type PfRulePage = PagedResponse<PfContributionRuleDto>;
export type EsiRulePage = PagedResponse<EsiContributionRuleDto>;
