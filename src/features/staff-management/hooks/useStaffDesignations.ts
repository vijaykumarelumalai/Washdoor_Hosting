import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createStaffDesignation,
  deleteStaffDesignation,
  listAllStaffDesignations,
  updateStaffDesignation,
} from '@/features/staff-management/services/staffDesignationService';
import type {
  CreateStaffDesignationRequest,
  StaffDesignationDto,
  UpdateStaffDesignationRequest,
} from '@/features/staff-management/types/staffDesignation.types';
import { createSharedListCache, staffErrorMessage } from './staffHookUtils';

const designationsCache = createSharedListCache<StaffDesignationDto>();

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
  const [designations, setDesignations] = useState<StaffDesignationDto[]>(() => designationsCache.get() ?? []);
  const [loading, setLoading] = useState<boolean>(() => designationsCache.get() === null);
  const [error, setError] = useState('');

  useEffect(() => {
    const cached = designationsCache.get();
    if (cached !== null) {
      setDesignations(cached);
      setLoading(false);
    }
    return designationsCache.subscribe((next) => {
      setDesignations(next);
      setLoading(false);
    });
  }, []);

  const fetchDesignations = useCallback(async (force = false): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      if (!authLoading && !isAuthenticated) {
        designationsCache.clear();
        setDesignations([]);
      }
      return;
    }
    const hasCached = designationsCache.get() !== null;
    if (!hasCached) setLoading(true);
    try {
      const next = await designationsCache.load(listAllStaffDesignations, force);
      setDesignations(next);
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
      if (!hasCached) setDesignations([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  const reload = useCallback(async (): Promise<void> => {
    await fetchDesignations(true);
  }, [fetchDesignations]);

  useEffect(() => {
    void fetchDesignations(false);
  }, [fetchDesignations]);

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
