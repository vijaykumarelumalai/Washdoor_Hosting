import { useAuth } from '@/features/authentication/context/AuthContext';

export const STAFF_PERMISSIONS = {
  EmployeesRead: 'Permissions.Employees.Read',
  EmployeesCreate: 'Permissions.Employees.Create',
  EmployeesUpdate: 'Permissions.Employees.Update',
  EmployeesDelete: 'Permissions.Employees.Delete',
  DepartmentsRead: 'Permissions.Departments.Read',
  DepartmentsCreate: 'Permissions.Departments.Create',
  DepartmentsUpdate: 'Permissions.Departments.Update',
  DepartmentsDelete: 'Permissions.Departments.Delete',
  StaffDesignationsRead: 'Permissions.StaffDesignations.Read',
  StaffDesignationsCreate: 'Permissions.StaffDesignations.Create',
  StaffDesignationsUpdate: 'Permissions.StaffDesignations.Update',
  StaffDesignationsDelete: 'Permissions.StaffDesignations.Delete',
  StatutoryRulesRead: 'Permissions.StatutoryRules.Read',
  StatutoryRulesCreate: 'Permissions.StatutoryRules.Create',
  StatutoryRulesApprove: 'Permissions.StatutoryRules.Approve',
} as const;

export type StaffPermission = (typeof STAFF_PERMISSIONS)[keyof typeof STAFF_PERMISSIONS];

function isAdmin(permissions: string[]): boolean {
  return permissions.some(p => p === 'Admin' || p === 'ROLE_ADMIN' || p === 'Permissions.All');
}

export function hasStaffPermission(permissions: string[], permission: StaffPermission): boolean {
  return isAdmin(permissions) || permissions.includes(permission);
}

export function useStaffPermissions(): {
  canReadEmployees: boolean;
  canCreateEmployees: boolean;
  canUpdateEmployees: boolean;
  canDeleteEmployees: boolean;
  canManageDepartments: boolean;
  canManageDesignations: boolean;
  canReadStatutoryRules: boolean;
  canCreateStatutoryRules: boolean;
  canApproveStatutoryRules: boolean;
} {
  const { user } = useAuth();
  const permissions = user?.permissions ?? [];
  return {
    canReadEmployees: hasStaffPermission(permissions, STAFF_PERMISSIONS.EmployeesRead),
    canCreateEmployees: hasStaffPermission(permissions, STAFF_PERMISSIONS.EmployeesCreate),
    canUpdateEmployees: hasStaffPermission(permissions, STAFF_PERMISSIONS.EmployeesUpdate),
    canDeleteEmployees: hasStaffPermission(permissions, STAFF_PERMISSIONS.EmployeesDelete),
    canManageDepartments: hasStaffPermission(permissions, STAFF_PERMISSIONS.DepartmentsUpdate),
    canManageDesignations: hasStaffPermission(permissions, STAFF_PERMISSIONS.StaffDesignationsUpdate),
    canReadStatutoryRules: hasStaffPermission(permissions, STAFF_PERMISSIONS.StatutoryRulesRead),
    canCreateStatutoryRules: hasStaffPermission(permissions, STAFF_PERMISSIONS.StatutoryRulesCreate),
    canApproveStatutoryRules: hasStaffPermission(permissions, STAFF_PERMISSIONS.StatutoryRulesApprove),
  };
}
