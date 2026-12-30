import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createEmployee,
  deleteEmployee,
  listAllEmployees,
  updateEmployee,
  updateEmployeeStatus,
} from '@/features/staff-management/services/employeeService';
import type {
  CreateEmployeeRequest,
  EmployeeDto,
  EmployeeListFilters,
  UpdateEmployeeRequest,
  UpdateEmployeeStatusRequest,
} from '@/features/staff-management/types/employee.types';
import { listDocuments } from '@/features/staff-management/services/employeeDocumentService';
import { createSharedListCache, staffErrorMessage } from './staffHookUtils';

const defaultEmployeesCache = createSharedListCache<EmployeeDto>();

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
  const filterKey = JSON.stringify(filters);
  const isDefaultQuery = filterKey === '{}';

  const [employees, setEmployees] = useState<EmployeeDto[]>(() =>
    isDefaultQuery ? (defaultEmployeesCache.get() ?? []) : [],
  );
  const [loading, setLoading] = useState<boolean>(() =>
    !(isDefaultQuery && defaultEmployeesCache.get() !== null),
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isDefaultQuery) return undefined;
    const cached = defaultEmployeesCache.get();
    if (cached !== null) {
      setEmployees(cached);
      setLoading(false);
    }
    return defaultEmployeesCache.subscribe((next) => {
      setEmployees(next);
      setLoading(false);
    });
  }, [isDefaultQuery]);

  const fetchEmployees = useCallback(async (force = false): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      if (!authLoading && !isAuthenticated) {
        defaultEmployeesCache.clear();
        setEmployees([]);
      }
      return;
    }
    const parsedFilters = JSON.parse(filterKey) as EmployeeListFilters;
    const hasCached = isDefaultQuery && defaultEmployeesCache.get() !== null;
    if (!hasCached) setLoading(true);
    try {
      const next = isDefaultQuery
        ? await defaultEmployeesCache.load(() => listAllEmployees(parsedFilters), force)
        : await listAllEmployees(parsedFilters);
      setEmployees(next);
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
      if (!hasCached) setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, filterKey, isAuthenticated, isDefaultQuery]);

  const reload = useCallback(async (): Promise<void> => {
    await fetchEmployees(true);
  }, [fetchEmployees]);

  useEffect(() => {
    void fetchEmployees(false);
  }, [fetchEmployees]);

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
