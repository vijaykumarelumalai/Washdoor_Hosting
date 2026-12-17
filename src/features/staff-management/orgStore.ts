import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { useDepartments } from '../../hooks/staff/useDepartments';
import { useStaffDesignations } from '../../hooks/staff/useStaffDesignations';
import {
  createStore as createStoreApi,
  deleteStore as deleteStoreApi,
  getSharedStores,
  refreshStoresWithRetry,
  subscribeStores,
  updateStore as updateStoreApi,
  type CreateStoreRequest,
  type StoreOption,
} from '@/services/storeService';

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

function toCrmLevel(value: string): CrmLevel {
  return value === 'Limited' || value === 'Full' ? value : 'None';
}

function codeFrom(name: string, prefix: string): string {
  const letters = name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || prefix;
  return `${letters}-${Date.now().toString(36).toUpperCase()}`;
}

function buildStoreKey(name: string, existingStores: StoreOption[], explicitKey?: string, forceUniqueSuffix = false): string {
  const keyBase = (explicitKey || name)
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'BRANCH';
  const baseUpper = keyBase.toUpperCase();
  if (forceUniqueSuffix) {
    return `${baseUpper.slice(0, 36)}_${Date.now().toString(36).toUpperCase()}`.slice(0, 50);
  }
  let candidate = baseUpper;
  let suffix = 1;
  const existingKeys = new Set(existingStores.map(store => (store.code || '').trim().toUpperCase()).filter(Boolean));
  while (existingKeys.has(candidate)) {
    suffix += 1;
    candidate = `${baseUpper.slice(0, 42)}_${suffix}`.slice(0, 50);
  }
  return candidate;
}

function isStoreKeyConflict(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return status === 409 && /store key/i.test(msg);
}

function extractBranchManagerMap(stores: StoreOption[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const store of stores) {
    const rawId = store.settingsJson?.branchManagerEmployeeId;
    if (typeof rawId === 'string' && rawId.trim()) {
      map[store.id] = rawId.trim();
    }
  }
  return map;
}

export function useOrg(): {
  departments: OrgDepartment[];
  roles: OrgRole[];
  branchManagers: Record<string, string>;
  stores: StoreOption[];
  loading: boolean;
  error: string;
  reloadStores: () => Promise<StoreOption[]>;
  saveDepartment: (dept: OrgDepartment) => Promise<void>;
  removeDepartment: (id: string) => Promise<void>;
  saveRole: (role: OrgRole) => Promise<void>;
  removeRole: (id: string) => Promise<void>;
  createBranch: (input: { name: string; storeKey?: string; branchManagerEmployeeId?: string }) => Promise<StoreOption>;
  updateBranch: (id: string, input: { name: string; branchManagerEmployeeId?: string }) => Promise<StoreOption>;
  removeBranch: (id: string) => Promise<void>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const departmentsHook = useDepartments();
  const designationsHook = useStaffDesignations();
  const [stores, setStores] = useState<StoreOption[]>(() => getSharedStores());
  const [storeError, setStoreError] = useState('');

  useEffect(() => subscribeStores(setStores), []);

  const reloadStores = useCallback(async (): Promise<StoreOption[]> => {
    if (authLoading || !isAuthenticated) {
      setStores([]);
      return [];
    }
    const list = await refreshStoresWithRetry();
    setStoreError('');
    return list;
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      if (!authLoading && !isAuthenticated) setStores([]);
      return;
    }
    void refreshStoresWithRetry()
      .then(() => setStoreError(''))
      .catch(caught => {
        setStoreError(caught instanceof Error ? caught.message : 'Unable to load branches.');
      });
  }, [authLoading, isAuthenticated]);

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

  const branchManagers = extractBranchManagerMap(stores);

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

  const createBranch = async (input: {
    name: string;
    storeKey?: string;
    branchManagerEmployeeId?: string;
  }): Promise<StoreOption> => {
    const name = input.name.trim();
    if (!name) throw new Error('Branch name is required.');
    const currentStores = getSharedStores();
    const duplicate = currentStores.find(store => store.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) throw new Error(`Branch "${name}" already exists.`);

    const stateCode = currentStores.find(s => s.stateCode && s.stateCode.trim().length === 2)?.stateCode;
    const settingsJson: Record<string, unknown> = input.branchManagerEmployeeId?.trim()
      ? { branchManagerEmployeeId: input.branchManagerEmployeeId.trim() }
      : {};

    const createPayload = (storeKey: string): CreateStoreRequest => ({
      storeKey,
      shopName: name,
      storeBranch: name,
      stateCode,
      settingsJson,
      active: true,
    });

    const initialKey = buildStoreKey(name, currentStores, input.storeKey, false);
    let created: StoreOption;
    try {
      created = await createStoreApi(createPayload(initialKey));
    } catch (caught) {
      if (!input.storeKey && isStoreKeyConflict(caught)) {
        const retryKey = buildStoreKey(name, currentStores, undefined, true);
        created = await createStoreApi(createPayload(retryKey));
      } else {
        throw caught;
      }
    }

    await refreshStoresWithRetry(created);
    return created;
  };

  const updateBranch = async (
    id: string,
    input: { name: string; branchManagerEmployeeId?: string },
  ): Promise<StoreOption> => {
    const name = input.name.trim();
    if (!name) throw new Error('Branch name is required.');
    const currentStores = getSharedStores();
    const duplicate = currentStores.find(store => store.id !== id && store.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) throw new Error(`Branch "${name}" already exists.`);
    const existing = currentStores.find(store => store.id === id);
    const nextSettings: Record<string, unknown> = { ...(existing?.settingsJson ?? {}) };
    const managerId = input.branchManagerEmployeeId?.trim() || '';
    if (managerId) nextSettings.branchManagerEmployeeId = managerId;
    else delete nextSettings.branchManagerEmployeeId;

    const updated = await updateStoreApi(id, {
      shopName: name,
      storeBranch: name,
      stateCode: existing?.stateCode,
      settingsJson: nextSettings,
      rowVersion: existing?.rowVersion,
    });
    await refreshStoresWithRetry(updated);
    return updated;
  };

  const removeBranch = async (id: string): Promise<void> => {
    await deleteStoreApi(id);
    await refreshStoresWithRetry();
  };

  return {
    departments,
    roles,
    branchManagers,
    stores,
    loading: departmentsHook.loading || designationsHook.loading,
    error: departmentsHook.error || designationsHook.error || storeError,
    reloadStores,
    saveDepartment,
    removeDepartment,
    saveRole,
    removeRole,
    createBranch,
    updateBranch,
    removeBranch,
  };
}
