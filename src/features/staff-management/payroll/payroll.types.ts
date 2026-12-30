export type Model = 'monthly' | 'weekly' | 'daily' | 'hourly' | 'garment' | 'delivery' | 'contract';
export type Kind = 'activity' | 'override' | 'change';
export type EStatus = 'Active' | 'Inactive' | 'On Hold';

export interface EProfile {
  mobile: string;
  email: string;
  dob: string;
  address: string;
  refName: string;
  refContact: string;
  emergencyName: string;
  emergencyContact: string;
  payMode: string;
  divisor: number;
  weekWorkingDaysDivisor?: number;
  otMultiplier?: number;
  pfPercent?: number;
  esiPercent?: number;
  workHistory: string;
  pfApplicable: 'Yes' | 'No';
  pfUan: string;
  pfMemberId: string;
  esiApplicable: 'Yes' | 'No';
  esiNumber: string;
  bankName: string;
  accountHolder: string;
  accountNo: string;
  ifsc: string;
  bankBranch: string;
  upiApp: string;
  upiId: string;
  upiMobile: string;
  docs: { idProof: string; addressProof: string; photo: string; resume: string };
}

export interface PayrollEmployee {
  id: string;
  code: string;
  name: string;
  branchId?: string;
  branch: string;
  department?: string;
  model: Model;
  rate: number;
  otRate: number;
  allowance: number;
  statutory: boolean;
  notes: string;
  shift?: string;
  active?: boolean;
  joined?: string;
  status?: EStatus;
  profile?: EProfile;
}

export interface WorkVals {
  present: number;
  absent: number;
  paid: number;
  hours: number;
  units: number;
}

export interface Work extends WorkVals {
  src: WorkVals;
  overrideReason?: string;
}

export interface Adj {
  otHours: number;
  bonus: number;
  allowance: number | null;
  advance: number;
  other: number;
  baseOverride?: number | null;
  statutoryOverride?: number | null;
  netOverride?: number | null;
}

export interface Row {
  payslipId?: string;
  empId: string;
  code: string;
  name: string;
  branch: string;
  model: Model;
  rate: number;
  otRate: number;
  work: WorkVals;
  base: number;
  otHours: number;
  ot: number;
  bonus: number;
  allowance: number;
  gross: number;
  pfDeduction?: number;
  esiDeduction?: number;
  statutory: number;
  advance: number;
  other: number;
  deductions: number;
  net: number;
  paid: number;
  outstanding: number;
}

export interface Period {
  id: string;
  start: string;
  end: string;
  status: 'Open' | 'Finalized';
  finalizedAt?: string;
  snapshot?: Row[];
}

export interface Payment {
  id: string;
  periodId: string;
  empId: string;
  amount: number;
  method: string;
  date: string;
  ref: string;
}

export interface Rules {
  monthDays: number;
  weekDays: number;
  hoursPerDay: number;
  otMultiplier: number;
  pfPct: number;
  esiPct: number;
}

export interface PayrollLog {
  id: string;
  ts: number;
  kind: Kind;
  text: string;
}

export interface PayrollDb {
  branches: string[];
  employees: PayrollEmployee[];
  periods: Period[];
  activeId: string;
  work: Record<string, Work>;
  adj: Record<string, Adj>;
  payments: Payment[];
  rules: Rules;
  logs: PayrollLog[];
}

