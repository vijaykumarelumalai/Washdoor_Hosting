export type InventoryTab =
  | 'dashboard'
  | 'items'
  | 'categories'
  | 'stock'
  | 'purchases'
  | 'suppliers'
  | 'branches'
  | 'consumption'
  | 'reordering'
  | 'audits'
  | 'batches'
  | 'reports'
  | 'search'
  | 'alerts'
  | 'activity'
  | 'settings';

export type UserRole = 'Admin' | 'InventoryManager' | 'BranchStaff' | 'Auditor';

export interface InventoryUserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  assignedBranch?: string;
}

export interface BranchInfo {
  id: string;
  name: string;
  code: string;
  city: string;
  status: 'Active' | 'Inactive';
}

export type ItemStatus = 'Active' | 'Inactive';
export type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  description?: string;
  unit: string;
  purchasePrice: number;
  sellingPrice?: number;
  stock: number;
  minLevel: number;
  maxLevel: number;
  reorderLevel: number;
  branch: string;
  supplier: string;
  status: ItemStatus;
  updatedAt: string;
}

export interface InventoryCategory {
  id: string;
  name: string;
  description: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export type MovementType =
  | 'Opening Stock'
  | 'Stock Inward'
  | 'Stock Outward'
  | 'Stock Adjustment'
  | 'Damaged Stock'
  | 'Expired Stock'
  | 'Stock Return'
  | 'Purchase'
  | 'Transfer'
  | 'Consumption';

export interface StockMovement {
  id: string;
  date: string;
  isoDate: string;
  itemId: string;
  itemName: string;
  sku: string;
  type: MovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  branch: string;
  recordedBy: string;
  referenceId?: string;
  remarks?: string;
  status: 'Completed' | 'Reversed';
}

export type PurchaseStatus =
  | 'Purchase Request'
  | 'Pending Approval'
  | 'Approved'
  | 'Partially Received'
  | 'Received'
  | 'Returned'
  | 'Rejected';

export interface PurchaseOrder {
  id: string;
  supplier: string;
  itemId: string;
  itemName: string;
  quantity: number;
  receivedQuantity: number;
  unitPrice: number;
  totalAmount: number;
  date: string;
  isoDate: string;
  branch: string;
  invoiceNumber?: string;
  status: PurchaseStatus;
  notes?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  email: string;
  address: string;
  gstin: string;
  paymentTerms: string;
  outstandingBalance: number;
  status: 'Active' | 'Inactive';
}

export type TransferStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Dispatched'
  | 'Received'
  | 'Rejected';

export interface StockTransfer {
  id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  fromBranch: string;
  toBranch: string;
  date: string;
  isoDate: string;
  requestedBy: string;
  status: TransferStatus;
  notes?: string;
}

export type ConsumptionDepartment =
  | 'Washing'
  | 'Dry Cleaning'
  | 'Ironing'
  | 'Packaging'
  | 'Maintenance';

export interface ConsumptionRecord {
  id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  department: ConsumptionDepartment;
  employee: string;
  orderReference?: string;
  branch: string;
  date: string;
  isoDate: string;
  unitCost: number;
  totalCost: number;
  status: 'Completed';
  notes?: string;
}

export type AuditStatus = 'Verified' | 'Pending Approval' | 'Approved' | 'Rejected';

export interface StockAudit {
  id: string;
  itemId: string;
  itemName: string;
  systemQty: number;
  physicalQty: number;
  discrepancy: number;
  branch: string;
  date: string;
  isoDate: string;
  auditor: string;
  status: AuditStatus;
  notes?: string;
}

export type BatchStatus = 'Active' | 'Near Expiry' | 'Expired' | 'Written Off';

export interface BatchRecord {
  id: string;
  batchNumber: string;
  itemId: string;
  itemName: string;
  quantity: number;
  mfgDate: string;
  expiryDate: string;
  branch: string;
  status: BatchStatus;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  isoDate: string;
  user: string;
  role: UserRole;
  module: string;
  action: string;
  details: string;
  branch: string;
}

export type ValuationMethod = 'Weighted Average' | 'FIFO' | 'Standard Cost';

export interface InventorySettings {
  itemCodePrefix: string;
  defaultUnits: string[];
  valuationMethod: ValuationMethod;
  requireApprovals: boolean;
  reorderAlertsEnabled: boolean;
  nearExpiryDays: number;
  storageMode: string;
}

export interface AlertItem {
  id: string;
  type:
    | 'Low Stock'
    | 'Out of Stock'
    | 'Reorder Reminder'
    | 'Purchase Order'
    | 'Stock Transfer'
    | 'Expiry Alert'
    | 'Stock Discrepancy';
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  branch: string;
  targetTab: InventoryTab;
  statusLabel: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  errors?: string[];
  timestamp: string;
}
