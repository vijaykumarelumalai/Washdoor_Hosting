import React, { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HistoryIcon from '@mui/icons-material/History';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { Supplier } from '../types/inventory.types';
import { formatMoney } from '../utils/inventoryExport';

export const SuppliersPage: React.FC = () => {
  const { suppliers, purchases, currencySymbol, saveSupplier, toggleSupplierStatus, notify } = useInventory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [historySupplier, setHistorySupplier] = useState<Supplier | null>(null);
  const [form, setForm] = useState({ name: '', contact: '', email: '', address: '', gstin: '', paymentTerms: 'Net 30', outstandingBalance: 0, status: 'Active' as 'Active' | 'Inactive' });

  const openCreate = () => { setEditing(null); setForm({ name: '', contact: '', email: '', address: '', gstin: '', paymentTerms: 'Net 30', outstandingBalance: 0, status: 'Active' }); setDialogOpen(true); };
  const openEdit = (sup: Supplier) => { setEditing(sup); setForm({ name: sup.name, contact: sup.contact, email: sup.email, address: sup.address, gstin: sup.gstin, paymentTerms: sup.paymentTerms, outstandingBalance: sup.outstandingBalance, status: sup.status }); setDialogOpen(true); };
  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { saveSupplier(form, editing?.id); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };

  const columns: InvTableColumn<Supplier & Record<string, unknown>>[] = [
    { id: 'name', label: 'Supplier Name', render: (r) => <strong>{r.name}</strong> },
    { id: 'contact', label: 'Contact', render: (r) => r.contact },
    { id: 'email', label: 'Email', render: (r) => r.email },
    { id: 'gstin', label: 'GSTIN', render: (r) => r.gstin },
    { id: 'paymentTerms', label: 'Payment Terms', render: (r) => r.paymentTerms },
    { id: 'outstandingBalance', label: 'Outstanding', render: (r) => formatMoney(r.outstandingBalance, currencySymbol) },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  const supplierPOs = historySupplier ? purchases.filter((p) => p.supplier === historySupplier.name) : [];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Add Supplier</Button></Box>
      <InventoryDataTable
        rows={suppliers as (Supplier & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-suppliers"
        renderActions={(sup) => (
          <Stack direction="row" spacing={0.5} justifyContent="flex-end">
            <Tooltip title="Purchase history"><IconButton size="small" onClick={() => setHistorySupplier(sup)}><HistoryIcon fontSize="small" /></IconButton></Tooltip>
            <Tooltip title="Edit supplier"><IconButton size="small" onClick={() => openEdit(sup)}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
            <Tooltip title={sup.status === 'Active' ? 'Deactivate' : 'Activate'}><IconButton size="small" onClick={() => toggleSupplierStatus(sup.id)}><PowerSettingsNewIcon fontSize="small" /></IconButton></Tooltip>
          </Stack>
        )}
      />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit Supplier' : 'Register New Supplier'}</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Supplier Name" required fullWidth size="small" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Contact Number" required fullWidth size="small" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Email" type="email" required fullWidth size="small" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="GSTIN" required fullWidth size="small" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Payment Terms" fullWidth size="small" value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField type="number" label={`Outstanding (${currencySymbol})`} fullWidth size="small" value={form.outstandingBalance} onChange={(e) => setForm({ ...form, outstandingBalance: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 8 }}><TextField label="Business Address" required fullWidth size="small" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField select label="Status" fullWidth size="small" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}><MenuItem value="Active">Active</MenuItem><MenuItem value="Inactive">Inactive</MenuItem></TextField></Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Save Supplier</Button></DialogActions>
        </form>
      </Dialog>
      <Dialog open={Boolean(historySupplier)} onClose={() => setHistorySupplier(null)} maxWidth="md" fullWidth>
        <DialogTitle>Purchase History · {historySupplier?.name}</DialogTitle>
        <DialogContent dividers>
          {supplierPOs.length === 0 ? <Typography variant="body2" color="text.secondary">No purchase orders recorded for this supplier.</Typography> : (
            <TableContainer><Table size="small"><TableHead><TableRow><TableCell>PO Number</TableCell><TableCell>Item</TableCell><TableCell>Qty</TableCell><TableCell>Amount</TableCell><TableCell>Date</TableCell><TableCell>Status</TableCell></TableRow></TableHead><TableBody>{supplierPOs.map((po) => (<TableRow key={po.id}><TableCell>{po.id}</TableCell><TableCell>{po.itemName}</TableCell><TableCell>{po.quantity}</TableCell><TableCell>{formatMoney(po.totalAmount, currencySymbol)}</TableCell><TableCell>{po.date}</TableCell><TableCell><InventoryStatusBadge status={po.status} /></TableCell></TableRow>))}</TableBody></Table></TableContainer>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setHistorySupplier(null)}>Close</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
