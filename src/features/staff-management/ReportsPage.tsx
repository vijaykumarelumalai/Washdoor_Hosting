import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  branchName,
  calc,
  dayStatus,
  formatDateDDMMYYYY,
  formatMinutesToHHMM,
  printSheet,
  shiftLabelOf,
  summary,
  todayStr,
  useAttendanceDb,
} from '../attendance/attendanceEngine';
import { useTableColumns } from '../attendance/attendanceColumns';
import { Card, Icon, Tbl } from '../attendance/attendanceUi';
import DocumentsPage from './DocumentsPage';
import StaffDatePicker from './StaffDatePicker';
import StaffSelect from './StaffSelect';
import { monthlyEstimate, useStaff } from './staffStore';
import { useStaffPrefs } from './staffPrefs';
import { fetchPayrollStateFromApi, type HydratedPayrollState } from '../../services/payrollHydrationService';
import { calcRow } from '../payroll/payrollCalc';
import type { StaffMember, StaffStatus } from './staff.types';
import {
  appendExportHistory,
  CLASSIFICATION_META,
  clearExportHistory,
  exportEnterpriseCsv,
  exportEnterpriseExcel,
  exportEnterprisePdf,
  maskPhoneValue,
  maskTail,
  readExportHistory,
  type EnterpriseExportFormat,
  type EnterpriseReportPayload,
  type ExportAuditEntry,
  type ExportClassification,
  type ReportCell,
  type ReportKpi,
  type ReportSectionTable,
} from './staffReportExporter';

type ReportCategory = 'Employee' | 'Attendance' | 'Payroll' | 'Leave' | 'Management';

interface ReportDef {
  key: string;
  category: ReportCategory;
  titleKey: string;
  title: string;
  desc: string;
  sensitive?: boolean;
}

const CATEGORIES: ReportCategory[] = ['Employee', 'Attendance', 'Payroll', 'Leave', 'Management'];

const REPORTS: ReportDef[] = [
  // Employee Reports
  { key: 'employees', category: 'Employee', titleKey: 'staff_rep_employees', title: 'Employee Master', desc: 'Full staff directory with job details' },
  { key: 'employee_profile', category: 'Employee', titleKey: 'staff_rep_emp_profile', title: 'Individual Employee Profile', desc: 'Complete 1-employee dossier (profile, attendance, leave, payroll & docs)', sensitive: true },
  { key: 'status', category: 'Employee', titleKey: 'staff_rep_status', title: 'Active / Inactive', desc: 'Workforce breakdown by employment status' },
  { key: 'joining', category: 'Employee', titleKey: 'staff_rep_joining', title: 'New Joiners & Tenure', desc: 'Joining dates and length of service' },
  { key: 'docs', category: 'Employee', titleKey: 'staff_rep_docs', title: 'Document Compliance', desc: 'ID proofs, expiry tracking, upload & preview' },
  // Attendance Reports
  { key: 'att_daily', category: 'Attendance', titleKey: 'staff_rep_att_daily', title: 'Daily Attendance Register', desc: 'Attendance status up to selected As-of-Date' },
  { key: 'att_monthly', category: 'Attendance', titleKey: 'staff_rep_att_monthly', title: 'Monthly Attendance Summary', desc: 'Present, absent, leave, late, OT & attendance %' },
  { key: 'att_exceptions', category: 'Attendance', titleKey: 'staff_rep_att_exc', title: 'Late & Missing Punch', desc: 'Late arrivals, early outs & missing punches' },
  // Payroll Reports
  { key: 'salary', category: 'Payroll', titleKey: 'staff_rep_salary', title: 'Employee Salary Summary', desc: 'Compensation, deductions & bank payout summary', sensitive: true },
  { key: 'pay_dept', category: 'Payroll', titleKey: 'staff_rep_pay_dept', title: 'Department-wise Payroll', desc: 'Consolidated payroll expenditure by department', sensitive: true },
  { key: 'pay_branch', category: 'Payroll', titleKey: 'staff_rep_pay_branch', title: 'Branch-wise Payroll', desc: 'Consolidated payroll expenditure by branch', sensitive: true },
  // Leave Reports
  { key: 'leave_balance', category: 'Leave', titleKey: 'staff_rep_leave_bal', title: 'Leave Balance & Usage', desc: 'Allocated, used, pending & remaining leave' },
  { key: 'leave_history', category: 'Leave', titleKey: 'staff_rep_leave_hist', title: 'Leave Request History', desc: 'Approved, pending & rejected leave applications' },
  // Management Reports
  { key: 'org_summary', category: 'Management', titleKey: 'staff_rep_org_sum', title: 'Organization Workforce Summary', desc: 'Executive snapshot across branches & departments' },
  { key: 'dept', category: 'Management', titleKey: 'staff_rep_dept', title: 'Department-wise Workforce', desc: 'Team size, active count & payroll share' },
  { key: 'branch', category: 'Management', titleKey: 'staff_rep_branch', title: 'Branch-wise Workforce', desc: 'Branch headcount, attendance & payroll share' },
];

const STATUS_BADGE: Record<StaffStatus, { cls: string; key: string }> = {
  Active: { cls: 'is-active', key: 'staff_status_active' },
  Probation: { cls: 'is-probation', key: 'staff_status_probation' },
  'On Leave': { cls: 'is-leave', key: 'staff_status_on_leave' },
  Inactive: { cls: 'is-inactive', key: 'staff_status_inactive' },
};

const monthStartIso = (iso: string): string => `${iso.slice(0, 7)}-01`;

const enumerateDates = (from: string, to: string): string[] => {
  if (!from || !to || from > to) return [];
  const res: string[] = [];
  const cur = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  let guard = 0;
  while (cur <= end && guard < 90) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    res.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return res;
};

const calcTenure = (joinDate: string): string => {
  if (!joinDate) return '-';
  const j = new Date(`${joinDate}T00:00:00`);
  const now = new Date();
  if (Number.isNaN(j.getTime())) return '-';
  const months = (now.getFullYear() - j.getFullYear()) * 12 + now.getMonth() - j.getMonth();
  if (months < 0) return 'Upcoming';
  return months >= 12 ? `${Math.floor(months / 12)} yr ${months % 12} mo` : `${months} mo`;
};

const inclusiveDays = (from: string, to: string): number => {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
};

export default function ReportsPage({
  initialKey,
  onNotify,
}: {
  initialKey?: string;
  onNotify?: (msg: string) => void;
} = {}): ReactNode {
  const today = todayStr();
  const { db } = useAttendanceDb();
  const { staff, loading, error, reload } = useStaff();
  const { formatMoney, t } = useStaffPrefs();

  const [key, setKey] = useState(initialKey && REPORTS.some(r => r.key === initialKey) ? initialKey : 'employees');
  const [branchFilter, setBranchFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StaffStatus | ''>('');
  const [empFilter, setEmpFilter] = useState('');
  const [fromDate, setFromDate] = useState(() => monthStartIso(today));
  const [toDate, setToDate] = useState(() => today);
  const [classification, setClassification] = useState<ExportClassification>('hr_confidential');
  const [maskSensitive, setMaskSensitive] = useState(true);
  const [query, setQuery] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [exportHistory, setExportHistory] = useState<ExportAuditEntry[]>(() => readExportHistory());
  const [payrollState, setPayrollState] = useState<HydratedPayrollState | null>(null);

  useEffect(() => {
    let active = true;
    fetchPayrollStateFromApi()
      .then(res => {
        if (active) setPayrollState(res);
      })
      .catch(() => {
        /* fallback gracefully to staff monthlyEstimate when payroll API is unavailable */
      });
    return () => {
      active = false;
    };
  }, []);

  const report = REPORTS.find(r => r.key === key) ?? REPORTS[0];
  const effectiveAsOf = toDate && toDate < today ? toDate : today;
  const effectiveFrom = fromDate && fromDate <= effectiveAsOf ? fromDate : monthStartIso(effectiveAsOf);

  const departments = useMemo(
    () => [...new Set(staff.map(s => s.dept || 'Unassigned'))].sort((a, b) => a.localeCompare(b)),
    [staff],
  );

  const scopedStaff = useMemo(() => {
    return staff.filter(s => {
      if (branchFilter && s.branchId !== branchFilter) return false;
      if (deptFilter && (s.dept || 'Unassigned') !== deptFilter) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      return true;
    });
  }, [branchFilter, deptFilter, staff, statusFilter]);

  const activeEmpFilter = useMemo(
    () => (empFilter && scopedStaff.some(s => s.id === empFilter) ? empFilter : ''),
    [empFilter, scopedStaff],
  );

  // Target single employee when selected; empty activeEmpFilter runs Bulk Employee Profile export
  const selectedSingleEmp = useMemo(() => {
    if (key !== 'employee_profile' || !activeEmpFilter) return undefined;
    return scopedStaff.find(s => s.id === activeEmpFilter);
  }, [activeEmpFilter, key, scopedStaff]);

  const filteredStaff = useMemo(() => {
    if (!activeEmpFilter) return scopedStaff;
    return scopedStaff.filter(s => s.id === activeEmpFilter);
  }, [activeEmpFilter, scopedStaff]);

  const payrollRowByEmpId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calcRow>>();
    if (!payrollState || payrollState.db.periods.length === 0) return map;
    const targetPeriod =
      payrollState.db.periods.find(p => p.start <= effectiveAsOf && p.end >= effectiveFrom) ??
      payrollState.db.periods[0];
    if (!targetPeriod) return map;
    for (const pe of payrollState.db.employees) {
      map.set(pe.id, calcRow(payrollState.db, targetPeriod, pe));
    }
    return map;
  }, [effectiveAsOf, effectiveFrom, payrollState]);

  // Build full enterprise payload (for Excel multi-sheet, PDF official report, CSV flat, and UI table)
  const built = useMemo(() => {
    const getPayrollNums = (s: StaffMember) => {
      const row = payrollRowByEmpId.get(s.id);
      if (row) {
        return {
          base: row.base,
          allowance: row.allowance,
          ot: row.ot,
          gross: row.gross,
          deductions: row.deductions,
          net: row.net,
          paid: row.paid,
          outstanding: row.outstanding,
        };
      }
      const est = monthlyEstimate(s);
      return {
        base: s.baseSalary,
        allowance: s.allowance ?? 0,
        ot: 0,
        gross: est,
        deductions: 0,
        net: est,
        paid: 0,
        outstanding: est,
      };
    };

    const renderStatusPill = (status: StaffStatus): ReactNode => {
      const info = STATUS_BADGE[status] ?? STATUS_BADGE.Active;
      return (
        <span className={`staff-grid-badge ${info.cls}`}>
          <i aria-hidden="true" />
          {t(info.key, status)}
        </span>
      );
    };

    const renderDocPill = (present: boolean): ReactNode => (
      <span className={`staff-grid-badge ${present ? 'is-yes' : 'is-no'}`}>
        <Icon name={present ? 'check' : 'close'} size={11} />
        {present ? t('staff_yes', 'Yes') : t('staff_no', 'No')}
      </span>
    );

    const inr = (n: number, pdfSafe = false): string => formatMoney(n, { pdfSafe });
    const allowPayroll = classification === 'payroll_restricted';
    const isShareable = classification === 'shareable';
    const attEmpMap = new Map(db.employees.map(e => [e.id, e]));
    const hasDoc = (s: StaffMember, docType: string): boolean => s.documents.some(d => d.type === docType && Boolean(d.fileName));
    const branchLabel = branchFilter ? branchName(db, branchFilter) : 'All branches';
    const deptLabel = deptFilter || 'All departments';
    const statusLabel = statusFilter || 'All statuses';

    const buildOrgSections = (
      mainTitle: string,
      mainHead: string[],
      mainRows: ReportCell[][],
      pdfSafe: boolean,
    ): { kpis: ReportKpi[]; sections: ReportSectionTable[] } => {
      const total = filteredStaff.length;
      const active = filteredStaff.filter(s => s.status === 'Active').length;
      const inactive = filteredStaff.filter(s => s.status === 'Inactive').length;
      const totalPayroll = filteredStaff.reduce((acc, s) => acc + getPayrollNums(s).net, 0);

      const kpis: ReportKpi[] = [
        { label: 'Employees in scope', value: String(total) },
        { label: 'Active', value: String(active) },
        { label: 'Inactive', value: String(inactive) },
        allowPayroll
          ? { label: 'Net payroll (period)', value: inr(totalPayroll, pdfSafe) }
          : { label: 'Financial data', value: 'Redacted' },
      ];

      const deptList = [...new Set(filteredStaff.map(s => s.dept || 'Unassigned'))];
      const deptRows: ReportCell[][] = deptList.map(d => {
        const grp = filteredStaff.filter(s => (s.dept || 'Unassigned') === d);
        const act = grp.filter(s => s.status === 'Active').length;
        const pay = grp.reduce((acc, s) => acc + getPayrollNums(s).net, 0);
        return allowPayroll ? [d, grp.length, act, grp.length - act, inr(pay, pdfSafe)] : [d, grp.length, act, grp.length - act];
      });

      const brRows: ReportCell[][] = db.branches.map(b => {
        const grp = filteredStaff.filter(s => s.branchId === b.id);
        const act = grp.filter(s => s.status === 'Active').length;
        const pay = grp.reduce((acc, s) => acc + getPayrollNums(s).net, 0);
        return allowPayroll ? [b.name, grp.length, act, grp.length - act, inr(pay, pdfSafe)] : [b.name, grp.length, act, grp.length - act];
      });

      const sections: ReportSectionTable[] = [
        { title: mainTitle, head: mainHead, rows: mainRows },
        {
          title: 'Branch Summary',
          head: allowPayroll ? ['Branch', 'Total Staff', 'Active', 'Non-Active', 'Net Payroll'] : ['Branch', 'Total Staff', 'Active', 'Non-Active'],
          rows: brRows,
        },
        {
          title: 'Department Summary',
          head: allowPayroll ? ['Department', 'Total Staff', 'Active', 'Non-Active', 'Net Payroll'] : ['Department', 'Total Staff', 'Active', 'Non-Active'],
          rows: deptRows,
        },
      ];

      if (allowPayroll) {
        sections.push({
          title: 'Payroll (Restricted)',
          subtitle: 'Authorized HR / Payroll / Finance access only. Bank numbers masked.',
          restricted: true,
          head: ['Code', 'Employee', 'Pay Model', 'Gross', 'Deductions', 'Net Payable', 'Bank / Mode'],
          rows: filteredStaff.map(s => {
            const p = getPayrollNums(s);
            const acct = s.accountNo ? maskTail(s.accountNo, 4) : (s.upiId ? maskTail(s.upiId, 4) : '-');
            return [s.code, s.name, s.salaryType, inr(p.gross, pdfSafe), inr(p.deductions, pdfSafe), inr(p.net, pdfSafe), `${s.bankName || s.payMode || '-'} (${acct})`];
          }),
        });
      }

      return { kpis, sections };
    };

    const buildForMode = (pdfSafe: boolean): { cols: string[]; exportRows: ReportCell[][]; richRows: ReactNode[][]; payload: EnterpriseReportPayload } => {
      let cols: string[];
      let exportRows: ReportCell[][] = [];
      let richRows: ReactNode[][] = [];
      let customKpis: ReportKpi[] | null = null;
      let customSections: ReportSectionTable[] | null = null;
      let employeeMeta: Array<[string, string]> | undefined;

      if (key === 'employee_profile') {
        const emp = selectedSingleEmp;
        if (!emp) {
          // Bulk Employee Profiles across all filteredStaff
          cols = allowPayroll
            ? ['Code', 'Name', 'Department', 'Branch', 'Status', 'Present', 'Absent', 'OT', 'Leave Used', 'Net Payable', 'Docs']
            : ['Code', 'Name', 'Department', 'Branch', 'Status', 'Present', 'Absent', 'OT', 'Leave Used', 'Docs'];
          const totalQuota = db.leaveTypes.reduce((a, lt) => a + lt.days, 0);
          let sumPresent = 0;
          let sumOt = 0;
          let sumNet = 0;
          const attRows: ReportCell[][] = [];
          const leaveRows: ReportCell[][] = [];
          const payRows: ReportCell[][] = [];
          const docRows: ReportCell[][] = [];

          for (const s of filteredStaff) {
            const br = branchName(db, s.branchId);
            const attEmp = attEmpMap.get(s.id);
            const empStart = s.joinDate && s.joinDate > effectiveFrom ? s.joinDate : effectiveFrom;
            const attSum = attEmp ? summary(db, attEmp, empStart, effectiveAsOf) : null;
            const presentVal = (attSum?.present ?? 0) + (attSum?.halfDays ?? 0) * 0.5;
            const otMin = attSum?.ot ?? 0;
            const empLeaves = db.leaves.filter(l => l.empId === s.id);
            const usedLeave = empLeaves.filter(l => l.status === 'Approved').reduce((a, l) => a + inclusiveDays(l.from, l.to), 0);
            const pendingLeave = empLeaves.filter(l => l.status === 'Pending').reduce((a, l) => a + inclusiveDays(l.from, l.to), 0);
            const pay = getPayrollNums(s);
            const docsOk = [hasDoc(s, 'Aadhaar'), hasDoc(s, 'PAN'), hasDoc(s, 'Address proof')].filter(Boolean).length;

            sumPresent += presentVal;
            sumOt += otMin;
            sumNet += pay.net;

            if (allowPayroll) {
              exportRows.push([
                s.code, s.name, s.dept || '-', br, s.status,
                presentVal, attSum?.absent ?? 0, formatMinutesToHHMM(otMin), usedLeave, inr(pay.net, pdfSafe), `${docsOk}/3`,
              ]);
              richRows.push([
                <span className="staff-grid-code">{s.code}</span>,
                <strong className="staff-grid-strong">{s.name}</strong>,
                <span className="staff-grid-chip">{s.dept || '-'}</span>,
                <span>{br}</span>,
                renderStatusPill(s.status),
                <span className="staff-grid-mono">{presentVal}</span>,
                <span className="staff-grid-mono">{attSum?.absent ?? 0}</span>,
                <span className="staff-grid-mono">{formatMinutesToHHMM(otMin)}</span>,
                <span className="staff-grid-mono">{usedLeave}</span>,
                <strong className="staff-grid-money">{inr(pay.net, pdfSafe)}</strong>,
                <span className="staff-grid-chip">{docsOk}/3</span>,
              ]);
            } else {
              exportRows.push([
                s.code, s.name, s.dept || '-', br, s.status,
                presentVal, attSum?.absent ?? 0, formatMinutesToHHMM(otMin), usedLeave, `${docsOk}/3`,
              ]);
              richRows.push([
                <span className="staff-grid-code">{s.code}</span>,
                <strong className="staff-grid-strong">{s.name}</strong>,
                <span className="staff-grid-chip">{s.dept || '-'}</span>,
                <span>{br}</span>,
                renderStatusPill(s.status),
                <span className="staff-grid-mono">{presentVal}</span>,
                <span className="staff-grid-mono">{attSum?.absent ?? 0}</span>,
                <span className="staff-grid-mono">{formatMinutesToHHMM(otMin)}</span>,
                <span className="staff-grid-mono">{usedLeave}</span>,
                <span className="staff-grid-chip">{docsOk}/3</span>,
              ]);
            }

            attRows.push([
              s.code, s.name, attSum?.present ?? 0, attSum?.halfDays ?? 0,
              attSum?.leave ?? 0, attSum?.absent ?? 0, attSum?.late ?? 0,
              formatMinutesToHHMM(attSum?.worked ?? 0), formatMinutesToHHMM(otMin),
            ]);
            leaveRows.push([s.code, s.name, usedLeave, pendingLeave, Math.max(0, totalQuota - usedLeave)]);
            if (allowPayroll) {
              const acct = s.accountNo ? maskTail(s.accountNo, maskSensitive ? 4 : 16) : '-';
              payRows.push([s.code, s.name, s.salaryType, inr(pay.base, pdfSafe), inr(pay.gross, pdfSafe), inr(pay.deductions, pdfSafe), inr(pay.net, pdfSafe), `${s.bankName || s.payMode || '-'} (${acct})`]);
            }
            docRows.push([s.code, s.name, hasDoc(s, 'Aadhaar') ? 'Yes' : 'No', hasDoc(s, 'PAN') ? 'Yes' : 'No', hasDoc(s, 'Address proof') ? 'Yes' : 'No']);
          }

          customKpis = [
            { label: 'Employees (Bulk)', value: String(filteredStaff.length) },
            { label: 'Active', value: String(filteredStaff.filter(s => s.status === 'Active').length) },
            { label: 'Total Present Days', value: String(sumPresent) },
            { label: 'Total OT Hours', value: formatMinutesToHHMM(sumOt) },
            allowPayroll ? { label: 'Net Payroll', value: inr(sumNet, pdfSafe) } : { label: 'Compensation', value: 'Redacted' },
          ];

          customSections = [
            {
              title: 'Employee Profiles (Bulk)',
              subtitle: `Consolidated dossier summary for ${filteredStaff.length} employee(s) · ${formatDateDDMMYYYY(effectiveFrom)} to ${formatDateDDMMYYYY(effectiveAsOf)}`,
              head: cols,
              rows: exportRows,
            },
            {
              title: 'Attendance Summary',
              head: ['Code', 'Name', 'Present', 'Half-days', 'Leave', 'Absent', 'Late', 'Worked', 'OT'],
              rows: attRows,
            },
            {
              title: 'Leave Summary',
              head: ['Code', 'Name', 'Approved Days', 'Pending Days', 'Remaining'],
              rows: leaveRows,
            },
            ...(allowPayroll
              ? [{
                  title: 'Payroll & Compensation (Restricted)',
                  subtitle: 'Restricted financial details — omitted automatically in Shareable (Redacted) exports.',
                  restricted: true,
                  head: ['Code', 'Name', 'Pay Model', 'Base', 'Gross', 'Deductions', 'Net Payable', 'Bank / Mode'],
                  rows: payRows,
                }]
              : []),
            {
              title: 'Documents Compliance',
              head: ['Code', 'Name', 'Aadhaar', 'PAN', 'Address Proof'],
              rows: docRows,
            },
          ];
        } else {
          const br = branchName(db, emp.branchId);
          const attEmp = attEmpMap.get(emp.id);
          const empStart = emp.joinDate && emp.joinDate > effectiveFrom ? emp.joinDate : effectiveFrom;
          const attSum = attEmp ? summary(db, attEmp, empStart, effectiveAsOf) : null;
          const dates = enumerateDates(empStart, effectiveAsOf);
          const dailyRows: ReportCell[][] = [];
          let missingPunches = 0;
          let workingDays = 0;
          for (const d of dates) {
            if (!attEmp) break;
            const st = dayStatus(db, attEmp, d);
            if (st.label !== 'Weekly Off' && st.label !== 'Holiday') workingDays += 1;
            const rec = st.rec;
            const comp = rec ? calc(rec, db.shifts.find(sh => sh.id === attEmp.shiftId) ?? db.shifts[0], db.settings) : null;
            if (comp && (comp.missingIn || comp.missingOut)) missingPunches += 1;
            dailyRows.push([
              formatDateDDMMYYYY(d),
              rec?.in || '-',
              rec?.out || '-',
              comp ? formatMinutesToHHMM(comp.worked) : '00:00',
              st.label,
            ]);
          }
          const presentTotal = (attSum?.present ?? 0) + (attSum?.halfDays ?? 0) * 0.5;
          const attPct = workingDays > 0 ? `${Math.round((presentTotal / workingDays) * 100)}%` : '0%';
          const pay = getPayrollNums(emp);
          const shiftObj = db.shifts.find(sh => sh.id === emp.shiftId);

          employeeMeta = [
            ['Employee ID', emp.code],
            ['Employee Name', emp.name],
            ['Department & Designation', `${emp.dept || '-'} · ${emp.role || '-'}`],
            ['Branch', br],
            ['Employment Type & Status', `${emp.employmentType} · ${emp.status}`],
            ['Joining Date & Tenure', `${emp.joinDate ? formatDateDDMMYYYY(emp.joinDate) : '-'} (${calcTenure(emp.joinDate)})`],
            ['Shift Allocation', shiftObj ? shiftLabelOf(shiftObj) : 'Default Shift'],
            ['Phone', maskPhoneValue(emp.phone, classification, maskSensitive)],
            ['Email', isShareable ? maskTail(emp.email, 10) : emp.email || '-'],
            ['Emergency Contact', isShareable ? 'Redacted' : `${emp.emergencyName || '-'} (${maskPhoneValue(emp.emergencyPhone, classification, maskSensitive)})`],
          ];

          const leaveBalRows: ReportCell[][] = db.leaveTypes.map(lt => {
            const empLeaves = db.leaves.filter(l => l.empId === emp.id && l.typeId === lt.id);
            const used = empLeaves.filter(l => l.status === 'Approved').reduce((a, l) => a + inclusiveDays(l.from, l.to), 0);
            const pending = empLeaves.filter(l => l.status === 'Pending').reduce((a, l) => a + inclusiveDays(l.from, l.to), 0);
            return [lt.name, lt.days, used, pending, Math.max(0, lt.days - used)];
          });

          const docRows: ReportCell[][] = [
            ['Aadhaar', hasDoc(emp, 'Aadhaar') ? 'Verified / Uploaded' : 'Missing', 'Masked'],
            ['PAN', hasDoc(emp, 'PAN') ? 'Verified / Uploaded' : 'Missing', 'Masked'],
            ['Address Proof', hasDoc(emp, 'Address proof') ? 'Verified / Uploaded' : 'Missing', 'HR Restricted'],
            ...emp.documents.map(d => [d.type, d.fileName ? 'Uploaded' : 'Missing', d.expiry ? `Exp: ${formatDateDDMMYYYY(d.expiry)}` : 'No expiry']),
          ];

          customKpis = [
            { label: 'Attendance %', value: attPct },
            { label: 'Present / Absent', value: `${presentTotal} / ${attSum?.absent ?? 0}` },
            { label: 'OT Hours', value: formatMinutesToHHMM(attSum?.ot ?? 0) },
            { label: 'Missing Punches', value: String(missingPunches) },
            allowPayroll ? { label: 'Net Payable', value: inr(pay.net, pdfSafe) } : { label: 'Compensation', value: 'Redacted' },
          ];

          customSections = [
            {
              title: 'Attendance Log (Up to As of Date)',
              subtitle: `From ${formatDateDDMMYYYY(empStart)} to ${formatDateDDMMYYYY(effectiveAsOf)} · Present: ${presentTotal}, Absent: ${attSum?.absent ?? 0}, Leave: ${attSum?.leave ?? 0}, Late: ${attSum?.late ?? 0}`,
              head: ['Date', 'Check-in', 'Check-out', 'Worked', 'Status'],
              rows: dailyRows.slice(-31),
            },
            {
              title: 'Leave Balance & Usage',
              head: ['Leave Type', 'Allocated', 'Used', 'Pending', 'Balance'],
              rows: leaveBalRows,
            },
            {
              title: 'Payroll & Compensation (Restricted)',
              subtitle: 'Restricted financial details — omitted automatically in Shareable (Redacted) exports.',
              restricted: true,
              head: ['Component', 'Amount', 'Notes'],
              rows: [
                ['Pay Model', emp.salaryType, `Pay mode: ${emp.payMode || 'Bank Transfer'}`],
                ['Base Salary', inr(pay.base, pdfSafe), 'Calculated per pay model rules'],
                ['Allowances & OT', inr(pay.allowance + pay.ot, pdfSafe), `OT: ${inr(pay.ot, pdfSafe)}`],
                ['Gross Salary', inr(pay.gross, pdfSafe), 'Base + OT + Bonus + Allowance'],
                ['Total Deductions', inr(pay.deductions, pdfSafe), 'Statutory PF/ESI & other deductions'],
                ['Net Payable', inr(pay.net, pdfSafe), `Paid: ${inr(pay.paid, pdfSafe)} · Bank: ${emp.bankName || '-'} (${maskTail(emp.accountNo, 4)})`],
              ],
            },
            {
              title: 'Documents & Verification',
              head: ['Document', 'Status', 'Classification / Expiry'],
              rows: docRows,
            },
          ];

          cols = ['Date', 'Check-in', 'Check-out', 'Worked', 'Status'];
          exportRows = dailyRows;
          richRows = dailyRows.map(r => [
            <span className="staff-grid-mono">{r[0]}</span>,
            <span className="staff-grid-mono">{r[1]}</span>,
            <span className="staff-grid-mono">{r[2]}</span>,
            <span className="staff-grid-mono">{r[3]}</span>,
            <span className="staff-grid-chip">{r[4]}</span>,
          ]);
        }
      } else if (key === 'status') {
        cols = ['Status', 'Employees', 'Share'];
        const list: StaffStatus[] = ['Active', 'Probation', 'On Leave', 'Inactive'];
        for (const x of list) {
          const n = filteredStaff.filter(s => s.status === x).length;
          const pct = filteredStaff.length ? Math.round((n / filteredStaff.length) * 100) : 0;
          exportRows.push([x, n, `${pct}%`]);
          richRows.push([
            renderStatusPill(x),
            <span className="staff-grid-chip is-count">{n}</span>,
            <div className="staff-grid-progress">
              <div className="staff-grid-progress-track">
                <div className={`staff-grid-progress-fill ${STATUS_BADGE[x].cls}`} style={{ width: `${pct}%` }} />
              </div>
              <span className="staff-grid-mono">{pct}%</span>
            </div>,
          ]);
        }
      } else if (key === 'dept' || key === 'pay_dept') {
        cols = allowPayroll ? ['Department', 'Employees', 'Active', 'Est. Net Payroll'] : ['Department', 'Employees', 'Active', 'Share'];
        const list = [...new Set(filteredStaff.map(s => s.dept || 'Unassigned'))];
        for (const d of list) {
          const m = filteredStaff.filter(s => (s.dept || 'Unassigned') === d);
          const activeCount = m.filter(s => s.status === 'Active').length;
          const payroll = inr(m.reduce((a, s) => a + getPayrollNums(s).net, 0), pdfSafe);
          const share = filteredStaff.length ? `${Math.round((m.length / filteredStaff.length) * 100)}%` : '0%';
          exportRows.push(allowPayroll ? [d, m.length, activeCount, payroll] : [d, m.length, activeCount, share]);
          richRows.push([
            <span className="staff-grid-chip">{d}</span>,
            <span className="staff-grid-chip is-count">{m.length}</span>,
            <span className="staff-grid-badge is-yes">{activeCount}</span>,
            allowPayroll ? <strong className="staff-grid-money">{payroll}</strong> : <span className="staff-grid-mono">{share}</span>,
          ]);
        }
      } else if (key === 'branch' || key === 'pay_branch') {
        cols = allowPayroll ? ['Branch', 'Employees', 'Active', 'Est. Net Payroll'] : ['Branch', 'Employees', 'Active', 'Share'];
        for (const b of db.branches) {
          if (branchFilter && b.id !== branchFilter) continue;
          const m = filteredStaff.filter(s => s.branchId === b.id);
          const activeCount = m.filter(s => s.status === 'Active').length;
          const payroll = inr(m.reduce((a, s) => a + getPayrollNums(s).net, 0), pdfSafe);
          const share = filteredStaff.length ? `${Math.round((m.length / filteredStaff.length) * 100)}%` : '0%';
          exportRows.push(allowPayroll ? [b.name, m.length, activeCount, payroll] : [b.name, m.length, activeCount, share]);
          richRows.push([
            <strong className="staff-grid-strong">{b.name}</strong>,
            <span className="staff-grid-chip is-count">{m.length}</span>,
            <span className="staff-grid-badge is-yes">{activeCount}</span>,
            allowPayroll ? <strong className="staff-grid-money">{payroll}</strong> : <span className="staff-grid-mono">{share}</span>,
          ]);
        }
      } else if (key === 'joining') {
        cols = ['Code', 'Name', 'Department', 'Branch', 'Joined', 'In Service', 'Status'];
        const sorted = [...filteredStaff].sort((a, b) => (b.joinDate || '').localeCompare(a.joinDate || ''));
        for (const s of sorted) {
          const tenure = calcTenure(s.joinDate);
          const br = branchName(db, s.branchId);
          exportRows.push([s.code, s.name, s.dept || '-', br, s.joinDate ? formatDateDDMMYYYY(s.joinDate) : '-', tenure, s.status]);
          richRows.push([
            <span className="staff-grid-code">{s.code}</span>,
            <strong className="staff-grid-strong">{s.name}</strong>,
            <span className="staff-grid-chip">{s.dept || '-'}</span>,
            <span>{br}</span>,
            <span className="staff-grid-mono">{s.joinDate ? formatDateDDMMYYYY(s.joinDate) : '-'}</span>,
            <span className="staff-grid-chip">{tenure}</span>,
            renderStatusPill(s.status),
          ]);
        }
      } else if (key === 'salary') {
        if (!allowPayroll) {
          cols = ['Code', 'Name', 'Department', 'Branch', 'Pay Model', 'Financial Access'];
          for (const s of filteredStaff) {
            const br = branchName(db, s.branchId);
            exportRows.push([s.code, s.name, s.dept || '-', br, s.salaryType, 'Redacted (Select Payroll Restricted)']);
            richRows.push([
              <span className="staff-grid-code">{s.code}</span>,
              <strong className="staff-grid-strong">{s.name}</strong>,
              <span className="staff-grid-chip">{s.dept || '-'}</span>,
              <span>{br}</span>,
              <span className="staff-grid-chip">{s.salaryType}</span>,
              <span className="staff-grid-badge is-inactive">Redacted</span>,
            ]);
          }
        } else {
          cols = ['Code', 'Name', 'Pay Model', 'Gross', 'Deductions', 'Net Payable', 'Bank / Account'];
          for (const s of filteredStaff) {
            const p = getPayrollNums(s);
            const acct = s.accountNo ? maskTail(s.accountNo, maskSensitive ? 4 : 16) : '-';
            const bankStr = s.bankName ? `${s.bankName} (${acct})` : (s.payMode || '-');
            exportRows.push([s.code, s.name, s.salaryType, inr(p.gross, pdfSafe), inr(p.deductions, pdfSafe), inr(p.net, pdfSafe), bankStr]);
            richRows.push([
              <span className="staff-grid-code">{s.code}</span>,
              <strong className="staff-grid-strong">{s.name}</strong>,
              <span className="staff-grid-chip">{s.salaryType}</span>,
              <span className="staff-grid-mono">{inr(p.gross, pdfSafe)}</span>,
              <span className="staff-grid-mono">{inr(p.deductions, pdfSafe)}</span>,
              <strong className="staff-grid-money">{inr(p.net, pdfSafe)}</strong>,
              <span>{bankStr}</span>,
            ]);
          }
        }
      } else if (key === 'att_daily') {
        cols = ['Code', 'Name', 'Department', 'Branch', 'As of Date', 'Check-in', 'Check-out', 'Status'];
        for (const s of filteredStaff) {
          const attEmp = attEmpMap.get(s.id);
          const br = branchName(db, s.branchId);
          const st = attEmp ? dayStatus(db, attEmp, effectiveAsOf) : null;
          exportRows.push([s.code, s.name, s.dept || '-', br, formatDateDDMMYYYY(effectiveAsOf), st?.rec?.in || '-', st?.rec?.out || '-', st?.label ?? 'Not marked']);
          richRows.push([
            <span className="staff-grid-code">{s.code}</span>,
            <strong className="staff-grid-strong">{s.name}</strong>,
            <span className="staff-grid-chip">{s.dept || '-'}</span>,
            <span>{br}</span>,
            <span className="staff-grid-mono">{formatDateDDMMYYYY(effectiveAsOf)}</span>,
            <span className="staff-grid-mono">{st?.rec?.in || '-'}</span>,
            <span className="staff-grid-mono">{st?.rec?.out || '-'}</span>,
            <span className="staff-grid-chip">{st?.label ?? 'Not marked'}</span>,
          ]);
        }
      } else if (key === 'att_monthly' || key === 'att_exceptions') {
        cols = key === 'att_exceptions'
          ? ['Code', 'Name', 'Department', 'Late Marks', 'Half-days', 'Absent', 'OT Hours']
          : ['Code', 'Name', 'Department', 'Present', 'Half-days', 'Leave', 'Absent', 'Worked', 'OT'];
        for (const s of filteredStaff) {
          const attEmp = attEmpMap.get(s.id);
          const sum = attEmp ? summary(db, attEmp, effectiveFrom, effectiveAsOf) : null;
          if (key === 'att_exceptions') {
            exportRows.push([s.code, s.name, s.dept || '-', sum?.late ?? 0, sum?.halfDays ?? 0, sum?.absent ?? 0, formatMinutesToHHMM(sum?.ot ?? 0)]);
            richRows.push([
              <span className="staff-grid-code">{s.code}</span>,
              <strong className="staff-grid-strong">{s.name}</strong>,
              <span className="staff-grid-chip">{s.dept || '-'}</span>,
              <span className="staff-grid-mono">{sum?.late ?? 0}</span>,
              <span className="staff-grid-mono">{sum?.halfDays ?? 0}</span>,
              <span className="staff-grid-mono">{sum?.absent ?? 0}</span>,
              <span className="staff-grid-mono">{formatMinutesToHHMM(sum?.ot ?? 0)}</span>,
            ]);
          } else {
            exportRows.push([
              s.code,
              s.name,
              s.dept || '-',
              sum?.present ?? 0,
              sum?.halfDays ?? 0,
              sum?.leave ?? 0,
              sum?.absent ?? 0,
              formatMinutesToHHMM(sum?.worked ?? 0),
              formatMinutesToHHMM(sum?.ot ?? 0),
            ]);
            richRows.push([
              <span className="staff-grid-code">{s.code}</span>,
              <strong className="staff-grid-strong">{s.name}</strong>,
              <span className="staff-grid-chip">{s.dept || '-'}</span>,
              <span className="staff-grid-mono">{sum?.present ?? 0}</span>,
              <span className="staff-grid-mono">{sum?.halfDays ?? 0}</span>,
              <span className="staff-grid-mono">{sum?.leave ?? 0}</span>,
              <span className="staff-grid-mono">{sum?.absent ?? 0}</span>,
              <span className="staff-grid-mono">{formatMinutesToHHMM(sum?.worked ?? 0)}</span>,
              <span className="staff-grid-mono">{formatMinutesToHHMM(sum?.ot ?? 0)}</span>,
            ]);
          }
        }
      } else if (key === 'leave_balance') {
        cols = ['Code', 'Name', 'Department', 'Approved Days', 'Pending Days', 'Remaining Quota'];
        const totalQuota = db.leaveTypes.reduce((a, lt) => a + lt.days, 0);
        for (const s of filteredStaff) {
          const empLeaves = db.leaves.filter(l => l.empId === s.id);
          const used = empLeaves.filter(l => l.status === 'Approved').reduce((a, l) => a + inclusiveDays(l.from, l.to), 0);
          const pending = empLeaves.filter(l => l.status === 'Pending').reduce((a, l) => a + inclusiveDays(l.from, l.to), 0);
          const rem = Math.max(0, totalQuota - used);
          exportRows.push([s.code, s.name, s.dept || '-', used, pending, rem]);
          richRows.push([
            <span className="staff-grid-code">{s.code}</span>,
            <strong className="staff-grid-strong">{s.name}</strong>,
            <span className="staff-grid-chip">{s.dept || '-'}</span>,
            <span className="staff-grid-mono">{used}</span>,
            <span className="staff-grid-mono">{pending}</span>,
            <strong className="staff-grid-money">{rem}</strong>,
          ]);
        }
      } else if (key === 'leave_history') {
        cols = ['Code', 'Employee', 'Leave Type', 'From', 'To', 'Days', 'Status'];
        const staffMap = new Map(filteredStaff.map(s => [s.id, s]));
        const ltMap = new Map(db.leaveTypes.map(lt => [lt.id, lt.name]));
        const matchingLeaves = db.leaves.filter(l => staffMap.has(l.empId) && l.from <= effectiveAsOf);
        for (const l of matchingLeaves) {
          const s = staffMap.get(l.empId);
          if (!s) continue;
          const days = inclusiveDays(l.from, l.to);
          exportRows.push([s.code, s.name, ltMap.get(l.typeId) || 'Leave', formatDateDDMMYYYY(l.from), formatDateDDMMYYYY(l.to), days, l.status]);
          richRows.push([
            <span className="staff-grid-code">{s.code}</span>,
            <strong className="staff-grid-strong">{s.name}</strong>,
            <span className="staff-grid-chip">{ltMap.get(l.typeId) || 'Leave'}</span>,
            <span className="staff-grid-mono">{formatDateDDMMYYYY(l.from)}</span>,
            <span className="staff-grid-mono">{formatDateDDMMYYYY(l.to)}</span>,
            <span className="staff-grid-mono">{days}</span>,
            <span className="staff-grid-chip">{l.status}</span>,
          ]);
        }
      } else if (key === 'docs') {
        cols = ['Code', 'Name', 'Aadhaar', 'PAN', 'Address proof'];
        for (const s of filteredStaff) {
          const hasAadhaar = hasDoc(s, 'Aadhaar');
          const hasPan = hasDoc(s, 'PAN');
          const hasAddr = hasDoc(s, 'Address proof');
          exportRows.push([s.code, s.name, hasAadhaar ? 'Yes' : 'No', hasPan ? 'Yes' : 'No', hasAddr ? 'Yes' : 'No']);
          richRows.push([
            <span className="staff-grid-code">{s.code}</span>,
            <strong className="staff-grid-strong">{s.name}</strong>,
            renderDocPill(hasAadhaar),
            renderDocPill(hasPan),
            renderDocPill(hasAddr),
          ]);
        }
      } else if (key === 'org_summary') {
        cols = ['Metric', 'Count / Value', 'Notes'];
        const total = filteredStaff.length;
        const active = filteredStaff.filter(s => s.status === 'Active').length;
        const prob = filteredStaff.filter(s => s.status === 'Probation').length;
        const leave = filteredStaff.filter(s => s.status === 'On Leave').length;
        const inactive = filteredStaff.filter(s => s.status === 'Inactive').length;
        const payrollTotal = filteredStaff.reduce((a, s) => a + getPayrollNums(s).net, 0);
        const rowsList: Array<[string, string | number, string]> = [
          ['Total Employees', total, `${branchLabel} · ${deptLabel}`],
          ['Active Employees', active, total ? `${Math.round((active / total) * 100)}% of workforce` : '0%'],
          ['On Probation', prob, 'Currently in probation period'],
          ['On Leave', leave, 'Marked On Leave in staff profile'],
          ['Inactive / Exited', inactive, 'Inactive staff accounts'],
          ['Branches Covered', branchFilter ? 1 : db.branches.length, 'Active organizational branches'],
          ['Departments Covered', deptFilter ? 1 : departments.length, 'Active operational departments'],
          ['Net Payroll Exposure', allowPayroll ? inr(payrollTotal, pdfSafe) : 'Redacted', allowPayroll ? 'Payroll Restricted view' : 'Select Payroll Restricted to view'],
        ];
        exportRows = rowsList;
        richRows = rowsList.map(([m, v, note]) => [
          <strong className="staff-grid-strong">{m}</strong>,
          <span className="staff-grid-chip is-count">{v}</span>,
          <span className="att-note">{note}</span>,
        ]);
      } else {
        // 'employees' Employee Master
        cols = ['Code', 'Name', 'Department', 'Designation', 'Branch', 'Joined', 'Status', 'Phone'];
        for (const s of filteredStaff) {
          const br = branchName(db, s.branchId);
          const phoneVal = maskPhoneValue(s.phone, classification, maskSensitive);
          exportRows.push([s.code, s.name, s.dept || '-', s.role || '-', br, s.joinDate || '-', s.status, phoneVal]);
          richRows.push([
            <span className="staff-grid-code">{s.code}</span>,
            <strong className="staff-grid-strong">{s.name}</strong>,
            <span className="staff-grid-chip">{s.dept || '-'}</span>,
            <span>{s.role || '-'}</span>,
            <span>{br}</span>,
            <span className="staff-grid-mono">{s.joinDate || '-'}</span>,
            renderStatusPill(s.status),
            <span className="staff-grid-mono">{phoneVal}</span>,
          ]);
        }
      }

      const orgBuilt = buildOrgSections(report.title, cols, exportRows, pdfSafe);
      const payload: EnterpriseReportPayload = {
        reportKey: key,
        reportTitle: report.title,
        category: report.category,
        organizationName: 'Washdoor',
        branchLabel,
        departmentLabel: deptLabel,
        statusLabel,
        fromDate: formatDateDDMMYYYY(effectiveFrom),
        toDate: formatDateDDMMYYYY(effectiveAsOf),
        asOfDate: formatDateDDMMYYYY(effectiveAsOf),
        generatedBy: 'Authorized HR / Admin',
        classification,
        maskSensitive,
        kpis: customKpis ?? orgBuilt.kpis,
        primaryHead: cols,
        primaryRows: exportRows,
        sections: customSections ?? orgBuilt.sections,
        employeeMeta,
      };

      return { cols, exportRows, richRows, payload };
    };

    return {
      ui: buildForMode(false),
      pdf: buildForMode(true),
    };
  }, [
    branchFilter,
    classification,
    db,
    deptFilter,
    departments.length,
    effectiveAsOf,
    effectiveFrom,
    filteredStaff,
    formatMoney,
    key,
    maskSensitive,
    payrollRowByEmpId,
    report.category,
    report.title,
    selectedSingleEmp,
    statusFilter,
    t,
  ]);

  const tableCols = useTableColumns(`staff_rep_v2_${key}`, built.ui.cols, {
    required: built.ui.cols.slice(0, 1),
    adaptivePopover: true,
  });

  const filteredPreview = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { richRows: built.ui.richRows, exportRows: built.ui.exportRows };
    const richRows: ReactNode[][] = [];
    const exportRows: ReportCell[][] = [];
    built.ui.exportRows.forEach((row, idx) => {
      if (row.some(cell => String(cell).toLowerCase().includes(q))) {
        richRows.push(built.ui.richRows[idx]);
        exportRows.push(row);
      }
    });
    return { richRows, exportRows };
  }, [built.ui.exportRows, built.ui.richRows, query]);

  const runExport = (fmt: EnterpriseExportFormat): void => {
    const payload = fmt === 'pdf' ? built.pdf.payload : built.ui.payload;
    const empSuffix = key === 'employee_profile' && selectedSingleEmp ? `-${selectedSingleEmp.code}` : '';
    const filename = `washdoor-${key}${empSuffix}-${classification}-${effectiveAsOf}`;
    if (fmt === 'csv') exportEnterpriseCsv(payload, filename);
    else if (fmt === 'xlsx') void exportEnterpriseExcel(payload, filename);
    else void exportEnterprisePdf(payload, filename);

    const filterSummary = `${payload.branchLabel} · ${payload.departmentLabel} · ${payload.fromDate} to ${payload.asOfDate}`;
    const updated = appendExportHistory({
      reportKey: key,
      reportTitle: report.title,
      category: report.category,
      classification,
      format: fmt,
      recordCount: payload.primaryRows.length,
      filterSummary,
    });
    setExportHistory(updated);
    onNotify?.(`Exported ${report.title} (${CLASSIFICATION_META[classification].label}) as ${fmt.toUpperCase()}.`);
  };

  const clsMeta = CLASSIFICATION_META[classification];
  const hasFilters = Boolean(branchFilter || deptFilter || statusFilter || empFilter || query);

  return (
    <div className="staff-rep-enterprise">
      {/* Top Enterprise Filter & Sensitivity Configuration Card */}
      <Card
        title="Export Report Configuration & Security"
        icon={<Icon name="reports" size={16} />}
        right={
          <div className="staff-export-bar no-print">
            <span className={`staff-rep-cls-pill is-${classification}`}>{clsMeta.badge}</span>
            <button
              type="button"
              className={`mini${showHistory ? ' on' : ''}`}
              onClick={() => setShowHistory(v => !v)}
            >
              Export History ({exportHistory.length})
            </button>
            <button
              type="button"
              className="mini staff-export-btn"
              onClick={() => runExport('xlsx')}
              disabled={built.ui.exportRows.length === 0}
            >
              <Icon name="download" size={14} />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              className="mini staff-export-btn"
              onClick={() => runExport('pdf')}
              disabled={built.pdf.exportRows.length === 0}
            >
              <Icon name="download" size={14} />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              className="mini staff-export-btn"
              onClick={() => runExport('csv')}
              disabled={built.ui.exportRows.length === 0}
            >
              <Icon name="download" size={14} />
              <span>Export CSV</span>
            </button>
            <button type="button" className="mini staff-export-btn" onClick={() => printSheet()}>
              <Icon name="printer" size={14} />
              <span>Print</span>
            </button>
          </div>
        }
      >
        <div className="staff-rep-config-grid">
          <div className="staff-rep-fld">
            <span>Branch</span>
            <StaffSelect
              value={branchFilter}
              onChange={setBranchFilter}
              ariaLabel="Filter by branch"
              options={[{ value: '', label: 'All branches' }, ...db.branches.map(b => ({ value: b.id, label: b.name }))]}
            />
          </div>
          <div className="staff-rep-fld">
            <span>Department</span>
            <StaffSelect
              value={deptFilter}
              onChange={setDeptFilter}
              ariaLabel="Filter by department"
              options={[{ value: '', label: 'All departments' }, ...departments.map(d => ({ value: d, label: d }))]}
            />
          </div>
          <div className="staff-rep-fld">
            <span>Employee Status</span>
            <StaffSelect
              value={statusFilter}
              onChange={v => setStatusFilter(v as StaffStatus | '')}
              ariaLabel="Filter by employment status"
              options={[
                { value: '', label: 'All statuses' },
                { value: 'Active', label: 'Active' },
                { value: 'Probation', label: 'Probation' },
                { value: 'On Leave', label: 'On Leave' },
                { value: 'Inactive', label: 'Inactive' },
              ]}
            />
          </div>
          <div className="staff-rep-fld">
            <span>{key === 'employee_profile' ? 'Target Employee' : 'Employee (Optional)'}</span>
            <StaffSelect
              value={activeEmpFilter}
              onChange={setEmpFilter}
              ariaLabel="Select employee"
              options={[
                { value: '', label: `All employees (${scopedStaff.length})` },
                ...scopedStaff.map(s => ({ value: s.id, label: `${s.name} (${s.code})` })),
              ]}
            />
          </div>
          <div className="staff-rep-fld">
            <span>From Date</span>
            <StaffDatePicker value={fromDate} onChange={setFromDate} maxDate={effectiveAsOf} ariaLabel="From date" />
          </div>
          <div className="staff-rep-fld">
            <span>To / As of Date</span>
            <StaffDatePicker value={toDate} onChange={setToDate} maxDate={today} ariaLabel="To date" />
          </div>
          <div className="staff-rep-fld">
            <span>Export Classification</span>
            <StaffSelect
              value={classification}
              onChange={v => setClassification(v as ExportClassification)}
              ariaLabel="Export classification"
              options={[
                { value: 'shareable', label: 'Shareable (Redacted)' },
                { value: 'hr_confidential', label: 'HR Confidential' },
                { value: 'payroll_restricted', label: 'Payroll Restricted' },
              ]}
            />
          </div>
          <div className="staff-rep-fld staff-rep-fld-actions">
            <span>Privacy</span>
            <div className="staff-rep-privacy-row">
              <label className="staff-rep-mask-chk">
                <input type="checkbox" checked={maskSensitive} onChange={e => setMaskSensitive(e.target.checked)} />
                <span>Mask IDs &amp; bank</span>
              </label>
              {hasFilters && (
                <button
                  type="button"
                  className="mini"
                  onClick={() => {
                    setBranchFilter('');
                    setDeptFilter('');
                    setStatusFilter('');
                    setEmpFilter('');
                    setQuery('');
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="staff-rep-preview-strip">
          <div>
            <strong>{report.title}</strong> · {built.ui.payload.branchLabel} · {built.ui.payload.departmentLabel} ·{' '}
            {built.ui.payload.fromDate} to {built.ui.payload.asOfDate}
          </div>
          <span className="att-note">{clsMeta.guidance}</span>
        </div>
      </Card>

      {showHistory && (
        <Card
          title="Export Audit History"
          icon={<Icon name="history" size={16} />}
          right={
            exportHistory.length > 0 ? (
              <button
                type="button"
                className="mini"
                onClick={() => {
                  clearExportHistory();
                  setExportHistory([]);
                }}
              >
                Clear history
              </button>
            ) : undefined
          }
        >
          <Tbl
            head={['Timestamp', 'Report', 'Classification', 'Format', 'Rows', 'Filter Scope', 'Status']}
            rows={exportHistory.map(h => [
              <span className="staff-grid-mono">{h.timestamp}</span>,
              <strong className="staff-grid-strong">{h.reportTitle}</strong>,
              <span className={`staff-rep-cls-pill is-${h.classification}`}>{CLASSIFICATION_META[h.classification].label}</span>,
              <span className="staff-grid-chip">{h.format.toUpperCase()}</span>,
              <span className="staff-grid-mono">{h.recordCount}</span>,
              <span className="att-note">{h.filterSummary}</span>,
              <span className="staff-grid-badge is-yes">{h.status}</span>,
            ])}
            defaultPageSize={5}
            empty="No exports generated yet."
          />
        </Card>
      )}

      {/* Main Categorized Split Layout */}
      <div className={`staff-split staff-split-tall${key === 'docs' ? ' is-docs-view' : ''}`}>
        <Card title={t('staff_rep_types', 'Report Catalog')} icon={<Icon name="reports" size={16} />}>
          <div className="staff-rep-catalog">
            {CATEGORIES.map(cat => (
              <div key={cat} className="staff-rep-cat-group">
                <div className="staff-rep-cat-title">{cat} Reports</div>
                <div className="staff-side-list">
                  {REPORTS.filter(r => r.category === cat).map(r => {
                    const on = r.key === key;
                    return (
                      <button
                        key={r.key}
                        type="button"
                        className={`staff-side-item${on ? ' on' : ''}`}
                        onClick={() => {
                          setKey(r.key);
                          setQuery('');
                        }}
                      >
                        <span style={{ minWidth: 0 }}>
                          <b style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>{t(r.titleKey, r.title)}</span>
                            {r.sensitive && <span className="staff-rep-sens-dot" title="Restricted / Sensitive data" />}
                          </b>
                          <small>{r.desc}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {key === 'docs' ? (
          <div className="staff-rep-docs-view">
            <div className="att-card staff-rep-docs-head">
              <div className="att-card-title">
                <span className="att-card-ico"><Icon name="regularize" size={16} /></span>
                <div>
                  <h3>{t('staff_rep_docs', 'Document Compliance')}</h3>
                  <p className="att-note" style={{ margin: 0 }}>{report.desc}.</p>
                </div>
              </div>
            </div>
            <DocumentsPage onNotify={onNotify} />
          </div>
        ) : (
          <Card
            title={
              key === 'employee_profile'
                ? selectedSingleEmp
                  ? `${report.title}: ${selectedSingleEmp.name} (${selectedSingleEmp.code})`
                  : `${report.title}: All Employees (Bulk · ${filteredStaff.length})`
                : t(report.titleKey, report.title)
            }
            icon={<Icon name="reports" size={16} />}
            right={
              <div className="staff-rep-right-tools">
                <span className="staff-rep-count">{filteredPreview.richRows.length} row(s)</span>
                {tableCols.control}
              </div>
            }
          >
            <div className="staff-split-body">
              <div className="staff-rep-kpi-row">
                {built.ui.payload.kpis.map(k => (
                  <div key={k.label} className="staff-rep-kpi-box">
                    <span>{k.label}</span>
                    <strong>{k.value}</strong>
                  </div>
                ))}
              </div>

              {key === 'employee_profile' && built.ui.payload.employeeMeta && (
                <div className="staff-rep-emp-dossier">
                  {built.ui.payload.employeeMeta.map(([lbl, val]) => (
                    <div key={lbl} className="staff-rep-dossier-item">
                      <span>{lbl}</span>
                      <strong>{val}</strong>
                    </div>
                  ))}
                </div>
              )}

              <div className="staff-rep-toolbar">
                <div className="staff-rep-meta">
                  <span className="att-note">{report.desc}. As of {built.ui.payload.asOfDate}.</span>
                </div>
                <label className="staff-rep-search">
                  <Icon name="search" size={14} />
                  <input
                    type="search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={t('staff_search_placeholder', 'Filter table rows...')}
                    aria-label="Filter report table"
                  />
                </label>
              </div>

              <Tbl
                resizable
                resizeKey={`washdoor_staff_reports_${key}_col_widths`}
                className="staff-rep-tbl"
                head={built.ui.cols}
                visibleIndices={tableCols.visibleIndices}
                rows={filteredPreview.richRows}
                defaultPageSize={10}
                empty={loading && staff.length === 0 ? 'Loading report...' : error ? error : t('staff_no_data', 'No matching rows found.')}
              />

              {error && !loading && (
                <div className="staff-err" role="alert">
                  <span>{error}</span>
                  <button type="button" className="mini" onClick={() => { void reload(); }}>Retry</button>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
