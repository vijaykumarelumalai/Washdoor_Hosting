import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createPerformanceReview,
  listPerformanceReviews,
  updatePerformanceReview,
} from '@/features/staff-management/services/employeePerformanceService';
import type {
  CreatePerformanceReviewRequest,
  EmployeePerformanceReviewDto,
  UpdatePerformanceReviewRequest,
} from '@/features/staff-management/types/employeePerformance.types';
import { staffErrorMessage } from './staffHookUtils';

export function useEmployeePerformance(employeeId: string): {
  reviews: EmployeePerformanceReviewDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  create: (body: CreatePerformanceReviewRequest) => Promise<EmployeePerformanceReviewDto>;
  update: (reviewId: string, body: UpdatePerformanceReviewRequest) => Promise<EmployeePerformanceReviewDto>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [reviews, setReviews] = useState<EmployeePerformanceReviewDto[]>([]);
  const [loading, setLoading] = useState(Boolean(employeeId));
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated || !employeeId) {
      setReviews([]);
      setLoading(Boolean(employeeId) && authLoading);
      return;
    }
    setLoading(true);
    try {
      setReviews(await listPerformanceReviews(employeeId));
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
    reviews,
    loading,
    error,
    reload,
    create: async (body) => {
      const created = await createPerformanceReview(employeeId, body);
      await reload();
      return created;
    },
    update: async (reviewId, body) => {
      const updated = await updatePerformanceReview(employeeId, reviewId, body);
      await reload();
      return updated;
    },
  };
}
