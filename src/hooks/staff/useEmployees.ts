import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createEmployee,
  deleteEmployee,
  listAllEmployees,
  updateEmployee,
  updateEmployeeStatus,
} from '@/services/employeeService';
import type {
  CreateEmployeeRequest,
  EmployeeDto,
  EmployeeListFilters,
  UpdateEmployeeRequest,
  UpdateEmployeeStatusRequest,
} from '@/types/employee.types';
import { listDocuments } from '@/services/employeeDocumentService';
import { staffErrorMessage } from './staffHookUtils';

export function useEmployees(filters: EmployeeListFilters = {}): {
  employees: EmployeeDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  create: (body: CreateEmployeeRequest) => Promise<EmployeeDto>;
  update: (id: string, body: UpdateEmployeeRequest) => Promise<EmployeeDto>;
  updateStatus: (id: string, body: UpdateEmployeeStatusRequest) => Promise<EmployeeDto>;
  remove: (id: string) => Promise<void>;
  documentsFor: (employeeId: string) => Promise<Awaited<ReturnType<typeof listDocuments>>>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filterKey = JSON.stringify(filters);

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      if (!authLoading && !isAuthenticated) setEmployees([]);
      return;
    }
    setLoading(true);
    try {
      setEmployees(await listAllEmployees(JSON.parse(filterKey) as EmployeeListFilters));
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, filterKey, isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const documentsFor = useCallback(
    async (employeeId: string): Promise<Awaited<ReturnType<typeof listDocuments>>> => listDocuments(employeeId),
    [],
  );

  return {
    employees,
    loading,
    error,
    reload,
    create: async (body) => {
      const created = await createEmployee(body);
      await reload();
      return created;
    },
    update: async (id, body) => {
      const updated = await updateEmployee(id, body);
      await reload();
      return updated;
    },
    updateStatus: async (id, body) => {
      const updated = await updateEmployeeStatus(id, body);
      await reload();
      return updated;
    },
    remove: async (id) => {
      await deleteEmployee(id);
      await reload();
    },
    documentsFor,
  };
}
