import React, { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { ConsumptionDepartment, ConsumptionRecord } from '../types/inventory.types';
import { formatMoney } from '../utils/inventoryExport';

export const ConsumptionPage: React.FC = () => {
  const { consumption, items, branches, selectedBranch, currencySymbol, recordConsumption, notify } = useInventory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ branch: selectedBranch || branches[0]?.name || '', department: 'Washing' as ConsumptionDepartment, itemId: '', quantity: 1, employee: 'Meena R', orderReference: '', notes: '' });

  const branchItems = useMemo(() => items.filter((i) => !form.branch || i.branch === form.branch), [items, form.branch]);

  const openCreate = () => {
    const defBranch = selectedBranch || branches[0]?.name || '';
    const first = items.find((i) => i.branch === defBranch);
    setForm({ branch: defBranch, department: 'Washing', itemId: first?.id || '', quantity: 1, employee: 'Meena R', orderReference: '', notes: '' });
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { recordConsumption(form); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };
  const filtered = useMemo(() => consumption.filter((c) => !selectedBranch || c.branch === selectedBranch), [consumption, selectedBranch]);

  const columns: InvTableColumn<ConsumptionRecord & Record<string, unknown>>[] = [
    { id: 'id', label: 'Reference', render: (r) => <strong>{r.id}</strong> },
    { id: 'itemName', label: 'Item', render: (r) => r.itemName },
    { id: 'quantity', label: 'Quantity', render: (r) => r.quantity },
    { id: 'department', label: 'Department', render: (r) => r.department },
    { id: 'employee', label: 'Employee', render: (r) => r.employee },
    { id: 'orderReference', label: 'Order Ref', render: (r) => r.orderReference || '—' },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'totalCost', label: 'Material Cost', render: (r) => formatMoney(r.totalCost, currencySymbol) },
    { id: 'date', label: 'Date', render: (r) => r.date },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Record Consumption</Button></Box>
      <InventoryDataTable rows={filtered as (ConsumptionRecord & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-consumption" />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record Material Consumption</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Branch" fullWidth size="small" value={form.branch} onChange={(e) => { const b = e.target.value; const first = items.find((i) => i.branch === b); setForm({ ...form, branch: b, itemId: first?.id || '' }); }}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Department" fullWidth size="small" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value as ConsumptionDepartment })}>{['Washing', 'Dry Cleaning', 'Ironing', 'Packaging', 'Maintenance'].map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12 }}><TextField select label="Material / Item" fullWidth size="small" value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })}>{branchItems.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} (Avail: {i.stock} {i.unit} · {formatMoney(i.purchasePrice, currencySymbol)}/{i.unit})</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField type="number" label="Quantity Used" required fullWidth size="small" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField label="Employee" required fullWidth size="small" value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField label="Order Ref (Optional)" fullWidth size="small" value={form.orderReference} onChange={(e) => setForm({ ...form, orderReference: e.target.value })} /></Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Record Usage</Button></DialogActions>
        </form>
      </Dialog>
    </Box>
  );
};
