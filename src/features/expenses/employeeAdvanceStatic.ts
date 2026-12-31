import type { ExpenseDto } from '../../services/expenseApiService';

export type AdvancePaymentStatus = 'Unpaid' | 'Partially Paid' | 'Paid';
export type AdvanceRecoveryStatus = 'Unrecovered' | 'Partially Recovered' | 'Fully Recovered';
export type AdvanceApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type AdvanceRecoveryType =
  | 'Monthly Salary Deduction'
  | 'Custom Return Date'
  | 'Manual Repayment';

export type DeductionScheduleStatus = 'Yet to Pay' | 'Partially Paid' | 'Closed';

export interface StaticAdvanceEmployee {
  id: string;
  code: string;
  name: string;
  branchId: string;
  branchName: string;
  monthlySalary: number;
  currentLopDays: number;
  status: 'Active' | 'Resigned';
  monthlyRecoveryDefault: number;
}

export interface StaticAdvanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  date: string;
  scope: 'Store' | 'Business';
  storeId: string;
  storeName: string;
  categoryName: string;
  amount: number;
  recoveredAmount: number;
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer';
  paymentReference: string;
  ownerAccount: string;
  paymentStatus: AdvancePaymentStatus;
  recoveryStatus: AdvanceRecoveryStatus;
  approvalStatus: AdvanceApprovalStatus;
  approvedBy: string;
  recoveryType: AdvanceRecoveryType;
  adjustmentMonth: string;
  customReturnDate?: string;
  monthlyRecoveryAmount: number;
  reason: string;
  attachmentName?: string;
  syncedToPayroll?: boolean;
}

export interface StaticAdvanceRepayment {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  amount: number;
  date: string;
  method: 'Cash' | 'UPI' | 'Bank Transfer' | 'Payroll Recovery';
  adjustmentMonth: string;
  reference: string;
  notes?: string;
}

export interface StaticAdvanceDeductionSchedule {
  id: string;
  advanceId: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  adjustmentMonth: string;
  totalAdvanceAmount: number;
  installmentAmount: number;
  paidAmount: number;
  pendingAmount: number;
  recoveryType: AdvanceRecoveryType;
  expectedReturnDate?: string;
  status: DeductionScheduleStatus;
  syncedAt: string;
}

export interface StaticAdvanceAuditEntry {
  id: string;
  at: string;
  actor: string;
  action: 'Created' | 'Updated' | 'Deleted' | 'Synced' | 'Repayment' | 'Closed';
  target: string;
  details: string;
  notes?: string;
  attachmentName?: string;
}

export interface StaticAccountBaseline {
  openingBalance: number;
  totalIncome: number;
  normalExpenses: number;
  salaryPayments: number;
}

export const STATIC_ADVANCE_EMPLOYEES: StaticAdvanceEmployee[] = [
  {
    id: 'emp-static-001',
    code: 'EMP-001',
    name: 'Jeeva G',
    branchId: 'main_branch',
    branchName: 'Main Branch',
    monthlySalary: 18000,
    currentLopDays: 2,
    status: 'Active',
    monthlyRecoveryDefault: 2500,
  },
  {
    id: 'emp-static-002',
    code: 'EMP-002',
    name: 'MS Dhoni',
    branchId: 'main_branch',
    branchName: 'Main Branch',
    monthlySalary: 24000,
    currentLopDays: 0,
    status: 'Active',
    monthlyRecoveryDefault: 3000,
  },
  {
    id: 'emp-static-003',
    code: 'EMP-003',
    name: 'Pavan M',
    branchId: 'ranipet',
    branchName: 'Ranipet',
    monthlySalary: 16500,
    currentLopDays: 1,
    status: 'Active',
    monthlyRecoveryDefault: 2000,
  },
  {
    id: 'emp-static-004',
    code: 'EMP-004',
    name: 'Vijay',
    branchId: 'ranipet',
    branchName: 'Ranipet',
    monthlySalary: 15000,
    currentLopDays: 0,
    status: 'Active',
    monthlyRecoveryDefault: 1500,
  },
  {
    id: 'emp-static-005',
    code: 'EMP-005',
    name: 'Arun Kumar',
    branchId: 'velachery',
    branchName: 'Velachery',
    monthlySalary: 22000,
    currentLopDays: 1.5,
    status: 'Active',
    monthlyRecoveryDefault: 2500,
  },
];

export const INITIAL_STATIC_ADVANCES: StaticAdvanceRecord[] = [
  {
    id: 'ADV-2026-001',
    employeeId: 'emp-static-001',
    employeeName: 'Jeeva G',
    employeeCode: 'EMP-001',
    date: '2026-12-05',
    scope: 'Business',
    storeId: '__BUSINESS__',
    storeName: 'Business / Owner',
    categoryName: 'Salary Management Advance',
    amount: 6000,
    recoveredAmount: 4000,
    paymentMethod: 'UPI',
    paymentReference: 'UPI-884120',
    ownerAccount: 'Owner Primary Bank',
    paymentStatus: 'Paid',
    recoveryStatus: 'Partially Recovered',
    approvalStatus: 'Approved',
    approvedBy: 'Owner / Admin',
    recoveryType: 'Monthly Salary Deduction',
    adjustmentMonth: '2026-12',
    monthlyRecoveryAmount: 2500,
    reason: 'Family medical expense',
    attachmentName: 'jeeva-upi-receipt.pdf',
    syncedToPayroll: true,
  },
  {
    id: 'ADV-2026-002',
    employeeId: 'emp-static-001',
    employeeName: 'Jeeva G',
    employeeCode: 'EMP-001',
    date: '2026-12-20',
    scope: 'Business',
    storeId: '__BUSINESS__',
    storeName: 'Business / Owner',
    categoryName: 'Salary Management Advance',
    amount: 4000,
    recoveredAmount: 0,
    paymentMethod: 'UPI',
    paymentReference: 'UPI-889412',
    ownerAccount: 'Owner Primary Bank',
    paymentStatus: 'Paid',
    recoveryStatus: 'Unrecovered',
    approvalStatus: 'Approved',
    approvedBy: 'Owner / Admin',
    recoveryType: 'Monthly Salary Deduction',
    adjustmentMonth: '2027-01',
    monthlyRecoveryAmount: 2500,
    reason: 'Personal emergency',
    syncedToPayroll: false,
  },
  {
    id: 'ADV-2026-003',
    employeeId: 'emp-static-002',
    employeeName: 'MS Dhoni',
    employeeCode: 'EMP-002',
    date: '2026-12-10',
    scope: 'Store',
    storeId: 'main_branch',
    storeName: 'Main Branch',
    categoryName: 'Salary Management Advance',
    amount: 5000,
    recoveredAmount: 5000,
    paymentMethod: 'Cash',
    paymentReference: 'CASH-104',
    ownerAccount: 'Main Branch Cash Drawer',
    paymentStatus: 'Paid',
    recoveryStatus: 'Fully Recovered',
    approvalStatus: 'Approved',
    approvedBy: 'Branch Manager',
    recoveryType: 'Monthly Salary Deduction',
    adjustmentMonth: '2026-12',
    monthlyRecoveryAmount: 5000,
    reason: 'Festival advance',
    syncedToPayroll: true,
  },
  {
    id: 'ADV-2026-004',
    employeeId: 'emp-static-003',
    employeeName: 'Pavan M',
    employeeCode: 'EMP-003',
    date: '2026-12-18',
    scope: 'Store',
    storeId: 'ranipet',
    storeName: 'Ranipet',
    categoryName: 'Salary Management Advance',
    amount: 3500,
    recoveredAmount: 1000,
    paymentMethod: 'Bank Transfer',
    paymentReference: 'NEFT-44291',
    ownerAccount: 'Ranipet Store Account',
    paymentStatus: 'Paid',
    recoveryStatus: 'Partially Recovered',
    approvalStatus: 'Approved',
    approvedBy: 'Owner / Admin',
    recoveryType: 'Monthly Salary Deduction',
    adjustmentMonth: '2027-01',
    monthlyRecoveryAmount: 2000,
    reason: 'House rent support',
    syncedToPayroll: true,
  },
  {
    id: 'ADV-2026-005',
    employeeId: 'emp-static-005',
    employeeName: 'Arun Kumar',
    employeeCode: 'EMP-005',
    date: '2026-12-28',
    scope: 'Business',
    storeId: '__BUSINESS__',
    storeName: 'Business / Owner',
    categoryName: 'Salary Management Advance',
    amount: 4500,
    recoveredAmount: 0,
    paymentMethod: 'UPI',
    paymentReference: 'UPI-993014',
    ownerAccount: 'Owner Primary Bank',
    paymentStatus: 'Paid',
    recoveryStatus: 'Unrecovered',
    approvalStatus: 'Approved',
    approvedBy: 'Owner / Admin',
    recoveryType: 'Monthly Salary Deduction',
    adjustmentMonth: '2027-01',
    monthlyRecoveryAmount: 2500,
    reason: 'Travel & relocation',
    syncedToPayroll: false,
  },
];

export const INITIAL_STATIC_REPAYMENTS: StaticAdvanceRepayment[] = [
  {
    id: 'REP-2026-001',
    employeeId: 'emp-static-001',
    employeeName: 'Jeeva G',
    employeeCode: 'EMP-001',
    amount: 4000,
    date: '2026-12-25',
    method: 'Payroll Recovery',
    adjustmentMonth: '2026-12',
    reference: 'PAY-DEC-001',
    notes: 'December salary deduction',
  },
  {
    id: 'REP-2026-002',
    employeeId: 'emp-static-002',
    employeeName: 'MS Dhoni',
    employeeCode: 'EMP-002',
    amount: 5000,
    date: '2026-12-26',
    method: 'Payroll Recovery',
    adjustmentMonth: '2026-12',
    reference: 'PAY-DEC-002',
    notes: 'Full recovery in December payroll',
  },
  {
    id: 'REP-2026-003',
    employeeId: 'emp-static-003',
    employeeName: 'Pavan M',
    employeeCode: 'EMP-003',
    amount: 1000,
    date: '2026-12-27',
    method: 'Cash',
    adjustmentMonth: '2026-12',
    reference: 'RCPT-309',
    notes: 'Direct cash repayment at Ranipet store',
  },
];

export const INITIAL_STATIC_DEDUCTIONS: StaticAdvanceDeductionSchedule[] = [
  {
    id: 'DED-2026-001',
    advanceId: 'ADV-2026-001',
    employeeId: 'emp-static-001',
    employeeName: 'Jeeva G',
    employeeCode: 'EMP-001',
    adjustmentMonth: '2026-12',
    totalAdvanceAmount: 6000,
    installmentAmount: 2500,
    paidAmount: 4000,
    pendingAmount: 2000,
    recoveryType: 'Monthly Salary Deduction',
    status: 'Partially Paid',
    syncedAt: '2026-12-05T10:00:00.000Z',
  },
  {
    id: 'DED-2026-002',
    advanceId: 'ADV-2026-003',
    employeeId: 'emp-static-002',
    employeeName: 'MS Dhoni',
    employeeCode: 'EMP-002',
    adjustmentMonth: '2026-12',
    totalAdvanceAmount: 5000,
    installmentAmount: 5000,
    paidAmount: 5000,
    pendingAmount: 0,
    recoveryType: 'Monthly Salary Deduction',
    status: 'Closed',
    syncedAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'DED-2026-003',
    advanceId: 'ADV-2026-004',
    employeeId: 'emp-static-003',
    employeeName: 'Pavan M',
    employeeCode: 'EMP-003',
    adjustmentMonth: '2027-01',
    totalAdvanceAmount: 3500,
    installmentAmount: 2000,
    paidAmount: 1000,
    pendingAmount: 2500,
    recoveryType: 'Monthly Salary Deduction',
    status: 'Partially Paid',
    syncedAt: '2026-12-18T10:00:00.000Z',
  },
];

export const INITIAL_STATIC_AUDIT_LOGS: StaticAdvanceAuditEntry[] = [
  {
    id: 'AUD-2026-001',
    at: '2026-12-05T10:00:00.000Z',
    actor: 'Owner / Admin',
    action: 'Created',
    target: 'ADV-2026-001 · Jeeva G (EMP-001)',
    details: 'Issued ₹6,000 advance via UPI (UPI-884120)',
    notes: 'Family medical expense',
    attachmentName: 'jeeva-upi-receipt.pdf',
  },
  {
    id: 'AUD-2026-002',
    at: '2026-12-25T15:30:00.000Z',
    actor: 'Payroll System',
    action: 'Repayment',
    target: 'REP-2026-001 · Jeeva G (EMP-001)',
    details: 'Recovered ₹4,000 via Payroll Recovery (2026-12)',
    notes: 'December salary deduction',
  },
];

export const STATIC_ACCOUNT_BASELINE: StaticAccountBaseline = {
  openingBalance: 50000,
  totalIncome: 20000,
  normalExpenses: 5000,
  salaryPayments: 0,
};

export interface StaticAdvanceStoreSnapshot {
  advances: StaticAdvanceRecord[];
  repayments: StaticAdvanceRepayment[];
  deductions: StaticAdvanceDeductionSchedule[];
  auditLogs: StaticAdvanceAuditEntry[];
  staticExpenses: ExpenseDto[];
}

export const STATIC_ADVANCE_STORAGE_KEY = 'washdoor_expense_advance_static_v1';

export function loadStaticAdvanceStore(): StaticAdvanceStoreSnapshot {
  const defaults: StaticAdvanceStoreSnapshot = {
    advances: INITIAL_STATIC_ADVANCES,
    repayments: INITIAL_STATIC_REPAYMENTS,
    deductions: INITIAL_STATIC_DEDUCTIONS,
    auditLogs: INITIAL_STATIC_AUDIT_LOGS,
    staticExpenses: [],
  };
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(STATIC_ADVANCE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StaticAdvanceStoreSnapshot>;
    return {
      advances: Array.isArray(parsed.advances) ? parsed.advances : defaults.advances,
      repayments: Array.isArray(parsed.repayments) ? parsed.repayments : defaults.repayments,
      deductions: Array.isArray(parsed.deductions) ? parsed.deductions : defaults.deductions,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : defaults.auditLogs,
      staticExpenses: Array.isArray(parsed.staticExpenses) ? parsed.staticExpenses : defaults.staticExpenses,
    };
  } catch {
    return defaults;
  }
}

export function saveStaticAdvanceStore(snapshot: StaticAdvanceStoreSnapshot): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STATIC_ADVANCE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    /* ignore quota errors */
  }
}

export function resetStaticAdvanceStore(): StaticAdvanceStoreSnapshot {
  const defaults: StaticAdvanceStoreSnapshot = {
    advances: INITIAL_STATIC_ADVANCES,
    repayments: INITIAL_STATIC_REPAYMENTS,
    deductions: INITIAL_STATIC_DEDUCTIONS,
    auditLogs: INITIAL_STATIC_AUDIT_LOGS,
    staticExpenses: [],
  };
  saveStaticAdvanceStore(defaults);
  return defaults;
}

export interface EmployeeAdvanceSummary {
  totalAdvanceReceived: number;
  totalRepaid: number;
  previousOutstanding: number;
  pendingDeductionsCount: number;
  pendingDeductionsAmount: number;
  recoveryStatus: AdvanceRecoveryStatus;
}

export function computeEmployeeAdvanceSummary(
  employeeId: string,
  advances: StaticAdvanceRecord[],
  repayments: StaticAdvanceRepayment[],
): EmployeeAdvanceSummary {
  const empAdvances = advances.filter(
    a => a.employeeId === employeeId && a.approvalStatus !== 'Rejected' && a.paymentStatus !== 'Unpaid',
  );
  const empRepayments = repayments.filter(r => r.employeeId === employeeId);

  const totalAdvanceReceived = empAdvances.reduce((s, a) => s + a.amount, 0);
  const totalRepaid = empRepayments.reduce((s, r) => s + r.amount, 0);
  const previousOutstanding = Math.max(0, totalAdvanceReceived - totalRepaid);
  const pendingDeductions = empAdvances.filter(a => a.amount - a.recoveredAmount > 0);
  const pendingDeductionsAmount = pendingDeductions.reduce(
    (s, a) => s + Math.max(0, a.amount - a.recoveredAmount),
    0,
  );

  const recoveryStatus: AdvanceRecoveryStatus =
    totalAdvanceReceived === 0 || previousOutstanding === 0
      ? 'Fully Recovered'
      : totalRepaid > 0
        ? 'Partially Recovered'
        : 'Unrecovered';

  return {
    totalAdvanceReceived,
    totalRepaid,
    previousOutstanding,
    pendingDeductionsCount: pendingDeductions.length,
    pendingDeductionsAmount,
    recoveryStatus,
  };
}
