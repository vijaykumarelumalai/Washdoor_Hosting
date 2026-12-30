import { useState } from 'react';
import { previewSalary } from '@/features/staff-management/services/employeeSalaryPreviewService';
import type { SalaryPreviewRequest, StatutorySalaryPreviewDto } from '@/features/staff-management/types/statutoryRule.types';
import { staffErrorMessage } from './staffHookUtils';

export function useSalaryPreview(employeeId: string): {
  preview: StatutorySalaryPreviewDto | null;
  loading: boolean;
  error: string;
  calculate: (body: SalaryPreviewRequest) => Promise<StatutorySalaryPreviewDto>;
} {
  const [preview, setPreview] = useState<StatutorySalaryPreviewDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  return {
    preview,
    loading,
    error,
    calculate: async (body) => {
      if (!employeeId) throw new Error('Save the employee before calculating a salary preview.');
      setLoading(true);
      setError('');
      try {
        const result = await previewSalary(employeeId, body);
        setPreview(result);
        return result;
      } catch (caught) {
        const message = staffErrorMessage(caught);
        setError(message);
        setPreview(null);
        throw caught;
      } finally {
        setLoading(false);
      }
    },
  };
}
