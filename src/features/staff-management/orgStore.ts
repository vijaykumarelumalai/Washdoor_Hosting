import { useEffect, useState } from 'react';

export type CrmLevel = 'None' | 'Limited' | 'Full';

export interface OrgDepartment {
  id: string;
  name: string;
  headId: string;
  active: boolean;
}

export interface OrgRole {
  id: string;
  name: string;
  crmAccess: CrmLevel;
  active: boolean;
}

interface OrgState {
  departments: OrgDepartment[];
  roles: OrgRole[];
  branchManagers: Record<string, string>;
}

const STORAGE_KEY = 'washdoor_org_v1';

const DEFAULT_STATE: OrgState = {
  departments: [
    { id: 'd1', name: 'Washing', headId: '', active: true },
    { id: 'd2', name: 'Ironing', headId: '', active: true },
    { id: 'd3', name: 'Dry Clean', headId: '', active: true },
    { id: 'd4', name: 'Delivery', headId: '', active: true },
    { id: 'd5', name: 'Counter', headId: '', active: true },
    { id: 'd6', name: 'Packing', headId: '', active: true },
    { id: 'd7', name: 'Quality Check', headId: '', active: true },
    { id: 'd8', name: 'Admin', headId: '', active: true },
  ],
  roles: [
    { id: 'r1', name: 'Laundry Operator', crmAccess: 'None', active: true },
    { id: 'r2', name: 'Delivery Staff', crmAccess: 'Limited', active: true },
    { id: 'r3', name: 'Counter Executive', crmAccess: 'Limited', active: true },
    { id: 'r4', name: 'Dry Clean Specialist', crmAccess: 'None', active: true },
    { id: 'r5', name: 'Ironing Specialist', crmAccess: 'None', active: true },
    { id: 'r6', name: 'Supervisor', crmAccess: 'Full', active: true },
    { id: 'r7', name: 'Branch Manager', crmAccess: 'Full', active: true },
    { id: 'r8', name: 'Manager', crmAccess: 'Full', active: true },
  ],
  branchManagers: {},
};

function mergeDefaults<T extends { name: string }>(stored: T[] | undefined, defaults: T[]): T[] {
  if (!Array.isArray(stored) || stored.length === 0) return defaults;
  const existing = new Set(stored.map(x => x.name.trim().toLowerCase()));
  return [...stored, ...defaults.filter(d => !existing.has(d.name.trim().toLowerCase()))];
}

function loadOrgState(): OrgState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<OrgState>;
    return {
      departments: mergeDefaults(parsed.departments, DEFAULT_STATE.departments),
      roles: mergeDefaults(parsed.roles, DEFAULT_STATE.roles),
      branchManagers: parsed.branchManagers && typeof parsed.branchManagers === 'object' ? parsed.branchManagers : {},
    };
  } catch {
    return DEFAULT_STATE;
  }
}

/** Manages Staff Management departments, roles, and branch managers in browser storage. */
export function useOrg() {
  const [state, setState] = useState<OrgState>(loadOrgState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  const saveDepartment = (dept: OrgDepartment): void => {
    setState(prev => {
      const exists = prev.departments.some(d => d.id === dept.id);
      return {
        ...prev,
        departments: exists
          ? prev.departments.map(d => (d.id === dept.id ? dept : d))
          : [...prev.departments, dept],
      };
    });
  };

  const removeDepartment = (id: string): void => {
    setState(prev => ({
      ...prev,
      departments: prev.departments.filter(d => d.id !== id),
    }));
  };

  const saveRole = (role: OrgRole): void => {
    setState(prev => {
      const exists = prev.roles.some(r => r.id === role.id);
      return {
        ...prev,
        roles: exists
          ? prev.roles.map(r => (r.id === role.id ? role : r))
          : [...prev.roles, role],
      };
    });
  };

  const removeRole = (id: string): void => {
    setState(prev => ({
      ...prev,
      roles: prev.roles.filter(r => r.id !== id),
    }));
  };

  const setBranchManager = (branchId: string, staffId: string): void => {
    setState(prev => ({
      ...prev,
      branchManagers: { ...prev.branchManagers, [branchId]: staffId },
    }));
  };

  return {
    departments: state.departments,
    roles: state.roles,
    branchManagers: state.branchManagers,
    saveDepartment,
    removeDepartment,
    saveRole,
    removeRole,
    setBranchManager,
  };
}
