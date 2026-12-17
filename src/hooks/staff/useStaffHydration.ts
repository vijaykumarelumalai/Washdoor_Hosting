import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { useEmployees } from './useEmployees';
import { useDepartments } from './useDepartments';
import { useStaffDesignations } from './useStaffDesignations';
import { staffErrorMessage } from './staffHookUtils';
import { getCompensation, updateCompensation } from '@/services/employeeCompensationService';
import { getEsiProfile, updateEsiProfile } from '@/services/employeeEsiService';
import { getPfProfile, updatePfProfile } from '@/services/employeePfService';
import {
  createDocument,
  deleteDocument,
  updateDocument,
} from '@/services/employeeDocumentService';
import { listStores, type StoreOption } from '@/services/storeService';
import {
  resolveReferenceIds,
  toCompensationRequest,
  toCreateEmployeeRequest,
  toDocumentRequest,
  toEsiProfileRequest,
  toPfProfileRequest,
  toStaffMember,
  toUpdateEmployeeRequest,
  type StaffHydration,
} from '@/features/staff-management/staffApiAdapter';
import type { StaffMember } from '@/features/staff-management/staff.types';
import type { EmployeeCompensationProfileDto } from '@/types/employeeCompensation.types';
import type { EmployeeEsiProfileDto, EmployeePfProfileDto } from '@/types/employeeStatutory.types';

interface EmployeeDetails {
  compensation?: EmployeeCompensationProfileDto;
  pf?: EmployeePfProfileDto;
  esi?: EmployeeEsiProfileDto;
  documents: StaffHydration['documents'];
}

export function useStaffHydration(): {
  staff: StaffMember[];
  loading: boolean;
  error: string;
  departments: StaffHydration['departments'];
  designations: StaffHydration['designations'];
  stores: StoreOption[];
  reload: () => Promise<void>;
  hydrationFor: (employeeId: string) => StaffHydration;
  createStaff: (data: Omit<StaffMember, 'id'>) => Promise<StaffMember>;
  updateStaff: (id: string, changes: Partial<StaffMember>) => Promise<StaffMember>;
  removeStaff: (id: string) => Promise<void>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const employeesHook = useEmployees();
  const departmentsHook = useDepartments();
  const designationsHook = useStaffDesignations();
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [details, setDetails] = useState<Record<string, EmployeeDetails>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const baseHydration = useMemo<StaffHydration>(
    () => ({
      departments: departmentsHook.departments,
      designations: designationsHook.designations,
      stores,
    }),
    [departmentsHook.departments, designationsHook.designations, stores],
  );

  const staff = useMemo(
    () =>
      employeesHook.employees.map(employee => {
        const extra = details[employee.id];
        return toStaffMember(employee, {
          ...baseHydration,
          compensation: extra?.compensation,
          pf: extra?.pf,
          esi: extra?.esi,
          documents: extra?.documents,
        });
      }),
    [employeesHook.employees, details, baseHydration],
  );

  const hydrationFor = useCallback(
    (employeeId: string): StaffHydration => {
      const extra = details[employeeId];
      return {
        ...baseHydration,
        compensation: extra?.compensation,
        pf: extra?.pf,
        esi: extra?.esi,
        documents: extra?.documents,
      };
    },
    [details, baseHydration],
  );

  const reload = useCallback(async (): Promise<void> => {
    await Promise.all([
      employeesHook.reload(),
      departmentsHook.reload(),
      designationsHook.reload(),
    ]);
  }, [employeesHook.reload, departmentsHook.reload, designationsHook.reload]);

  useEffect(() => {
    let cancelled = false;
    async function hydrate(): Promise<void> {
      if (authLoading || !isAuthenticated) {
        if (!cancelled) {
          setLoading(authLoading);
          if (!authLoading && !isAuthenticated) {
            setStores([]);
            setDetails({});
          }
        }
        return;
      }
      if (employeesHook.loading || departmentsHook.loading || designationsHook.loading) return;
      setLoading(true);
      try {
        const storeList = await listStores();
        const next: Record<string, EmployeeDetails> = {};
        await Promise.all(
          employeesHook.employees.map(async employee => {
            const [compensation, pf, esi, documents] = await Promise.all([
              getCompensation(employee.id).catch(() => undefined),
              getPfProfile(employee.id).catch(() => undefined),
              getEsiProfile(employee.id).catch(() => undefined),
              employeesHook.documentsFor(employee.id),
            ]);
            next[employee.id] = { compensation, pf, esi, documents };
          }),
        );
        if (!cancelled) {
          setStores(storeList);
          setDetails(next);
          setError(employeesHook.error || departmentsHook.error || designationsHook.error);
        }
      } catch (caught) {
        if (!cancelled) setError(staffErrorMessage(caught));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    isAuthenticated,
    employeesHook.employees,
    employeesHook.loading,
    employeesHook.error,
    employeesHook.documentsFor,
    departmentsHook.departments,
    departmentsHook.loading,
    departmentsHook.error,
    designationsHook.designations,
    designationsHook.loading,
    designationsHook.error,
  ]);

  const createStaff = useCallback(
    async (data: Omit<StaffMember, 'id'>): Promise<StaffMember> => {
      const hydration = hydrationFor('');
      const ids = resolveReferenceIds(data, hydration);
      const employee = await employeesHook.create(toCreateEmployeeRequest(data, ids));
      const [compensation, pf, esi] = await Promise.all([
        updateCompensation(employee.id, toCompensationRequest(data, 0)),
        updatePfProfile(employee.id, toPfProfileRequest(data, 0)),
        updateEsiProfile(employee.id, toEsiProfileRequest(data, 0)),
      ]);
      await Promise.all(
        data.documents
          .filter(document => Boolean(document.storedFileId))
          .map(document => createDocument(employee.id, toDocumentRequest(document))),
      );
      await reload();
      return toStaffMember(employee, {
        ...hydration,
        compensation,
        pf,
        esi,
        documents: data.documents,
      });
    },
    [employeesHook, hydrationFor, reload],
  );

  const updateStaff = useCallback(
    async (id: string, changes: Partial<StaffMember>): Promise<StaffMember> => {
      const current = staff.find(member => member.id === id);
      if (!current) throw new Error('Employee not found.');
      const hydration = hydrationFor(id);
      const merged: StaffMember = { ...current, ...changes };
      const employee = await employeesHook.update(
        id,
        toUpdateEmployeeRequest(merged, resolveReferenceIds(merged, hydration), current.rowVersion ?? 0),
      );
      const promises: Promise<unknown>[] = [];
      if (changes.salaryType !== undefined || changes.baseSalary !== undefined || changes.bankName !== undefined) {
        promises.push(updateCompensation(id, toCompensationRequest(merged, current.compensationVersion ?? 0)));
      }
      if (changes.pfApplicable !== undefined || changes.pfUan !== undefined || changes.pfMemberId !== undefined) {
        promises.push(updatePfProfile(id, toPfProfileRequest(merged, current.pfVersion ?? 0)));
      }
      if (changes.esiApplicable !== undefined || changes.esiNumber !== undefined) {
        promises.push(updateEsiProfile(id, toEsiProfileRequest(merged, current.esiVersion ?? 0)));
      }
      if (changes.documents) {
        const previous = hydration.documents ?? [];
        const nextIds = new Set(changes.documents.map(document => document.storedFileId).filter(Boolean));
        for (const document of previous) {
          if (!document.id) continue;
          if (!nextIds.has(document.storedFileId)) {
            promises.push(deleteDocument(id, document.id));
          }
        }
        for (const document of changes.documents) {
          if (!document.storedFileId) continue;
          const existing = previous.find(doc => doc.storedFileId === document.storedFileId);
          if (existing?.id) {
            if (existing.expiry !== document.expiry) {
              promises.push(updateDocument(id, existing.id, { expiryDate: document.expiry }));
            }
          } else {
            promises.push(createDocument(id, toDocumentRequest(document)));
          }
        }
      }
      await Promise.all(promises);
      await reload();
      return toStaffMember(employee, hydration);
    },
    [staff, hydrationFor, employeesHook, reload],
  );

  const removeStaff = useCallback(
    async (id: string): Promise<void> => {
      await employeesHook.remove(id);
      await reload();
    },
    [employeesHook, reload],
  );

  return {
    staff,
    loading: loading || employeesHook.loading || departmentsHook.loading || designationsHook.loading,
    error: error || employeesHook.error || departmentsHook.error || designationsHook.error,
    departments: departmentsHook.departments,
    designations: designationsHook.designations,
    stores,
    reload,
    hydrationFor,
    createStaff,
    updateStaff,
    removeStaff,
  };
}
