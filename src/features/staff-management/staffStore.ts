import { useStaffHydration } from '../../hooks/staff/useStaffHydration';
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

const nextStaffCodeSuffix = (list: StaffMember[]): string => {
  const max = Math.max(0, ...list.map(m => Number(m.code.replace(/\D/g, '')) || 0));
  return `EMP-${String(max + 1).padStart(3, '0')}`;
};
export const nextStaffCode = nextStaffCodeSuffix;

export function useStaff(): {
  staff: StaffMember[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  addStaff: (s: Omit<StaffMember, 'id'>) => Promise<StaffMember>;
  updateStaff: (id: string, changes: Partial<StaffMember>) => Promise<StaffMember>;
  removeStaff: (id: string) => Promise<void>;
} {
  const hydration = useStaffHydration();

  return {
    staff: hydration.staff,
    loading: hydration.loading,
    error: hydration.error,
    reload: hydration.reload,
    addStaff: hydration.createStaff,
    updateStaff: hydration.updateStaff,
    removeStaff: hydration.removeStaff,
  };
}
