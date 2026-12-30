import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { getCompensation, updateCompensation } from '@/features/staff-management/services/employeeCompensationService';
import type {
  EmployeeCompensationProfileDto,
  UpdateCompensationRequest,
} from '@/features/staff-management/types/employeeCompensation.types';
import { staffErrorMessage } from './staffHookUtils';

export function useEmployeeCompensation(employeeId: string): {
  profile: EmployeeCompensationProfileDto | null;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  save: (body: UpdateCompensationRequest) => Promise<EmployeeCompensationProfileDto>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<EmployeeCompensationProfileDto | null>(null);
  const [loading, setLoading] = useState(Boolean(employeeId));
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated || !employeeId) {
      setProfile(null);
      setLoading(Boolean(employeeId) && authLoading);
      return;
    }
    setLoading(true);
    try {
      setProfile(await getCompensation(employeeId));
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
    profile,
    loading,
    error,
    reload,
    save: async (body) => {
      const saved = await updateCompensation(employeeId, body);
      setProfile(saved);
      return saved;
    },
  };
}
