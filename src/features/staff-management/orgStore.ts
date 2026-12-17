import { useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { useDepartments } from '../../hooks/staff/useDepartments';
import { useStaffDesignations } from '../../hooks/staff/useStaffDesignations';
import { listStores, type StoreOption } from '@/services/storeService';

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

interface BranchManagerState {
  branchManagers: Record<string, string>;
}

const STORAGE_KEY = 'washdoor_org_v1';

function loadBranchManagers(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<BranchManagerState>;
    return parsed.branchManagers && typeof parsed.branchManagers === 'object' ? parsed.branchManagers : {};
  } catch {
    return {};
  }
}

function toCrmLevel(value: string): CrmLevel {
  return value === 'Limited' || value === 'Full' ? value : 'None';
}

function codeFrom(name: string, prefix: string): string {
  const letters = name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || prefix;
  return `${letters}-${Date.now().toString(36).toUpperCase()}`;
}

export function useOrg(): {
  departments: OrgDepartment[];
  roles: OrgRole[];
  branchManagers: Record<string, string>;
  stores: StoreOption[];
  loading: boolean;
  error: string;
  saveDepartment: (dept: OrgDepartment) => Promise<void>;
  removeDepartment: (id: string) => Promise<void>;
  saveRole: (role: OrgRole) => Promise<void>;
  removeRole: (id: string) => Promise<void>;
  setBranchManager: (branchId: string, staffId: string) => void;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const departmentsHook = useDepartments();
  const designationsHook = useStaffDesignations();
  const [branchManagers, setBranchManagersState] = useState<Record<string, string>>(loadBranchManagers);
  const [stores, setStores] = useState<StoreOption[]>([]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      if (!authLoading && !isAuthenticated) setStores([]);
      return undefined;
    }
    let cancelled = false;
    listStores()
      .then(list => {
        if (!cancelled) setStores(list);
      })
      .catch(() => {
        if (!cancelled) setStores([]);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ branchManagers }));
    } catch {
      /* ignore */
    }
  }, [branchManagers]);

  const departments: OrgDepartment[] = departmentsHook.departments.map(department => ({
    id: department.id,
    name: department.name,
    headId: department.headEmployeeId ?? '',
    active: department.active !== false,
  }));

  const roles: OrgRole[] = designationsHook.designations.map(designation => ({
    id: designation.id,
    name: designation.name,
    crmAccess: toCrmLevel(designation.defaultCrmAccess),
    active: designation.active !== false,
  }));

  const saveDepartment = async (dept: OrgDepartment): Promise<void> => {
    const exists = departmentsHook.departments.some(d => d.id === dept.id);
    if (exists) {
      await departmentsHook.update(dept.id, {
        name: dept.name,
        headEmployeeId: dept.headId || undefined,
        active: dept.active,
      });
      return;
    }
    await departmentsHook.create({
      departmentCode: codeFrom(dept.name, 'DEP'),
      name: dept.name,
      headEmployeeId: dept.headId || undefined,
      active: dept.active,
    });
  };

  const removeDepartment = async (id: string): Promise<void> => {
    await departmentsHook.remove(id);
  };

  const saveRole = async (role: OrgRole): Promise<void> => {
    const exists = designationsHook.designations.some(d => d.id === role.id);
    if (exists) {
      await designationsHook.update(role.id, {
        name: role.name,
        defaultCrmAccess: role.crmAccess,
        active: role.active,
      });
      return;
    }
    await designationsHook.create({
      designationCode: codeFrom(role.name, 'ROL'),
      name: role.name,
      defaultCrmAccess: role.crmAccess,
      active: role.active,
    });
  };

  const removeRole = async (id: string): Promise<void> => {
    await designationsHook.remove(id);
  };

  const setBranchManager = (branchId: string, staffId: string): void => {
    setBranchManagersState(previous => ({ ...previous, [branchId]: staffId }));
  };

  return {
    departments,
    roles,
    branchManagers,
    stores,
    loading: departmentsHook.loading || designationsHook.loading,
    error: departmentsHook.error || designationsHook.error,
    saveDepartment,
    removeDepartment,
    saveRole,
    removeRole,
    setBranchManager,
  };
}
