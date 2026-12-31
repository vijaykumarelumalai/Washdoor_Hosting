import type { UserRole } from '../types/inventory.types';

export const INVENTORY_API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'https://localhost:7001/api/v1',
  useMockData: import.meta.env.VITE_USE_MOCK !== 'false',
  endpoints: {
    items: '/inventory/items',
    categories: '/inventory/categories',
    movements: '/inventory/movements',
    purchases: '/inventory/purchases',
    suppliers: '/inventory/suppliers',
    transfers: '/inventory/transfers',
    consumption: '/inventory/consumption',
    audits: '/inventory/audits',
    batches: '/inventory/batches',
    reports: '/inventory/reports',
    settings: '/inventory/settings',
    activity: '/inventory/activity-logs',
  },
};

export interface InventoryPermissions {
  canCreateItem: boolean;
  canEditItem: boolean;
  canDeleteItem: boolean;
  canApprovePurchase: boolean;
  canApproveTransfer: boolean;
  canApproveAudit: boolean;
  canManageSettings: boolean;
  canRecordStock: boolean;
  canRecordAudit: boolean;
}

const ROLE_PERMISSIONS: Record<UserRole, InventoryPermissions> = {
  Admin: { canCreateItem: true, canEditItem: true, canDeleteItem: true, canApprovePurchase: true, canApproveTransfer: true, canApproveAudit: true, canManageSettings: true, canRecordStock: true, canRecordAudit: true },
  InventoryManager: { canCreateItem: true, canEditItem: true, canDeleteItem: false, canApprovePurchase: true, canApproveTransfer: true, canApproveAudit: true, canManageSettings: true, canRecordStock: true, canRecordAudit: true },
  BranchStaff: { canCreateItem: false, canEditItem: false, canDeleteItem: false, canApprovePurchase: false, canApproveTransfer: false, canApproveAudit: false, canManageSettings: false, canRecordStock: true, canRecordAudit: false },
  Auditor: { canCreateItem: false, canEditItem: false, canDeleteItem: false, canApprovePurchase: false, canApproveTransfer: false, canApproveAudit: false, canManageSettings: false, canRecordStock: false, canRecordAudit: true },
};

export function getInventoryPermissions(role: UserRole): InventoryPermissions {
  return ROLE_PERMISSIONS[role];
}
