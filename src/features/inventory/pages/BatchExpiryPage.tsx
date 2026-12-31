import React, { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Tab, Tabs, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { InventoryConfirmDialog } from '../components/InventoryConfirmDialog';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { BatchRecord } from '../types/inventory.types';

export const BatchExpiryPage: React.FC = () => {
  const { batches, items, branches, selectedBranch, saveBatch, writeOffExpiredBatch, notify } = useInventory();
  const [tab, setTab] = useState('All');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [writeOffTarget, setWriteOffTarget] = useState<BatchRecord | null>(null);
  const [form, setForm] = useState({ batchNumber: '', branch: selectedBranch || branches[0]?.name || '', itemId: items[0]?.id || '', quantity: 20, mfgDate: '2026-10-01', expiryDate: '2027-10-01' });

  const openCreate = () => {
    setForm({ batchNumber: `B-${Math.floor(24000 + Math.random() * 9000)}`, branch: selectedBranch || branches[0]?.name || '', itemId: items[0]?.id || '', quantity: 20, mfgDate: '2026-10-01', expiryDate: '2027-10-01' });
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { saveBatch(form); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };
  const filtered = useMemo(() => batches.filter((b) => (!selectedBranch || b.branch === selectedBranch) && (tab === 'All' || b.status === tab)), [batches, selectedBranch, tab]);

  const columns: InvTableColumn<BatchRecord & Record<string, unknown>>[] = [
    { id: 'batchNumber', label: 'Batch Number', render: (r) => <strong>{r.batchNumber}</strong> },
    { id: 'itemName', label: 'Item', render: (r) => r.itemName },
    { id: 'quantity', label: 'Batch Qty', render: (r) => r.quantity },
    { id: 'mfgDate', label: 'Manufactured', render: (r) => r.mfgDate },
    { id: 'expiryDate', label: 'Expiry Date', render: (r) => r.expiryDate },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Add Batch</Button></Box>
      <InventoryDataTable
        rows={filtered as (BatchRecord & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-batch-expiry"
        tabs={<Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{['All', 'Active', 'Near Expiry', 'Expired', 'Written Off'].map((t) => <Tab key={t} value={t} label={t} />)}</Tabs>}
        renderActions={(batch) => batch.status === 'Expired' ? <Button size="small" variant="outlined" color="error" onClick={() => setWriteOffTarget(batch)}>Write Off</Button> : null}
      />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Register Batch</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Batch Number" required fullWidth size="small" value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Branch" fullWidth size="small" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 8 }}><TextField select label="Item" fullWidth size="small" value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })}>{items.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} ({i.branch})</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 4 }}><TextField type="number" label="Quantity" required fullWidth size="small" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField type="date" label="Manufacturing Date" fullWidth size="small" value={form.mfgDate} onChange={(e) => setForm({ ...form, mfgDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField type="date" label="Expiry Date" fullWidth size="small" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Save Batch</Button></DialogActions>
        </form>
      </Dialog>
      <InventoryConfirmDialog open={Boolean(writeOffTarget)} title="Write Off Expired Batch" message={`Write off expired batch ${writeOffTarget?.batchNumber} (${writeOffTarget?.quantity} units of ${writeOffTarget?.itemName})?`} confirmLabel="Write Off" confirmColor="error" onCancel={() => setWriteOffTarget(null)} onConfirm={() => { if (writeOffTarget) writeOffExpiredBatch(writeOffTarget.id); setWriteOffTarget(null); }} />
    </Box>
  );
};
