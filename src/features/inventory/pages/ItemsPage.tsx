import React, { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Select, Stack, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import { InventoryConfirmDialog } from '../components/InventoryConfirmDialog';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { InventoryItem } from '../types/inventory.types';
import { formatMoney, getStockStatus } from '../utils/inventoryExport';

export const ItemsPage: React.FC = () => {
  const { items, categories, suppliers, branches, settings, selectedBranch, globalCategory, currencySymbol, permissions, saveItem, toggleItemStatus, deleteItem, notify } = useInventory();
  const [tab, setTab] = useState('All');
  const [catFilter, setCatFilter] = useState('');
  const [supFilter, setSupFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState({
    name: '', sku: '', category: '', supplier: '', unit: 'pcs', purchasePrice: 0, sellingPrice: 0,
    stock: 0, minLevel: 10, reorderLevel: 15, maxLevel: 100, branch: '', status: 'Active' as 'Active' | 'Inactive', description: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', sku: `${settings.itemCodePrefix}-${String(items.length + 1).padStart(3, '0')}`, category: categories[0]?.name || '', supplier: suppliers[0]?.name || '', unit: settings.defaultUnits[0] || 'pcs', purchasePrice: 0, sellingPrice: 0, stock: 0, minLevel: 10, reorderLevel: 15, maxLevel: 100, branch: selectedBranch || branches[0]?.name || '', status: 'Active', description: '' });
    setDialogOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setForm({ name: item.name, sku: item.sku, category: item.category, supplier: item.supplier, unit: item.unit, purchasePrice: item.purchasePrice, sellingPrice: item.sellingPrice ?? 0, stock: item.stock, minLevel: item.minLevel, reorderLevel: item.reorderLevel, maxLevel: item.maxLevel, branch: item.branch, status: item.status, description: item.description ?? '' });
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    try { saveItem(form, editing?.id); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); }
  };

  const effectiveCat = catFilter || globalCategory;
  const filtered = useMemo(() => items.filter((item) => {
    if (selectedBranch && item.branch !== selectedBranch) return false;
    if (effectiveCat && item.category !== effectiveCat) return false;
    if (supFilter && item.supplier !== supFilter) return false;
    if (tab === 'Inactive') return item.status === 'Inactive';
    if (tab !== 'All') return getStockStatus(item) === tab;
    return true;
  }), [items, selectedBranch, effectiveCat, supFilter, tab]);

  const columns: InvTableColumn<InventoryItem & Record<string, unknown>>[] = [
    { id: 'name', label: 'Item / SKU', sortValue: (r) => r.name, exportValue: (r) => `${r.name} (${r.sku})`, render: (r) => (<Box><Typography variant="body2" fontWeight={600}>{r.name}</Typography><Typography variant="caption" color="text.secondary">{r.sku}</Typography></Box>) },
    { id: 'category', label: 'Category', render: (r) => r.category },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'supplier', label: 'Supplier', defaultHidden: true, render: (r) => r.supplier },
    { id: 'stock', label: 'Available', sortValue: (r) => r.stock, exportValue: (r) => `${r.stock} ${r.unit}`, render: (r) => <Typography variant="body2" fontWeight={600}>{r.stock} <Typography component="span" variant="caption" color="text.secondary">{r.unit}</Typography></Typography> },
    { id: 'purchasePrice', label: 'Purchase Price', render: (r) => formatMoney(r.purchasePrice, currencySymbol) },
    { id: 'stockStatus', label: 'Stock Status', sortValue: (r) => getStockStatus(r), exportValue: (r) => getStockStatus(r), render: (r) => <InventoryStatusBadge status={getStockStatus(r)} /> },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  return (
    <Box>
      {permissions.canCreateItem && <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Add Inventory Item</Button></Box>}
      <InventoryDataTable
        rows={filtered as (InventoryItem & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-inventory-items"
        tabs={<Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{['All', 'In Stock', 'Low Stock', 'Out of Stock', 'Inactive'].map((t) => <Tab key={t} value={t} label={t} />)}</Tabs>}
        toolbarFilters={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Select size="small" displayEmpty value={catFilter} onChange={(e) => setCatFilter(e.target.value)} sx={{ minWidth: 160 }}><MenuItem value="">All categories</MenuItem>{categories.map((c) => <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>)}</Select>
            <Select size="small" displayEmpty value={supFilter} onChange={(e) => setSupFilter(e.target.value)} sx={{ minWidth: 150 }}><MenuItem value="">All suppliers</MenuItem>{suppliers.map((s) => <MenuItem key={s.id} value={s.name}>{s.name}</MenuItem>)}</Select>
          </Stack>
        }
        renderActions={(row) => (
          <Stack direction="row" spacing={0.5} justifyContent="flex-end">
            {permissions.canEditItem && <><Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(row)}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip><Tooltip title={row.status === 'Active' ? 'Deactivate' : 'Activate'}><IconButton size="small" onClick={() => toggleItemStatus(row.id)}><PowerSettingsNewIcon fontSize="small" /></IconButton></Tooltip></>}
            {permissions.canDeleteItem && <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setDeleteTarget(row)}><DeleteOutlinedIcon fontSize="small" /></IconButton></Tooltip>}
          </Stack>
        )}
      />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit Inventory Item' : 'Add New Inventory Item'}</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Item Name" required fullWidth size="small" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Item Code / SKU" required fullWidth size="small" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Category" fullWidth size="small" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Supplier" fullWidth size="small" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })}>{suppliers.map((s) => <MenuItem key={s.id} value={s.name}>{s.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField select label="Unit of Measurement" fullWidth size="small" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>{settings.defaultUnits.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField type="number" label={`Purchase Price (${currencySymbol})`} fullWidth size="small" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField type="number" label="Selling Price (Optional)" fullWidth size="small" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><TextField type="number" label="Available Stock" fullWidth size="small" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><TextField type="number" label="Minimum Level" fullWidth size="small" value={form.minLevel} onChange={(e) => setForm({ ...form, minLevel: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><TextField type="number" label="Reorder Level" fullWidth size="small" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 3 }}><TextField type="number" label="Maximum Level" fullWidth size="small" value={form.maxLevel} onChange={(e) => setForm({ ...form, maxLevel: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Branch" fullWidth size="small" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Item Status" fullWidth size="small" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}><MenuItem value="Active">Active</MenuItem><MenuItem value="Inactive">Inactive</MenuItem></TextField></Grid>
              <Grid size={{ xs: 12 }}><TextField label="Description" fullWidth multiline rows={2} size="small" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">{editing ? 'Save Changes' : 'Create Item'}</Button></DialogActions>
        </form>
      </Dialog>
      <InventoryConfirmDialog open={Boolean(deleteTarget)} title="Delete Inventory Item" message={`Are you sure you want to delete "${deleteTarget?.name}"?`} confirmLabel="Delete" confirmColor="error" onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget) deleteItem(deleteTarget.id); setDeleteTarget(null); }} />
    </Box>
  );
};
