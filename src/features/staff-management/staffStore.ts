import { useEffect, useState } from 'react';
import type { SalaryType, StaffMember } from './staff.types';
import { seed } from '../attendance/attendanceEngine.ts';
import { logAudit } from './auditStore.ts';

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

const STORAGE_KEY = 'washdoor_staff_v1';
const ATTENDANCE_KEY = 'washdoor_attendance_v1';

const ROLE_BY_DEPT: Record<string, string> = {
  Washing: 'Laundry Operator',
  Ironing: 'Laundry Operator',
  'Dry Clean': 'Laundry Operator',
  Delivery: 'Delivery Staff',
  Counter: 'Supervisor',
};
const JOIN_DATES = ['2022-05-09', '2023-01-16', '2023-07-03', '2023-11-20', '2024-02-12', '2024-06-12', '2025-03-10', '2025-09-01'];
const GENDERS = ['Male', 'Female', 'Male', 'Female', 'Male', 'Female', 'Male', 'Female'];
const AREAS = ['Velachery', 'Guindy', 'Adambakkam', 'Madipakkam', 'Alandur', 'Pallikaranai', 'Nanganallur', 'Mylapore'];
const EMERGENCY = ['Kumar', 'Suresh', 'Ravi', 'Devi', 'Bala', 'Mohan', 'Raja', 'Rani'];
const BANKS: [string, string][] = [
  ['State Bank of India', 'SBIN0001234'],
  ['HDFC Bank', 'HDFC0000456'],
  ['Indian Bank', 'IDIB000V012'],
  ['ICICI Bank', 'ICIC0000123'],
  ['Canara Bank', 'CNRB0000789'],
];

const LABELS: Record<string, string> = {
  name: 'Name', phone: 'Phone', email: 'Email', dob: 'Date of birth', gender: 'Gender', address: 'Address',
  emergencyName: 'Emergency contact', emergencyPhone: 'Emergency phone', dept: 'Department', role: 'Role',
  branchId: 'Branch', joinDate: 'Joining date', employmentType: 'Employment type', status: 'Status',
  salaryType: 'Salary type', baseSalary: 'Salary', bankName: 'Bank', accountNo: 'Account number', ifsc: 'IFSC',
  crmAccess: 'CRM access', username: 'Username', permissions: 'Permissions', documents: 'Documents',
};
const SALARY_KEYS = ['salaryType', 'baseSalary', 'bankName', 'accountNo', 'ifsc'];
const show = (v: unknown): string => String(v === '' || v === null || v === undefined ? '-' : v).slice(0, 40);

// Compare old record with the changes and describe what changed (for the Audit page)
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

function fillDefaults(m: StaffMember, i: number): StaffMember {
  if (!m.code.startsWith('EMP')) return m;
  const first = m.name.split(' ')[0].toLowerCase();
  const bank = BANKS[i % BANKS.length];
  return {
    ...m,
    role: m.role || ROLE_BY_DEPT[m.dept] || 'Laundry Operator',
    joinDate: m.joinDate || JOIN_DATES[i % JOIN_DATES.length],
    phone: m.phone || '98765 43' + String(210 + i),
    email: m.email || first + '@washdoor.in',
    gender: m.gender || GENDERS[i % GENDERS.length],
    dob: m.dob || '199' + (i % 10) + '-0' + ((i % 9) + 1) + '-1' + (i % 9),
    address: m.address || AREAS[i % AREAS.length] + ', Chennai',
    emergencyName: m.emergencyName || EMERGENCY[i % EMERGENCY.length],
    emergencyPhone: m.emergencyPhone || '98765 00' + String(11 + i).padStart(3, '0'),
    bankName: m.bankName || bank[0],
    accountNo: m.accountNo || '50100' + String(23456 + i * 7919).padStart(8, '0'),
    ifsc: m.ifsc || bank[1],
    documents: m.documents.length
      ? m.documents
      : [
          { type: 'Aadhaar', fileName: 'aadhaar-' + m.code + '.pdf' },
          { type: 'PAN', fileName: 'pan-' + m.code + '.pdf' },
          { type: 'Address proof', fileName: 'address-' + m.code + '.pdf' },
        ],
  };
}

function buildFromAttendance(): StaffMember[] {
  let db = seed();
  try {
    const saved = localStorage.getItem(ATTENDANCE_KEY);
    if (saved) db = { ...db, ...JSON.parse(saved) };
  } catch {
    /* use seed data */
  }
  return db.employees.map((e, i) =>
    fillDefaults(
      {
        id: e.id, code: e.code, name: e.name,
        phone: '', email: '', dob: '', gender: '', address: '',
        emergencyName: '', emergencyPhone: '',
        dept: e.dept, role: '', branchId: e.branchId, joinDate: '',
        employmentType: 'Full-time', status: i === 5 ? 'Probation' : 'Active',
        salaryType: 'Daily', baseSalary: e.rate,
        bankName: '', accountNo: '', ifsc: '',
        crmAccess: false, username: '', permissions: [], documents: [],
      },
      i
    )
  );
}

function loadStaff(): StaffMember[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return (JSON.parse(saved) as StaffMember[]).map(fillDefaults);
  } catch {
    /* fall through */
  }
  return buildFromAttendance();
}

export const nextStaffCode = (list: StaffMember[]): string => {
  const max = Math.max(0, ...list.map(m => Number(m.code.replace(/\D/g, '')) || 0));
  return `EMP-${String(max + 1).padStart(3, '0')}`;
};

export function useStaff(): {
  staff: StaffMember[];
  addStaff: (s: Omit<StaffMember, 'id' | 'code'> & { code?: string }) => StaffMember;
  updateStaff: (id: string, changes: Partial<StaffMember>) => void;
} {
  const [staff, setStaff] = useState<StaffMember[]>(loadStaff);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(staff));
    } catch {
      /* ignore */
    }
  }, [staff]);

  const addStaff = (s: Omit<StaffMember, 'id' | 'code'> & { code?: string }): StaffMember => {
    const code = s.code?.trim().toUpperCase() || nextStaffCode(staff);
    const member: StaffMember = {
      ...s,
      id: 'e' + Date.now().toString(36),
      code,
    };
    setStaff(list => [...list, member]);
    logAudit('Added', member.name + ' (' + member.code + ')', 'New employee added to ' + (member.dept || 'no department'));
    return member;
  };

  const updateStaff = (id: string, changes: Partial<StaffMember>): void => {
    const old = staff.find(m => m.id === id);
    if (old) {
      const d = describe(old, changes);
      if (d) logAudit(d.action, old.name + ' (' + old.code + ')', d.detail);
    }
    setStaff(list => list.map(m => (m.id === id ? { ...m, ...changes } : m)));
  };

  return { staff, addStaff, updateStaff };
}