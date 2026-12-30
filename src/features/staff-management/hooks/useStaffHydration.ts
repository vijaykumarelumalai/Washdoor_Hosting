import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import { useEmployees } from './useEmployees';
import { listAllDepartments } from '@/features/staff-management/services/departmentService';
import { listAllStaffDesignations } from '@/features/staff-management/services/staffDesignationService';
import { useDepartments } from './useDepartments';
import { useStaffDesignations } from './useStaffDesignations';
import { staffErrorMessage } from './staffHookUtils';
import { getCompensation, updateCompensation } from '@/features/staff-management/services/employeeCompensationService';
import { getEsiProfile, updateEsiProfile } from '@/features/staff-management/services/employeeEsiService';
import { getPfProfile, updatePfProfile } from '@/features/staff-management/services/employeePfService';
import {
  createDocument,
  deleteDocument,
  listDocuments,
  updateDocument,
} from '@/features/staff-management/services/employeeDocumentService';
import { getSharedStores, listStores, subscribeStores, type StoreOption } from '@/services/storeService';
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
import type { EmployeeCompensationProfileDto } from '@/features/staff-management/types/employeeCompensation.types';
import type { EmployeeEsiProfileDto, EmployeePfProfileDto } from '@/features/staff-management/types/employeeStatutory.types';

interface EmployeeDetails {
  compensation?: EmployeeCompensationProfileDto;
  pf?: EmployeePfProfileDto;
  esi?: EmployeeEsiProfileDto;
  documents: StaffHydration['documents'];
}

interface SharedHydrationCache {
  details: Record<string, EmployeeDetails>;
  sig: string;
  hydratedAt: number;
}

const HYDRATION_TTL_MS = 15000;
let sharedHydrationCache: SharedHydrationCache | null = null;
let inFlightHydration: {
  key: string;
  promise: Promise<{ storeList: StoreOption[]; next: Record<string, EmployeeDetails> }>;
} | null = null;
const detailListeners = new Set<(next: Record<string, EmployeeDetails>) => void>();

function publishSharedDetails(next: Record<string, EmployeeDetails>, sig: string): void {
  sharedHydrationCache = { details: next, sig, hydratedAt: Date.now() };
  detailListeners.forEach(listener => listener(next));
}

function clearSharedDetails(): void {
  sharedHydrationCache = null;
  inFlightHydration = null;
}

async function withFreshLists(h: StaffHydration): Promise<StaffHydration> {
  const [departments, designations] = await Promise.all([listAllDepartments(), listAllStaffDesignations()]);
  return { ...h, departments, designations };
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
  const [stores, setStores] = useState<StoreOption[]>(() => getSharedStores());
  const [details, setDetails] = useState<Record<string, EmployeeDetails>>(() => sharedHydrationCache?.details ?? {});
  const [loading, setLoading] = useState(() => sharedHydrationCache === null);
  const [error, setError] = useState('');

  useEffect(() => subscribeStores(setStores), []);

  useEffect(() => {
    if (sharedHydrationCache) setDetails(sharedHydrationCache.details);
    const listener = (next: Record<string, EmployeeDetails>): void => setDetails(next);
    detailListeners.add(listener);
    return () => {
      detailListeners.delete(listener);
    };
  }, []);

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

  const {
    reload: reloadEmployees,
    employees,
    loading: employeesLoading,
    error: employeesError,
    documentsFor,
  } = employeesHook;
  const {
    reload: reloadDepartments,
    loading: departmentsLoading,
    error: departmentsError,
  } = departmentsHook;
  const {
    reload: reloadDesignations,
    loading: designationsLoading,
    error: designationsError,
  } = designationsHook;

  const reload = useCallback(async (): Promise<void> => {
    if (sharedHydrationCache) {
      sharedHydrationCache = { ...sharedHydrationCache, hydratedAt: 0 };
    }
    inFlightHydration = null;
    await Promise.all([
      reloadEmployees(),
      reloadDepartments(),
      reloadDesignations(),
    ]);
  }, [reloadEmployees, reloadDepartments, reloadDesignations]);

  useEffect(() => {
    let cancelled = false;
    async function hydrate(): Promise<void> {
      if (authLoading || !isAuthenticated) {
        if (!cancelled) {
          setLoading(authLoading);
          if (!authLoading && !isAuthenticated) {
            clearSharedDetails();
            setStores([]);
            setDetails({});
          }
        }
        return;
      }
      if (employeesLoading || departmentsLoading || designationsLoading) return;
      const empKey = employees.map(employee => employee.id).sort().join('|');
      const cachedStores = getSharedStores();
      const isFresh =
        sharedHydrationCache !== null &&
        sharedHydrationCache.sig === empKey &&
        Date.now() - sharedHydrationCache.hydratedAt < HYDRATION_TTL_MS &&
        cachedStores.length > 0;
      if (isFresh && sharedHydrationCache) {
        if (!cancelled) {
          setStores(cachedStores);
          setDetails(sharedHydrationCache.details);
          setError(employeesError || departmentsError || designationsError);
          setLoading(false);
        }
        return;
      }
      if (sharedHydrationCache === null) setLoading(true);
      try {
        if (!inFlightHydration || inFlightHydration.key !== empKey) {
          const req = (async () => {
            const [storeList, entries] = await Promise.all([
              listStores().catch((storeErr: unknown) => {
                const existingStores = getSharedStores();
                if (existingStores.length > 0) return existingStores;
                throw storeErr;
              }),
              Promise.all(
                employees.map(async employee => {
                  const [compensation, pf, esi, documents] = await Promise.all([
                    getCompensation(employee.id).catch(() => undefined),
                    getPfProfile(employee.id).catch(() => undefined),
                    getEsiProfile(employee.id).catch(() => undefined),
                    documentsFor(employee.id).catch(() => []),
                  ]);
                  return [employee.id, { compensation, pf, esi, documents }] as const;
                }),
              ),
            ]);
            const next: Record<string, EmployeeDetails> = Object.fromEntries(entries);
            return { storeList, next };
          })();
          const tracked = req.finally(() => {
            if (inFlightHydration?.promise === tracked) inFlightHydration = null;
          });
          inFlightHydration = { key: empKey, promise: tracked };
        }
        const { storeList, next } = await inFlightHydration.promise;
        publishSharedDetails(next, empKey);
        if (!cancelled) {
          setStores(storeList);
          setDetails(next);
          setError(employeesError || departmentsError || designationsError);
        }
      } catch (caught) {
        if (!cancelled) setError(employeesError || staffErrorMessage(caught));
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
    employees,
    employeesLoading,
    employeesError,
    documentsFor,
    departmentsHook.departments,
    departmentsLoading,
    departmentsError,
    designationsHook.designations,
    designationsLoading,
    designationsError,
  ]);

  const createStaff = useCallback(
    async (data: Omit<StaffMember, 'id'>): Promise<StaffMember> => {
      const code = data.code.trim().toUpperCase();
      const duplicate = staff.find(member => member.code.trim().toUpperCase() === code);
      if (duplicate) {
        throw new Error(`Employee code ${data.code} already exists (${duplicate.name}). Refresh and use a different code; no new employee was created.`);
      }
      const hydration = hydrationFor('');
      const ids = resolveReferenceIds(data, await withFreshLists(hydration));
      const employee = await employeesHook.create(toCreateEmployeeRequest(data, ids));
      try {
        const [latestComp, latestPf, latestEsi] = await Promise.all([
          getCompensation(employee.id).catch(() => undefined),
          getPfProfile(employee.id).catch(() => undefined),
          getEsiProfile(employee.id).catch(() => undefined),
        ]);
        const [compensation, pf, esi] = await Promise.all([
          updateCompensation(employee.id, toCompensationRequest(data, latestComp?.version ?? 0)),
          updatePfProfile(employee.id, toPfProfileRequest(data, latestPf?.version ?? 0)),
          updateEsiProfile(employee.id, toEsiProfileRequest(data, latestEsi?.version ?? 0)),
        ]);
        const createdDocs = await Promise.all(
          data.documents
            .filter(document => Boolean(document.storedFileId))
            .map(document => createDocument(employee.id, toDocumentRequest(document))),
        );
        await reload();
        window.dispatchEvent(new Event('washdoor:staff-changed'));
        return toStaffMember(employee, {
          ...hydration,
          compensation,
          pf,
          esi,
          documents: createdDocs,
        });
      } catch (caught) {
        const reason = staffErrorMessage(caught);
        await reload();
        throw new Error(
          `Employee ${employee.employeeCode} was created, but saving profile/documents failed: ${reason}. Open the employee to complete setup; it was not created again.`,
          { cause: caught },
        );
      }
    },
    [employeesHook, hydrationFor, reload, staff],
  );

  const updateStaff = useCallback(
    async (id: string, changes: Partial<StaffMember>): Promise<StaffMember> => {
      const current = staff.find(member => member.id === id);
      if (!current) throw new Error('Employee not found.');
      const hydration = hydrationFor(id);
      const merged: StaffMember = { ...current, ...changes };
      const runEmployeeUpdate = async (targetCurrent: StaffMember, targetHydration: ReturnType<typeof hydrationFor>) =>
        employeesHook.update(
          id,
          {
            ...toUpdateEmployeeRequest(
              { ...targetCurrent, ...changes },
              resolveReferenceIds({ ...targetCurrent, ...changes }, await withFreshLists(targetHydration), true),
              targetCurrent.rowVersion ?? 0,
            ),
            // Clear the role only when the person explicitly chose "Unassigned"
            clearDesignation: changes.role === '' || undefined, clearDepartment: changes.dept === '' || undefined,
          },
        );
      let employee: Awaited<ReturnType<typeof employeesHook.update>>;
      try {
        employee = await runEmployeeUpdate(current, hydration);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        if (!/row version mismatch|409|conflict/i.test(msg)) throw err;
        await reload();
        const freshCurrent = staff.find(member => member.id === id) ?? current;
        employee = await runEmployeeUpdate(freshCurrent, hydrationFor(id));
      }

      const [latestComp, latestPf, latestEsi] = await Promise.all([
        getCompensation(id).catch(() => undefined),
        getPfProfile(id).catch(() => undefined),
        getEsiProfile(id).catch(() => undefined),
      ]);

      const promises: Promise<unknown>[] = [];
      const compKeys: readonly (keyof StaffMember)[] = ['salaryType','baseSalary','payMode','divisor','otRate','allowance','bankName','accountHolder','accountNo','ifsc','bankBranch','upiApp','upiId','upiMobile','weekWorkingDaysDivisor','otMultiplier','pfPercent','esiPercent'];
      const compTouched = compKeys.some(key => merged[key] !== current[key]);
      if (compTouched) {
        const compVersion = latestComp?.version ?? current.compensationVersion ?? 0;
        promises.push(updateCompensation(id, toCompensationRequest(merged, compVersion)));
      }
      const pfKeys: readonly (keyof StaffMember)[] = ['pfApplicable','pfUan','pfMemberId'];
      const pfTouched = pfKeys.some(key => merged[key] !== current[key]);
      if (pfTouched) {
        const pfVersion = latestPf?.version ?? current.pfVersion ?? 0;
        promises.push(updatePfProfile(id, toPfProfileRequest(merged, pfVersion)));
      }
      const esiKeys: readonly (keyof StaffMember)[] = ['esiApplicable','esiNumber'];
      const esiTouched = esiKeys.some(key => merged[key] !== current[key]);
      if (esiTouched) {
        const esiVersion = latestEsi?.version ?? current.esiVersion ?? 0;
        promises.push(updateEsiProfile(id, toEsiProfileRequest(merged, esiVersion)));
      }
      if (changes.documents) {
        const previous = await listDocuments(id).catch(() => hydration.documents ?? []);
        const nextByType = new Map(changes.documents.filter(d => d.storedFileId).map(d => [d.type, d]));
        for (const document of previous) {
          if (!document.id) continue;
          const next = nextByType.get(document.documentType);
          if (!next) {
            promises.push(deleteDocument(id, document.id));
            continue;
          }
          if (next.storedFileId && next.storedFileId !== document.storedFileId) {
            promises.push(deleteDocument(id, document.id));
          }
        }
        for (const document of changes.documents) {
          if (!document.storedFileId) continue;
          const sameId = previous.find(
            doc => doc.id && ((document.id && doc.id === document.id) || doc.storedFileId === document.storedFileId),
          );
          if (sameId?.id) {
            const prevExpiry = sameId.expiryDate?.slice(0, 10) ?? '';
            const nextExpiry = document.expiry ? String(document.expiry).trim().slice(0, 10) : '';
            if (prevExpiry !== nextExpiry) {
              promises.push(updateDocument(id, sameId.id, {
                expiryDate: nextExpiry || null,
                clearExpiryDate: !nextExpiry,
                rowVersion: sameId.version,
              }));
            }
            continue;
          }
          const sameType = previous.find(doc => doc.id && doc.documentType === document.type);
          if (sameType?.id && sameType.storedFileId !== document.storedFileId) {
            promises.push(createDocument(id, toDocumentRequest(document)));
          } else if (!sameType) {
            promises.push(createDocument(id, toDocumentRequest(document)));
          }
        }
      }
      await Promise.all(promises);
      await reload();
      window.dispatchEvent(new Event('washdoor:staff-changed'));
      const refreshedDocs = changes.documents ? await listDocuments(id).catch(() => hydration.documents ?? []) : hydration.documents;
      return toStaffMember(employee, { ...hydration, compensation: latestComp ?? hydration.compensation, pf: latestPf ?? hydration.pf, esi: latestEsi ?? hydration.esi, documents: refreshedDocs });
    },
    [staff, hydrationFor, employeesHook, reload],
  );

  const removeStaff = useCallback(
    async (id: string): Promise<void> => {
      await employeesHook.remove(id);
      window.dispatchEvent(new Event('washdoor:staff-changed'));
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
