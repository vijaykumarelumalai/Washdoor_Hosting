import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createStaffDesignation,
  deleteStaffDesignation,
  listAllStaffDesignations,
  updateStaffDesignation,
} from '@/services/staffDesignationService';
import type {
  CreateStaffDesignationRequest,
  StaffDesignationDto,
  UpdateStaffDesignationRequest,
} from '@/types/staffDesignation.types';
import { staffErrorMessage } from './staffHookUtils';

export function useStaffDesignations(): {
  designations: StaffDesignationDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  create: (body: CreateStaffDesignationRequest) => Promise<StaffDesignationDto>;
  update: (id: string, body: UpdateStaffDesignationRequest) => Promise<StaffDesignationDto>;
  remove: (id: string) => Promise<void>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [designations, setDesignations] = useState<StaffDesignationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      if (!authLoading && !isAuthenticated) setDesignations([]);
      return;
    }
    setLoading(true);
    try {
      setDesignations(await listAllStaffDesignations());
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
      setDesignations([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    designations,
    loading,
    error,
    reload,
    create: async (body) => {
      const created = await createStaffDesignation(body);
      await reload();
      return created;
    },
    update: async (id, body) => {
      const updated = await updateStaffDesignation(id, body);
      await reload();
      return updated;
    },
    remove: async (id) => {
      await deleteStaffDesignation(id);
      await reload();
    },
  };
}
