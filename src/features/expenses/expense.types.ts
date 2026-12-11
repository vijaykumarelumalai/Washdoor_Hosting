import type { ReactNode } from 'react';

export type ExpenseStatus = 'Draft' | 'Submitted' | 'Locked';
export type ExpenseScope = 'Business' | 'Store';
export type PaymentSource = 'Cash' | 'UPI' | 'Card' | 'NetBanking' | 'Wallet' | 'Bank Transfer' | 'Credit' | 'Other';

export interface ExpenseCategory {
  id: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseSubcategory {
  id: string;
  categoryId: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  employeeId?: string; // for Salary Advance employee linkage
}

export interface ExpenseAttachment {
  name: string;
  type: string;
  size: number;
  dataUrl: string; // local preview only; production should use secure storage URL
}

export interface ExpenseRecord {
  id: string;
  date: string;
  storeId: string;
  storeName: string;
  scope: ExpenseScope;
  categoryId: string;
  categoryName: string;
  subcategoryId: string;
  subcategoryName: string;
  comments: string;
  paidVia: PaymentSource;
  amount: number;
  attachment?: ExpenseAttachment;
  status: ExpenseStatus;
  locked: boolean;
  createdBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
  employeeId?: string; // salary advance link
}

export interface DailyClosing {
  id: string; // `${storeId}:${date}`
  storeId: string;
  storeName: string;
  date: string;
  locked: boolean;
  lockedBy?: string;
  lockedAt?: string;
  unlockedBy?: string;
  unlockedAt?: string;
  lockReason?: string;
  correctionReason?: string;
  audit: ClosingAudit[];
}

export interface ClosingAudit {
  id: string;
  at: string;
  actor: string;
  action: 'Locked' | 'Unlocked' | 'ExpenseAdded' | 'ExpenseUpdated' | 'ExpenseDeleted' | 'Correction';
  details: string;
  reason?: string;
}

export interface ExpenseDb {
  categories: ExpenseCategory[];
  subcategories: ExpenseSubcategory[];
  expenses: ExpenseRecord[];
  closings: DailyClosing[];
  logs: ExpenseActivity[];
}

export interface ExpenseActivity {
  id: string;
  at: string;
  actor: string;
  category: string;
  text: string;
  storeId?: string;
  date?: string;
}

export interface ExpenseViewProps {
  db: ExpenseDb;
  act: (text: string, fn: (d: ExpenseDb) => ExpenseDb, meta?: { category?: string; storeId?: string; date?: string }) => void;
  actor: ExpenseActor;
}

export interface ExpenseActor {
  name: string;
  isOwner: boolean;
  canCreate: boolean;
  canEditLocked: boolean;
  storeId: string; // '' means all/business owner context
  storeName: string;
  assignedStoreIds: string[]; // empty => all (owner)
}

export type ExpenseTab = 'dashboard' | 'register' | 'categories' | 'closing' | 'reports' | 'activity';

export interface TableColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
}
