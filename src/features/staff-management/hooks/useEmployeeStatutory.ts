import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { getEsiProfile, updateEsiProfile } from '@/features/staff-management/services/employeeEsiService';
import { getPfProfile, updatePfProfile } from '@/features/staff-management/services/employeePfService';
import type {
  EmployeeEsiProfileDto,
  EmployeePfProfileDto,
  UpdateEsiProfileRequest,
  UpdatePfProfileRequest,
} from '@/features/staff-management/types/employeeStatutory.types';
import { staffErrorMessage } from './staffHookUtils';

export function useEmployeeStatutory(employeeId: string): {
  pf: EmployeePfProfileDto | null;
  esi: EmployeeEsiProfileDto | null;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  savePf: (body: UpdatePfProfileRequest) => Promise<EmployeePfProfileDto>;
  saveEsi: (body: UpdateEsiProfileRequest) => Promise<EmployeeEsiProfileDto>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [pf, setPf] = useState<EmployeePfProfileDto | null>(null);
  const [esi, setEsi] = useState<EmployeeEsiProfileDto | null>(null);
  const [loading, setLoading] = useState(Boolean(employeeId));
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated || !employeeId) {
      setPf(null);
      setEsi(null);
      setLoading(Boolean(employeeId) && authLoading);
      return;
    }
    setLoading(true);
    try {
      const [pfProfile, esiProfile] = await Promise.all([
        getPfProfile(employeeId),
        getEsiProfile(employeeId),
      ]);
      setPf(pfProfile);
      setEsi(esiProfile);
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
    pf,
    esi,
    loading,
    error,
    reload,
    savePf: async (body) => {
      const saved = await updatePfProfile(employeeId, body);
      setPf(saved);
      return saved;
    },
    saveEsi: async (body) => {
      const saved = await updateEsiProfile(employeeId, body);
      setEsi(saved);
      return saved;
    },
  };
}
