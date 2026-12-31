import React, { useMemo } from 'react';
import { Box, Button, Typography } from '@mui/material';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { InventoryItem, InventoryTab } from '../types/inventory.types';
import { formatMoney, getStockStatus } from '../utils/inventoryExport';

export const ReorderingPage: React.FC<{ onNavigate: (tab: InventoryTab) => void }> = ({ onNavigate }) => {
  const { items, selectedBranch, globalCategory, currencySymbol, createPurchaseOrder, notify } = useInventory();

  const reorderItems = useMemo(
    () => items.filter((i) => (!selectedBranch || i.branch === selectedBranch) && (!globalCategory || i.category === globalCategory) && i.stock <= i.reorderLevel),
    [items, selectedBranch, globalCategory]
  );

  const handleCreatePR = (item: InventoryItem) => {
    const suggestedQty = Math.max(1, item.maxLevel - item.stock);
    try {
      createPurchaseOrder({ supplier: item.supplier, itemId: item.id, quantity: suggestedQty, unitPrice: item.purchasePrice, branch: item.branch, status: 'Purchase Request', notes: `Auto-generated from Reordering (${item.stock} <= ${item.reorderLevel})` });
      onNavigate('purchases');
    } catch (err) { notify((err as Error).message, 'error'); }
  };

  const columns: InvTableColumn<InventoryItem & Record<string, unknown>>[] = [
    { id: 'name', label: 'Item / SKU', render: (r) => (<Box><Typography variant="body2" fontWeight={600}>{r.name}</Typography><Typography variant="caption" color="text.secondary">{r.sku}</Typography></Box>) },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'supplier', label: 'Preferred Supplier', render: (r) => r.supplier },
    { id: 'stock', label: 'Available', render: (r) => <strong>{r.stock} {r.unit}</strong> },
    { id: 'minLevel', label: 'Min Level', render: (r) => `${r.minLevel} ${r.unit}` },
    { id: 'reorderLevel', label: 'Reorder Level', render: (r) => `${r.reorderLevel} ${r.unit}` },
    { id: 'suggested', label: 'Suggested Order', sortValue: (r) => Math.max(1, r.maxLevel - r.stock), exportValue: (r) => Math.max(1, r.maxLevel - r.stock), render: (r) => { const qty = Math.max(1, r.maxLevel - r.stock); return <Typography variant="body2" fontWeight={600} color="primary">{qty} {r.unit} ({formatMoney(qty * r.purchasePrice, currencySymbol)})</Typography>; } },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={getStockStatus(r)} /> },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="outlined" startIcon={<ShoppingCartOutlinedIcon />} onClick={() => onNavigate('purchases')}>View Purchase Orders</Button>
      </Box>
      <InventoryDataTable rows={reorderItems as (InventoryItem & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-reorder-suggestions" emptyMessage="All items are currently above their reorder levels." renderActions={(item) => <Button size="small" variant="contained" onClick={() => handleCreatePR(item)}>Create Purchase Request</Button>} />
    </Box>
  );
};
