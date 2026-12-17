import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createDepartment,
  deleteDepartment,
  listAllDepartments,
  updateDepartment,
} from '@/services/departmentService';
import type {
  CreateDepartmentRequest,
  DepartmentDto,
  UpdateDepartmentRequest,
} from '@/types/department.types';
import { staffErrorMessage } from './staffHookUtils';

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
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      if (!authLoading && !isAuthenticated) setDepartments([]);
      return;
    }
    setLoading(true);
    try {
      setDepartments(await listAllDepartments());
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
      setDepartments([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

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
