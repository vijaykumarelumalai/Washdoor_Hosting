import type {
  ActivityLog,
  BatchRecord,
  BranchInfo,
  ConsumptionRecord,
  InventoryCategory,
  InventoryItem,
  InventorySettings,
  InventoryUserProfile,
  PurchaseOrder,
  StockAudit,
  StockMovement,
  StockTransfer,
  Supplier,
} from '../types/inventory.types';

export const INVENTORY_USERS: InventoryUserProfile[] = [
  { id: 'USR-001', name: 'Admin', email: 'admin@washdoor.in', role: 'Admin' },
  { id: 'USR-002', name: 'Inventory Manager', email: 'manager@washdoor.in', role: 'InventoryManager' },
  { id: 'USR-003', name: 'Branch Staff', email: 'staff@washdoor.in', role: 'BranchStaff', assignedBranch: 'Ranipet' },
  { id: 'USR-004', name: 'Auditor', email: 'auditor@washdoor.in', role: 'Auditor' },
];

export const INITIAL_BRANCHES: BranchInfo[] = [
  { id: 'BR-001', name: 'Ranipet', code: 'RNP-01', city: 'Ranipet', status: 'Active' },
  { id: 'BR-002', name: 'Main Branch', code: 'CHN-01', city: 'Chennai', status: 'Active' },
  { id: 'BR-003', name: 'Velachery', code: 'VLC-02', city: 'Chennai', status: 'Active' },
];

export const INITIAL_CATEGORIES: InventoryCategory[] = [];
export const INITIAL_ITEMS: InventoryItem[] = [];
export const INITIAL_SUPPLIERS: Supplier[] = [];
export const INITIAL_MOVEMENTS: StockMovement[] = [];
export const INITIAL_PURCHASES: PurchaseOrder[] = [];
export const INITIAL_TRANSFERS: StockTransfer[] = [];
export const INITIAL_CONSUMPTION: ConsumptionRecord[] = [];
export const INITIAL_AUDITS: StockAudit[] = [];
export const INITIAL_BATCHES: BatchRecord[] = [];
export const INITIAL_ACTIVITY: ActivityLog[] = [];

export const INITIAL_SETTINGS: InventorySettings = {
  itemCodePrefix: 'INV',
  defaultUnits: ['L', 'kg', 'pcs', 'ml', 'g', 'box', 'pack'],
  valuationMethod: 'Weighted Average',
  requireApprovals: true,
  reorderAlertsEnabled: true,
  nearExpiryDays: 30,
  storageMode: 'Live Session / API-Ready',
};
