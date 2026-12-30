import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createDepartment,
  deleteDepartment,
  listAllDepartments,
  updateDepartment,
} from '@/features/staff-management/services/departmentService';
import type {
  CreateDepartmentRequest,
  DepartmentDto,
  UpdateDepartmentRequest,
} from '@/features/staff-management/types/department.types';
import { createSharedListCache, staffErrorMessage } from './staffHookUtils';

const departmentsCache = createSharedListCache<DepartmentDto>();

export function useDepartments(): {
  departments: DepartmentDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  create: (body: CreateDepartmentRequest) => Promise<DepartmentDto>;
  update: (id: string, body: UpdateDepartmentRequest) => Promise<DepartmentDto>;
  remove: (id: string) => Promise<void>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [departments, setDepartments] = useState<DepartmentDto[]>(() => departmentsCache.get() ?? []);
  const [loading, setLoading] = useState<boolean>(() => departmentsCache.get() === null);
  const [error, setError] = useState('');

  useEffect(() => {
    const cached = departmentsCache.get();
    if (cached !== null) {
      setDepartments(cached);
      setLoading(false);
    }
    return departmentsCache.subscribe((next) => {
      setDepartments(next);
      setLoading(false);
    });
  }, []);

  const fetchDepartments = useCallback(async (force = false): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      if (!authLoading && !isAuthenticated) {
        departmentsCache.clear();
        setDepartments([]);
      }
      return;
    }
    const hasCached = departmentsCache.get() !== null;
    if (!hasCached) setLoading(true);
    try {
      const next = await departmentsCache.load(listAllDepartments, force);
      setDepartments(next);
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
      if (!hasCached) setDepartments([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  const reload = useCallback(async (): Promise<void> => {
    await fetchDepartments(true);
  }, [fetchDepartments]);

  useEffect(() => {
    void fetchDepartments(false);
  }, [fetchDepartments]);

  return {
    departments,
    loading,
    error,
    reload,
    create: async (body) => {
      const created = await createDepartment(body);
      await reload();
      return created;
    },
    update: async (id, body) => {
      const updated = await updateDepartment(id, body);
      await reload();
      return updated;
    },
    remove: async (id) => {
      await deleteDepartment(id);
      await reload();
    },
  };
}
