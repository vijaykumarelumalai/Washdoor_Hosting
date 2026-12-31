import React, { createContext, useContext, useMemo, useState } from 'react';
import {
  INITIAL_ACTIVITY, INITIAL_AUDITS, INITIAL_BATCHES, INITIAL_BRANCHES, INITIAL_CATEGORIES,
  INITIAL_CONSUMPTION, INITIAL_ITEMS, INITIAL_MOVEMENTS, INITIAL_PURCHASES, INITIAL_SETTINGS,
  INITIAL_SUPPLIERS, INITIAL_TRANSFERS, INVENTORY_USERS,
} from '../data/inventoryMockData';
import type {
  ActivityLog, AlertItem, BatchRecord, BranchInfo, ConsumptionRecord, InventoryCategory,
  InventoryItem, InventorySettings, InventoryUserProfile, MovementType, PurchaseOrder,
  StockAudit, StockMovement, StockTransfer, Supplier,
} from '../types/inventory.types';
import { computeBatchStatus, formatDisplayDate, getStockStatus, getTodayIso } from '../utils/inventoryExport';
import { getInventoryPermissions, type InventoryPermissions } from './inventoryApiConfig';

const genId = (prefix: string, count: number) => `${prefix}-${String(count + 1).padStart(3, '0')}`;

interface InventoryContextValue {
  currencySymbol: string;
  currentUser: InventoryUserProfile;
  allUsers: InventoryUserProfile[];
  switchUserRole: (userId: string) => void;
  permissions: InventoryPermissions;
  selectedBranch: string;
  setSelectedBranch: (branch: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  globalCategory: string;
  setGlobalCategory: (cat: string) => void;
  resetGlobalFilters: () => void;
  notify: (msg: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
  branches: BranchInfo[];
  items: InventoryItem[];
  categories: InventoryCategory[];
  movements: StockMovement[];
  purchases: PurchaseOrder[];
  suppliers: Supplier[];
  transfers: StockTransfer[];
  consumption: ConsumptionRecord[];
  audits: StockAudit[];
  batches: BatchRecord[];
  activityLogs: ActivityLog[];
  settings: InventorySettings;
  alerts: AlertItem[];
  saveItem: (payload: Omit<InventoryItem, 'id' | 'updatedAt'>, id?: string) => void;
  toggleItemStatus: (id: string) => void;
  deleteItem: (id: string) => void;
  saveCategory: (payload: Omit<InventoryCategory, 'id' | 'createdAt'>, id?: string) => void;
  deleteCategory: (id: string) => void;
  recordStockMovement: (payload: { type: MovementType; itemId: string; quantity: number; branch: string; remarks?: string }) => void;
  createPurchaseOrder: (payload: { supplier: string; itemId: string; quantity: number; unitPrice: number; branch: string; status: 'Purchase Request' | 'Pending Approval' | 'Approved'; invoiceNumber?: string; notes?: string }) => void;
  submitPurchaseRequest: (id: string) => void;
  approvePurchaseOrder: (id: string) => void;
  rejectPurchaseOrder: (id: string) => void;
  receivePurchaseGoods: (id: string, receivedQty: number, invoiceNumber?: string) => void;
  returnPurchaseGoods: (id: string, returnQty: number, reason?: string) => void;
  saveSupplier: (payload: Omit<Supplier, 'id'>, id?: string) => void;
  toggleSupplierStatus: (id: string) => void;
  createTransfer: (payload: { itemId: string; quantity: number; fromBranch: string; toBranch: string; notes?: string }) => void;
  approveTransfer: (id: string) => void;
  dispatchTransfer: (id: string) => void;
  confirmTransferReceipt: (id: string) => void;
  rejectTransfer: (id: string) => void;
  recordConsumption: (payload: { itemId: string; quantity: number; department: ConsumptionRecord['department']; employee: string; orderReference?: string; branch: string; notes?: string }) => void;
  createAudit: (payload: { itemId: string; physicalQty: number; branch: string; notes?: string }) => void;
  approveAuditAdjustment: (id: string) => void;
  rejectAuditAdjustment: (id: string) => void;
  saveBatch: (payload: { batchNumber: string; itemId: string; quantity: number; mfgDate: string; expiryDate: string; branch: string }) => void;
  writeOffExpiredBatch: (id: string) => void;
  updateSettings: (next: InventorySettings) => void;
  resetDemoData: () => void;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

export const InventoryProvider: React.FC<{
  children: React.ReactNode;
  currencySymbol?: string;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
}> = ({ children, currencySymbol = '₹', onNotify }) => {
  const [currentUser, setCurrentUser] = useState<InventoryUserProfile>(INVENTORY_USERS[0]);
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [globalCategory, setGlobalCategory] = useState<string>('');
  const resetGlobalFilters = () => {
    if (!currentUser.assignedBranch) setSelectedBranch('');
    setGlobalSearch('');
    setGlobalCategory('');
  };
  const [branches] = useState<BranchInfo[]>(INITIAL_BRANCHES);
  const [items, setItems] = useState<InventoryItem[]>(INITIAL_ITEMS);
  const [categories, setCategories] = useState<InventoryCategory[]>(INITIAL_CATEGORIES);
  const [movements, setMovements] = useState<StockMovement[]>(INITIAL_MOVEMENTS);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>(INITIAL_PURCHASES);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [transfers, setTransfers] = useState<StockTransfer[]>(INITIAL_TRANSFERS);
  const [consumption, setConsumption] = useState<ConsumptionRecord[]>(INITIAL_CONSUMPTION);
  const [audits, setAudits] = useState<StockAudit[]>(INITIAL_AUDITS);
  const [batches, setBatches] = useState<BatchRecord[]>(INITIAL_BATCHES);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(INITIAL_ACTIVITY);
  const [settings, setSettings] = useState<InventorySettings>(INITIAL_SETTINGS);

  const permissions = useMemo(() => getInventoryPermissions(currentUser.role), [currentUser.role]);
  const notify = (msg: string, tone: 'success' | 'error' | 'info' | 'warning' = 'success') => onNotify?.(msg, tone);

  const switchUserRole = (userId: string) => {
    const found = INVENTORY_USERS.find((u) => u.id === userId);
    if (found) {
      setCurrentUser(found);
      setSelectedBranch(found.assignedBranch || '');
      notify(`Switched profile to ${found.name} (${found.role})`, 'info');
    }
  };

  const appendActivity = (module: string, action: string, details: string, branch: string) => {
    const now = new Date();
    setActivityLogs((prev) => [{
      id: genId('ACT', prev.length),
      timestamp: `${formatDisplayDate(now)}, ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`,
      isoDate: getTodayIso(), user: currentUser.name, role: currentUser.role, module, action, details, branch: branch || 'All Branches',
    }, ...prev]);
  };

  const applyStockDelta = (itemId: string, branch: string, delta: number, movementType: MovementType, referenceId?: string, remarks?: string, isAbsolute = false): InventoryItem => {
    const target = items.find((i) => i.id === itemId && i.branch === branch);
    if (!target) throw new Error(`Item is not allocated to branch "${branch}".`);
    const newStock = isAbsolute ? delta : target.stock + delta;
    if (newStock < 0) throw new Error(`Insufficient stock for ${target.name} at ${branch}. Available: ${target.stock} ${target.unit}.`);
    const updatedItem: InventoryItem = { ...target, stock: newStock, updatedAt: getTodayIso() };
    setItems((prev) => prev.map((i) => (i.id === target.id ? updatedItem : i)));
    setMovements((prev) => [{
      id: `MOV-${1006 + prev.length}`, date: formatDisplayDate(), isoDate: getTodayIso(),
      itemId: target.id, itemName: target.name, sku: target.sku, type: movementType,
      quantity: Math.abs(isAbsolute ? newStock - target.stock : delta), previousStock: target.stock,
      newStock, branch, recordedBy: currentUser.name, referenceId, remarks, status: 'Completed',
    }, ...prev]);
    return updatedItem;
  };

  const saveItem = (payload: Omit<InventoryItem, 'id' | 'updatedAt'>, id?: string) => {
    if (id && !permissions.canEditItem) throw new Error('Permission denied: cannot edit items.');
    if (!id && !permissions.canCreateItem) throw new Error('Permission denied: cannot create items.');
    if (!payload.name.trim() || !payload.sku.trim()) throw new Error('Item name and SKU are required.');
    if (items.some((i) => i.id !== id && i.sku.trim().toLowerCase() === payload.sku.trim().toLowerCase() && i.branch === payload.branch)) {
      throw new Error(`Item code "${payload.sku}" already exists at ${payload.branch}.`);
    }
    if (payload.minLevel > payload.reorderLevel || payload.reorderLevel > payload.maxLevel) throw new Error('Stock thresholds must satisfy: Minimum <= Reorder <= Maximum.');
    if (payload.stock < 0) throw new Error('Stock quantity cannot be negative.');
    if (id) {
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...payload, updatedAt: getTodayIso() } : i)));
      appendActivity('Items', 'Updated Item', `Updated ${payload.name} (${payload.sku})`, payload.branch);
      notify('Inventory item updated');
    } else {
      setItems((prev) => [{ ...payload, id: genId('ITM', prev.length), updatedAt: getTodayIso() }, ...prev]);
      appendActivity('Items', 'Created Item', `Added ${payload.name} (${payload.sku})`, payload.branch);
      notify('Inventory item created');
    }
  };

  const toggleItemStatus = (id: string) => {
    if (!permissions.canEditItem) { notify('Permission denied', 'error'); return; }
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, status: nextStatus } : i)));
    appendActivity('Items', 'Status Changed', `${target.name} marked ${nextStatus}`, target.branch);
    notify(`${target.name} marked ${nextStatus}`);
  };

  const deleteItem = (id: string) => {
    if (!permissions.canDeleteItem) { notify('Only Admins can delete inventory items', 'error'); return; }
    const target = items.find((i) => i.id === id);
    if (!target) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
    appendActivity('Items', 'Deleted Item', `Deleted ${target.name} (${target.sku})`, target.branch);
    notify('Item deleted');
  };

  const saveCategory = (payload: Omit<InventoryCategory, 'id' | 'createdAt'>, id?: string) => {
    if (!payload.name.trim()) throw new Error('Category name is required.');
    if (categories.some((c) => c.id !== id && c.name.trim().toLowerCase() === payload.name.trim().toLowerCase())) throw new Error('Category name already exists.');
    if (id) {
      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...payload } : c)));
      appendActivity('Categories', 'Updated Category', `Updated category ${payload.name}`, 'All Branches');
      notify('Category updated');
    } else {
      setCategories((prev) => [...prev, { ...payload, id: genId('CAT', prev.length), createdAt: getTodayIso() }]);
      appendActivity('Categories', 'Created Category', `Created category ${payload.name}`, 'All Branches');
      notify('Category added');
    }
  };

  const deleteCategory = (id: string) => {
    const cat = categories.find((c) => c.id === id);
    if (!cat) return;
    if (items.some((i) => i.category === cat.name)) { notify('Cannot delete a category that has assigned items', 'error'); return; }
    setCategories((prev) => prev.filter((c) => c.id !== id));
    appendActivity('Categories', 'Deleted Category', `Deleted category ${cat.name}`, 'All Branches');
    notify('Category deleted');
  };

  const recordStockMovement: InventoryContextValue['recordStockMovement'] = ({ type, itemId, quantity, branch, remarks }) => {
    if (!permissions.canRecordStock) throw new Error('Your role cannot record stock movements.');
    if (quantity <= 0) throw new Error('Quantity must be greater than 0.');
    const isOut = ['Stock Outward', 'Damaged Stock', 'Expired Stock'].includes(type);
    const isAbs = ['Opening Stock', 'Stock Adjustment'].includes(type);
    const updated = applyStockDelta(itemId, branch, isOut ? -quantity : quantity, type, undefined, remarks, isAbs);
    appendActivity('Stock Management', type, `${type}: ${quantity} ${updated.unit} of ${updated.name}`, branch);
    notify(`${type} recorded successfully`);
  };

  const createPurchaseOrder: InventoryContextValue['createPurchaseOrder'] = (payload) => {
    const item = items.find((i) => i.id === payload.itemId);
    if (!item) throw new Error('Selected item not found.');
    if (payload.quantity <= 0) throw new Error('Order quantity must be greater than 0.');
    const po: PurchaseOrder = {
      id: `PO-2026-${String(purchases.length + 19).padStart(3, '0')}`, supplier: payload.supplier, itemId: item.id, itemName: item.name,
      quantity: payload.quantity, receivedQuantity: 0, unitPrice: payload.unitPrice, totalAmount: payload.quantity * payload.unitPrice,
      date: formatDisplayDate(), isoDate: getTodayIso(), branch: payload.branch, invoiceNumber: payload.invoiceNumber, status: payload.status, notes: payload.notes,
    };
    setPurchases((prev) => [po, ...prev]);
    appendActivity('Purchase Management', 'Created PO', `Created ${po.id} for ${po.quantity} ${item.unit} of ${po.itemName}`, po.branch);
    notify(`${po.id} created`);
  };

  const submitPurchaseRequest = (id: string) => {
    const po = purchases.find((p) => p.id === id);
    if (!po || po.status !== 'Purchase Request') { notify('Invalid workflow transition', 'error'); return; }
    const nextStatus = settings.requireApprovals ? 'Pending Approval' : 'Approved';
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, status: nextStatus } : p)));
    appendActivity('Purchase Management', 'Submitted PR', `${id} moved to ${nextStatus}`, po.branch);
    notify(`${id} submitted`);
  };

  const approvePurchaseOrder = (id: string) => {
    if (!permissions.canApprovePurchase) { notify('Your role is not authorized to approve purchase orders', 'error'); return; }
    const po = purchases.find((p) => p.id === id);
    if (!po || po.status !== 'Pending Approval') { notify('Only Pending Approval orders can be approved', 'error'); return; }
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'Approved' } : p)));
    appendActivity('Purchase Management', 'Approved PO', `Approved ${id}`, po.branch);
    notify(`${id} approved`);
  };

  const rejectPurchaseOrder = (id: string) => {
    if (!permissions.canApprovePurchase) { notify('Permission denied', 'error'); return; }
    const po = purchases.find((p) => p.id === id);
    if (!po || !['Purchase Request', 'Pending Approval'].includes(po.status)) return;
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'Rejected' } : p)));
    appendActivity('Purchase Management', 'Rejected PO', `Rejected ${id}`, po.branch);
    notify(`${id} rejected`, 'warning');
  };

  const receivePurchaseGoods = (id: string, receivedQty: number, invoiceNumber?: string) => {
    const po = purchases.find((p) => p.id === id);
    if (!po || !['Approved', 'Partially Received'].includes(po.status)) throw new Error('Order must be Approved before receiving goods.');
    const remaining = po.quantity - po.receivedQuantity;
    if (receivedQty <= 0 || receivedQty > remaining) throw new Error(`Received quantity must be between 1 and ${remaining}.`);
    applyStockDelta(po.itemId, po.branch, receivedQty, 'Purchase', po.id, invoiceNumber);
    const totalRec = po.receivedQuantity + receivedQty;
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, receivedQuantity: totalRec, invoiceNumber: invoiceNumber || p.invoiceNumber, status: totalRec === po.quantity ? 'Received' : 'Partially Received' } : p)));
    setSuppliers((prev) => prev.map((s) => (s.name === po.supplier ? { ...s, outstandingBalance: s.outstandingBalance + receivedQty * po.unitPrice } : s)));
    appendActivity('Purchase Management', 'Goods Received', `Received ${receivedQty} of ${po.itemName} for ${po.id}`, po.branch);
    notify(`Received ${receivedQty} units for ${po.id}`);
  };

  const returnPurchaseGoods = (id: string, returnQty: number, reason?: string) => {
    const po = purchases.find((p) => p.id === id);
    if (!po || po.receivedQuantity <= 0) throw new Error('No received goods available to return.');
    if (returnQty <= 0 || returnQty > po.receivedQuantity) throw new Error(`Return quantity must be between 1 and ${po.receivedQuantity}.`);
    applyStockDelta(po.itemId, po.branch, -returnQty, 'Stock Return', po.id, reason);
    const remainingRec = po.receivedQuantity - returnQty;
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, receivedQuantity: remainingRec, status: remainingRec === 0 ? 'Returned' : 'Partially Received' } : p)));
    appendActivity('Purchase Management', 'Purchase Return', `Returned ${returnQty} of ${po.itemName} on ${po.id}`, po.branch);
    notify(`Returned ${returnQty} units on ${po.id}`);
  };

  const saveSupplier = (payload: Omit<Supplier, 'id'>, id?: string) => {
    if (!payload.name.trim()) throw new Error('Supplier name is required.');
    if (suppliers.some((s) => s.id !== id && s.name.trim().toLowerCase() === payload.name.trim().toLowerCase())) throw new Error('Supplier with this name already exists.');
    if (id) {
      setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, ...payload } : s)));
      appendActivity('Suppliers', 'Updated Supplier', `Updated ${payload.name}`, 'All Branches');
      notify('Supplier updated');
    } else {
      setSuppliers((prev) => [{ ...payload, id: genId('SUP', prev.length) }, ...prev]);
      appendActivity('Suppliers', 'Registered Supplier', `Added ${payload.name}`, 'All Branches');
      notify('Supplier registered');
    }
  };

  const toggleSupplierStatus = (id: string) => {
    const sup = suppliers.find((s) => s.id === id);
    if (!sup) return;
    const next = sup.status === 'Active' ? 'Inactive' : 'Active';
    setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, status: next } : s)));
    appendActivity('Suppliers', 'Status Changed', `${sup.name} marked ${next}`, 'All Branches');
    notify(`${sup.name} marked ${next}`);
  };

  const createTransfer: InventoryContextValue['createTransfer'] = (payload) => {
    if (payload.fromBranch === payload.toBranch) throw new Error('Source and destination branches must be different.');
    const sourceItem = items.find((i) => i.id === payload.itemId && i.branch === payload.fromBranch);
    if (!sourceItem) throw new Error(`Item is not allocated at source branch ${payload.fromBranch}.`);
    if (payload.quantity <= 0) throw new Error('Quantity must be greater than 0.');
    if (sourceItem.stock < payload.quantity) throw new Error(`Insufficient stock at ${payload.fromBranch}. Available: ${sourceItem.stock} ${sourceItem.unit}.`);
    const tr: StockTransfer = {
      id: genId('TR', transfers.length), itemId: sourceItem.id, itemName: sourceItem.name, quantity: payload.quantity,
      fromBranch: payload.fromBranch, toBranch: payload.toBranch, date: formatDisplayDate(), isoDate: getTodayIso(),
      requestedBy: currentUser.name, status: settings.requireApprovals ? 'Pending Approval' : 'Approved', notes: payload.notes,
    };
    setTransfers((prev) => [tr, ...prev]);
    appendActivity('Branch Inventory', 'Transfer Requested', `${tr.id}: ${tr.quantity} ${sourceItem.unit} ${tr.itemName} (${tr.fromBranch} -> ${tr.toBranch})`, tr.fromBranch);
    notify(`Transfer ${tr.id} created`);
  };

  const approveTransfer = (id: string) => {
    if (!permissions.canApproveTransfer) { notify('Your role is not authorized to approve transfers', 'error'); return; }
    const tr = transfers.find((t) => t.id === id);
    if (!tr || tr.status !== 'Pending Approval') return;
    setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Approved' } : t)));
    appendActivity('Branch Inventory', 'Transfer Approved', `Approved ${id}`, tr.fromBranch);
    notify(`${id} approved`);
  };

  const dispatchTransfer = (id: string) => {
    const tr = transfers.find((t) => t.id === id);
    if (!tr || tr.status !== 'Approved') { notify('Transfer must be Approved before dispatch', 'error'); return; }
    try {
      applyStockDelta(tr.itemId, tr.fromBranch, -tr.quantity, 'Transfer', tr.id, `To ${tr.toBranch}`);
      setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Dispatched' } : t)));
      appendActivity('Branch Inventory', 'Transfer Dispatched', `Dispatched ${id} from ${tr.fromBranch}`, tr.fromBranch);
      notify(`${id} dispatched`);
    } catch (err) { notify((err as Error).message, 'error'); }
  };

  const confirmTransferReceipt = (id: string) => {
    const tr = transfers.find((t) => t.id === id);
    if (!tr || tr.status !== 'Dispatched') { notify('Transfer must be Dispatched before receipt confirmation', 'error'); return; }
    const destItem = items.find((i) => i.name === tr.itemName && i.branch === tr.toBranch);
    if (!destItem) {
      const sourceTemplate = items.find((i) => i.id === tr.itemId);
      if (!sourceTemplate) return;
      const newBranchItem: InventoryItem = { ...sourceTemplate, id: genId('ITM', items.length), stock: tr.quantity, branch: tr.toBranch, updatedAt: getTodayIso() };
      setItems((prev) => [...prev, newBranchItem]);
      setMovements((prev) => [{
        id: `MOV-${1006 + prev.length}`, date: formatDisplayDate(), isoDate: getTodayIso(),
        itemId: newBranchItem.id, itemName: newBranchItem.name, sku: newBranchItem.sku, type: 'Transfer',
        quantity: tr.quantity, previousStock: 0, newStock: tr.quantity, branch: tr.toBranch,
        recordedBy: currentUser.name, referenceId: tr.id, remarks: `From ${tr.fromBranch}`, status: 'Completed',
      }, ...prev]);
    } else {
      applyStockDelta(destItem.id, tr.toBranch, tr.quantity, 'Transfer', tr.id, `From ${tr.fromBranch}`);
    }
    setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Received' } : t)));
    appendActivity('Branch Inventory', 'Transfer Received', `Confirmed receipt of ${id} at ${tr.toBranch}`, tr.toBranch);
    notify(`${id} received at ${tr.toBranch}`);
  };

  const rejectTransfer = (id: string) => {
    if (!permissions.canApproveTransfer) { notify('Permission denied', 'error'); return; }
    const tr = transfers.find((t) => t.id === id);
    if (!tr || tr.status !== 'Pending Approval') return;
    setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Rejected' } : t)));
    appendActivity('Branch Inventory', 'Transfer Rejected', `Rejected ${id}`, tr.fromBranch);
    notify(`${id} rejected`, 'warning');
  };

  const recordConsumption: InventoryContextValue['recordConsumption'] = (payload) => {
    const item = items.find((i) => i.id === payload.itemId && i.branch === payload.branch);
    if (!item) throw new Error(`Item is not allocated at ${payload.branch}.`);
    if (payload.quantity <= 0) throw new Error('Quantity must be greater than 0.');
    applyStockDelta(item.id, payload.branch, -payload.quantity, 'Consumption', payload.orderReference, `${payload.department} · ${payload.employee}`);
    const rec: ConsumptionRecord = {
      id: genId('CON', consumption.length), itemId: item.id, itemName: item.name, quantity: payload.quantity,
      department: payload.department, employee: payload.employee, orderReference: payload.orderReference,
      branch: payload.branch, date: formatDisplayDate(), isoDate: getTodayIso(), unitCost: item.purchasePrice,
      totalCost: Number((item.purchasePrice * payload.quantity).toFixed(2)), status: 'Completed', notes: payload.notes,
    };
    setConsumption((prev) => [rec, ...prev]);
    appendActivity('Consumption', 'Material Issued', `${rec.quantity} ${item.unit} ${item.name} issued to ${rec.department} (${rec.employee})`, rec.branch);
    notify('Material consumption recorded');
  };

  const createAudit: InventoryContextValue['createAudit'] = (payload) => {
    if (!permissions.canRecordAudit) throw new Error('Your role is not authorized to record stock audits.');
    const item = items.find((i) => i.id === payload.itemId && i.branch === payload.branch);
    if (!item) throw new Error(`Item not found at ${payload.branch}.`);
    if (payload.physicalQty < 0) throw new Error('Physical quantity cannot be negative.');
    const discrepancy = payload.physicalQty - item.stock;
    const audit: StockAudit = {
      id: genId('AUD', audits.length), itemId: item.id, itemName: item.name, systemQty: item.stock,
      physicalQty: payload.physicalQty, discrepancy, branch: payload.branch, date: formatDisplayDate(),
      isoDate: getTodayIso(), auditor: currentUser.name, status: discrepancy === 0 ? 'Verified' : 'Pending Approval', notes: payload.notes,
    };
    setAudits((prev) => [audit, ...prev]);
    appendActivity('Stock Audit', 'Physical Count', `${audit.id}: ${item.name} (Sys: ${audit.systemQty}, Phy: ${audit.physicalQty})`, audit.branch);
    notify(discrepancy === 0 ? 'Audit verified with zero discrepancy' : 'Discrepancy logged — pending adjustment approval', discrepancy === 0 ? 'success' : 'warning');
  };

  const approveAuditAdjustment = (id: string) => {
    if (!permissions.canApproveAudit) { notify('Your role is not authorized to approve audit adjustments', 'error'); return; }
    const audit = audits.find((a) => a.id === id);
    if (!audit || audit.status !== 'Pending Approval') return;
    applyStockDelta(audit.itemId, audit.branch, audit.physicalQty, 'Stock Adjustment', audit.id, 'Approved audit discrepancy adjustment', true);
    setAudits((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'Approved' } : a)));
    appendActivity('Stock Audit', 'Adjustment Approved', `Adjusted ${audit.itemName} stock to ${audit.physicalQty} per ${audit.id}`, audit.branch);
    notify(`${audit.id} approved and stock adjusted`);
  };

  const rejectAuditAdjustment = (id: string) => {
    if (!permissions.canApproveAudit) { notify('Permission denied', 'error'); return; }
    const audit = audits.find((a) => a.id === id);
    if (!audit || audit.status !== 'Pending Approval') return;
    setAudits((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'Rejected' } : a)));
    appendActivity('Stock Audit', 'Adjustment Rejected', `Rejected ${audit.id}`, audit.branch);
    notify(`${audit.id} rejected`, 'warning');
  };

  const saveBatch: InventoryContextValue['saveBatch'] = (payload) => {
    const item = items.find((i) => i.id === payload.itemId);
    if (!item) throw new Error('Item not found.');
    if (!payload.batchNumber.trim()) throw new Error('Batch number is required.');
    if (payload.quantity <= 0) throw new Error('Quantity must be greater than 0.');
    if (batches.some((b) => b.batchNumber.toLowerCase() === payload.batchNumber.trim().toLowerCase())) throw new Error('Batch number already exists.');
    const batch: BatchRecord = {
      id: genId('BAT', batches.length), batchNumber: payload.batchNumber.trim(), itemId: item.id, itemName: item.name,
      quantity: payload.quantity, mfgDate: payload.mfgDate, expiryDate: payload.expiryDate, branch: payload.branch,
      status: computeBatchStatus(payload.expiryDate, settings.nearExpiryDays),
    };
    setBatches((prev) => [batch, ...prev]);
    appendActivity('Batch & Expiry', 'Added Batch', `Registered batch ${batch.batchNumber} for ${item.name}`, batch.branch);
    notify(`Batch ${batch.batchNumber} added`);
  };

  const writeOffExpiredBatch = (id: string) => {
    const batch = batches.find((b) => b.id === id);
    if (!batch || batch.status === 'Written Off') return;
    const item = items.find((i) => i.id === batch.itemId && i.branch === batch.branch);
    if (item && item.stock >= batch.quantity) {
      applyStockDelta(item.id, batch.branch, -batch.quantity, 'Expired Stock', batch.batchNumber, `Expired batch write-off (${batch.expiryDate})`);
    }
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, status: 'Written Off', quantity: 0 } : b)));
    appendActivity('Batch & Expiry', 'Batch Written Off', `Written off expired batch ${batch.batchNumber} (${batch.itemName})`, batch.branch);
    notify(`Batch ${batch.batchNumber} written off`, 'warning');
  };

  const updateSettings = (next: InventorySettings) => {
    if (!permissions.canManageSettings) { notify('Permission denied', 'error'); return; }
    setSettings(next);
    appendActivity('Settings', 'Updated Configuration', `Valuation: ${next.valuationMethod}`, 'All Branches');
    notify('System settings saved');
  };

  const resetDemoData = () => {
    setItems(INITIAL_ITEMS); setCategories(INITIAL_CATEGORIES); setMovements(INITIAL_MOVEMENTS);
    setPurchases(INITIAL_PURCHASES); setSuppliers(INITIAL_SUPPLIERS); setTransfers(INITIAL_TRANSFERS);
    setConsumption(INITIAL_CONSUMPTION); setAudits(INITIAL_AUDITS); setBatches(INITIAL_BATCHES);
    setActivityLogs(INITIAL_ACTIVITY); setSettings(INITIAL_SETTINGS); setSelectedBranch('');
    notify('All session inventory data cleared', 'info');
  };

  const alerts = useMemo<AlertItem[]>(() => {
    const list: AlertItem[] = [];
    const branchMatch = (b: string) => !selectedBranch || b === selectedBranch;
    items.filter((i) => branchMatch(i.branch)).forEach((item) => {
      const st = getStockStatus(item);
      if (st === 'Out of Stock') list.push({ id: `ALT-OUT-${item.id}`, type: 'Out of Stock', severity: 'error', title: `${item.name} (${item.branch})`, detail: `0 ${item.unit} remaining · Minimum level ${item.minLevel} ${item.unit}`, branch: item.branch, targetTab: 'reordering', statusLabel: 'Out of Stock' });
      else if (st === 'Low Stock') list.push({ id: `ALT-LOW-${item.id}`, type: 'Low Stock', severity: 'warning', title: `${item.name} (${item.branch})`, detail: `${item.stock} ${item.unit} available · Below min ${item.minLevel} ${item.unit}`, branch: item.branch, targetTab: 'reordering', statusLabel: 'Low Stock' });
      else if (settings.reorderAlertsEnabled && item.stock <= item.reorderLevel) list.push({ id: `ALT-REO-${item.id}`, type: 'Reorder Reminder', severity: 'info', title: `${item.name} (${item.branch})`, detail: `${item.stock} ${item.unit} available · Reached reorder level ${item.reorderLevel}`, branch: item.branch, targetTab: 'reordering', statusLabel: 'Reorder Due' });
    });
    batches.filter((b) => branchMatch(b.branch) && (b.status === 'Expired' || b.status === 'Near Expiry')).forEach((b) => list.push({ id: `ALT-BAT-${b.id}`, type: 'Expiry Alert', severity: b.status === 'Expired' ? 'error' : 'warning', title: `${b.itemName} · Batch ${b.batchNumber}`, detail: `Expiry ${b.expiryDate} · ${b.quantity} units at ${b.branch}`, branch: b.branch, targetTab: 'batches', statusLabel: b.status }));
    purchases.filter((p) => branchMatch(p.branch) && p.status === 'Pending Approval').forEach((p) => list.push({ id: `ALT-PO-${p.id}`, type: 'Purchase Order', severity: 'warning', title: `${p.id} · ${p.supplier}`, detail: `${p.quantity} ${p.itemName} awaiting approval at ${p.branch}`, branch: p.branch, targetTab: 'purchases', statusLabel: p.status }));
    transfers.filter((t) => (branchMatch(t.fromBranch) || branchMatch(t.toBranch)) && (t.status === 'Pending Approval' || t.status === 'Dispatched')).forEach((t) => list.push({ id: `ALT-TR-${t.id}`, type: 'Stock Transfer', severity: 'info', title: `${t.id} · ${t.itemName}`, detail: `${t.quantity} units (${t.fromBranch} → ${t.toBranch})`, branch: t.toBranch, targetTab: 'branches', statusLabel: t.status }));
    audits.filter((a) => branchMatch(a.branch) && a.status === 'Pending Approval').forEach((a) => list.push({ id: `ALT-AUD-${a.id}`, type: 'Stock Discrepancy', severity: 'warning', title: `${a.id} · ${a.itemName}`, detail: `Discrepancy of ${a.discrepancy > 0 ? '+' : ''}${a.discrepancy} at ${a.branch}`, branch: a.branch, targetTab: 'audits', statusLabel: a.status }));
    return list;
  }, [items, batches, purchases, transfers, audits, selectedBranch, settings.reorderAlertsEnabled]);

  return (
    <InventoryContext.Provider value={{
      currencySymbol, currentUser, allUsers: INVENTORY_USERS, switchUserRole, permissions, selectedBranch, setSelectedBranch,
      globalSearch, setGlobalSearch, globalCategory, setGlobalCategory, resetGlobalFilters, notify,
      branches, items, categories, movements, purchases, suppliers, transfers, consumption, audits, batches, activityLogs, settings, alerts,
      saveItem, toggleItemStatus, deleteItem, saveCategory, deleteCategory, recordStockMovement, createPurchaseOrder, submitPurchaseRequest,
      approvePurchaseOrder, rejectPurchaseOrder, receivePurchaseGoods, returnPurchaseGoods, saveSupplier, toggleSupplierStatus, createTransfer,
      approveTransfer, dispatchTransfer, confirmTransferReceipt, rejectTransfer, recordConsumption, createAudit, approveAuditAdjustment,
      rejectAuditAdjustment, saveBatch, writeOffExpiredBatch, updateSettings, resetDemoData,
    }}>
      {children}
    </InventoryContext.Provider>
  );
};

export function useInventory(): InventoryContextValue {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error('useInventory must be used within InventoryProvider');
  return ctx;
}
