import React, { useMemo, useState } from 'react';
import { Box, Button, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { InventoryItem } from '../types/inventory.types';
import { formatMoney, getStockStatus } from '../utils/inventoryExport';

export const SearchFiltersPage: React.FC = () => {
  const { items, categories, suppliers, branches, selectedBranch, currencySymbol } = useInventory();
  const [cat, setCat] = useState('');
  const [sup, setSup] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [stockStatus, setStockStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const effectiveBranch = branchFilter || selectedBranch;

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        if (effectiveBranch && item.branch !== effectiveBranch) return false;
        if (cat && item.category !== cat) return false;
        if (sup && item.supplier !== sup) return false;
        if (stockStatus && getStockStatus(item) !== stockStatus) return false;
        if (fromDate && item.updatedAt < fromDate) return false;
        if (toDate && item.updatedAt > toDate) return false;
        return true;
      }),
    [items, effectiveBranch, cat, sup, stockStatus, fromDate, toDate]
  );

  const resetFilters = () => {
    setCat(''); setSup(''); setBranchFilter(''); setStockStatus(''); setFromDate(''); setToDate('');
  };

  const columns: InvTableColumn<InventoryItem & Record<string, unknown>>[] = [
    { id: 'name', label: 'Item / SKU', render: (r) => (<Box><Typography variant="body2" fontWeight={600}>{r.name}</Typography><Typography variant="caption" color="text.secondary">{r.sku}</Typography></Box>) },
    { id: 'category', label: 'Category', render: (r) => r.category },
    { id: 'supplier', label: 'Supplier', render: (r) => r.supplier },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'stock', label: 'Available', render: (r) => <strong>{r.stock} {r.unit}</strong> },
    { id: 'purchasePrice', label: 'Unit Price', render: (r) => formatMoney(r.purchasePrice, currencySymbol) },
    { id: 'updatedAt', label: 'Last Updated', render: (r) => r.updatedAt },
    { id: 'stockStatus', label: 'Stock Status', render: (r) => <InventoryStatusBadge status={getStockStatus(r)} /> },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={resetFilters}>Reset Filters</Button>
      </Box>
      <InventoryDataTable
        rows={filtered as (InventoryItem & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id}
        showSearch searchPlaceholder="Search by item name or SKU..." exportFileName="washdoor-inventory-search"
        toolbarFilters={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Select size="small" displayEmpty value={cat} onChange={(e) => setCat(e.target.value)} sx={{ minWidth: 150 }}><MenuItem value="">All categories</MenuItem>{categories.map((c) => <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>)}</Select>
            <Select size="small" displayEmpty value={sup} onChange={(e) => setSup(e.target.value)} sx={{ minWidth: 140 }}><MenuItem value="">All suppliers</MenuItem>{suppliers.map((s) => <MenuItem key={s.id} value={s.name}>{s.name}</MenuItem>)}</Select>
            <Select size="small" displayEmpty value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} sx={{ minWidth: 135 }}><MenuItem value="">All branches</MenuItem>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</Select>
            <Select size="small" displayEmpty value={stockStatus} onChange={(e) => setStockStatus(e.target.value)} sx={{ minWidth: 130 }}><MenuItem value="">All statuses</MenuItem><MenuItem value="In Stock">In Stock</MenuItem><MenuItem value="Low Stock">Low Stock</MenuItem><MenuItem value="Out of Stock">Out of Stock</MenuItem></Select>
            <TextField type="date" size="small" label="From" value={fromDate} onChange={(e) => setFromDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="date" size="small" label="To" value={toDate} onChange={(e) => setToDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
        }
      />
    </Box>
  );
};
