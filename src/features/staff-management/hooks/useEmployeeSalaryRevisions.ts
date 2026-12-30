import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { createSalaryRevision, listSalaryRevisions } from '@/features/staff-management/services/employeeSalaryRevisionService';
import type {
  CreateSalaryRevisionRequest,
  EmployeeSalaryRevisionDto,
} from '@/features/staff-management/types/employeeSalaryRevision.types';
import { staffErrorMessage } from './staffHookUtils';

export function useEmployeeSalaryRevisions(employeeId: string): {
  revisions: EmployeeSalaryRevisionDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  create: (body: CreateSalaryRevisionRequest) => Promise<EmployeeSalaryRevisionDto>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [revisions, setRevisions] = useState<EmployeeSalaryRevisionDto[]>([]);
  const [loading, setLoading] = useState(Boolean(employeeId));
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated || !employeeId) {
      setRevisions([]);
      setLoading(Boolean(employeeId) && authLoading);
      return;
    }
    setLoading(true);
    try {
      setRevisions(await listSalaryRevisions(employeeId));
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [authLoading, employeeId, isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    revisions,
    loading,
    error,
    reload,
    create: async (body) => {
      const created = await createSalaryRevision(employeeId, body);
      await reload();
      return created;
    },
  };
}
