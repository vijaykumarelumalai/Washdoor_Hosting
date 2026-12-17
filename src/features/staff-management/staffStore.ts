import { useStaffHydration } from '../../hooks/staff/useStaffHydration';
import { logAudit } from './auditStore';
import type { SalaryType, StaffMember } from './staff.types';

export const SALARY_UNIT: Record<SalaryType, string> = {
  Monthly: 'month',
  Weekly: 'week',
  Daily: 'day',
  Hourly: 'hour',
  'Garment-based': 'garment',
  'Delivery-based': 'delivery',
  Contract: 'contract',
};

export const monthlyEstimate = (s: StaffMember): number => {
  if (s.salaryType === 'Monthly' || s.salaryType === 'Contract') return s.baseSalary;
  if (s.salaryType === 'Weekly') return s.baseSalary * 4.33;
  if (s.salaryType === 'Daily') return s.baseSalary * 26;
  if (s.salaryType === 'Hourly') return s.baseSalary * 8 * 26;
  return s.baseSalary * 200;
};

export const nextStaffCode = (list: StaffMember[]): string => {
  const max = Math.max(0, ...list.map(m => Number(m.code.replace(/\D/g, '')) || 0));
  return `EMP-${String(max + 1).padStart(3, '0')}`;
};

const LABELS: Record<string, string> = {
  name: 'Name', phone: 'Phone', email: 'Email', dob: 'Date of birth', gender: 'Gender', address: 'Address',
  emergencyName: 'Emergency contact', emergencyPhone: 'Emergency phone', dept: 'Department', role: 'Role',
  branchId: 'Branch', joinDate: 'Joining date', employmentType: 'Employment type', status: 'Status',
  salaryType: 'Salary type', baseSalary: 'Salary', bankName: 'Bank', accountNo: 'Account number', ifsc: 'IFSC',
  crmAccess: 'CRM access', username: 'Username', permissions: 'Permissions', documents: 'Documents',
};
const SALARY_KEYS = ['salaryType', 'baseSalary', 'bankName', 'accountNo', 'ifsc'];
const show = (v: unknown): string => String(v === '' || v === null || v === undefined ? '-' : v).slice(0, 40);

function describe(old: StaffMember, changes: Partial<StaffMember>): { action: string; detail: string } | null {
  const keys = (Object.keys(changes) as (keyof StaffMember)[]).filter(k => JSON.stringify(old[k]) !== JSON.stringify(changes[k]));
  if (!keys.length) return null;
  const action = keys.every(k => SALARY_KEYS.includes(k)) ? 'Salary' : keys.every(k => k === 'documents') ? 'Document' : 'Updated';
  const detail = keys
    .map(k => {
      const label = LABELS[k] ?? k;
      if (k === 'accountNo' || k === 'documents' || k === 'permissions') return label + ' changed';
      return label + ': ' + show(old[k]) + ' to ' + show(changes[k]);
    })
    .join('; ');
  return { action, detail };
}

export function useStaff(): {
  staff: StaffMember[];
  loading: boolean;
  error: string;
  addStaff: (s: Omit<StaffMember, 'id'>) => Promise<StaffMember>;
  updateStaff: (id: string, changes: Partial<StaffMember>) => Promise<StaffMember>;
  removeStaff: (id: string) => Promise<void>;
} {
  const hydration = useStaffHydration();

  const addStaff = async (s: Omit<StaffMember, 'id'>): Promise<StaffMember> => {
    const created = await hydration.createStaff(s);
    logAudit('Added', created.name + ' (' + created.code + ')', 'New employee added to ' + (created.dept || 'no department'));
    return created;
  };

  const updateStaff = async (id: string, changes: Partial<StaffMember>): Promise<StaffMember> => {
    const old = hydration.staff.find(member => member.id === id);
    const updated = await hydration.updateStaff(id, changes);
    if (old) {
      const diff = describe(old, changes);
      if (diff) logAudit(diff.action, old.name + ' (' + old.code + ')', diff.detail);
    }
    return updated;
  };

  return {
    staff: hydration.staff,
    loading: hydration.loading,
    error: hydration.error,
    addStaff,
    updateStaff,
    removeStaff: hydration.removeStaff,
  };
}
