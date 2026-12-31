import React, { useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import StoreOutlinedIcon from '@mui/icons-material/StoreOutlined';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { StockTransfer } from '../types/inventory.types';
import { formatMoney } from '../utils/inventoryExport';

export const BranchInventoryPage: React.FC = () => {
  const { branches, items, transfers, selectedBranch, currencySymbol, permissions, createTransfer, approveTransfer, dispatchTransfer, confirmTransferReceipt, rejectTransfer, notify } = useInventory();
  const [tab, setTab] = useState('All');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ fromBranch: branches[0]?.name || '', toBranch: branches[1]?.name || '', itemId: '', quantity: 10, notes: '' });

  const sourceItems = useMemo(() => items.filter((i) => i.branch === form.fromBranch), [items, form.fromBranch]);

  const openCreate = () => {
    const fromB = selectedBranch || branches[0]?.name || '';
    const toB = branches.find((b) => b.name !== fromB)?.name || '';
    const first = items.find((i) => i.branch === fromB);
    setForm({ fromBranch: fromB, toBranch: toB, itemId: first?.id || '', quantity: 10, notes: '' });
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { createTransfer(form); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };
  const filteredTransfers = useMemo(() => transfers.filter((t) => (!selectedBranch || t.fromBranch === selectedBranch || t.toBranch === selectedBranch) && (tab === 'All' || t.status === tab)), [transfers, selectedBranch, tab]);

  const columns: InvTableColumn<StockTransfer & Record<string, unknown>>[] = [
    { id: 'id', label: 'Transfer ID', render: (r) => <strong>{r.id}</strong> },
    { id: 'itemName', label: 'Item', render: (r) => r.itemName },
    { id: 'quantity', label: 'Quantity', render: (r) => r.quantity },
    { id: 'fromBranch', label: 'Source Branch', render: (r) => r.fromBranch },
    { id: 'toBranch', label: 'Destination Branch', render: (r) => r.toBranch },
    { id: 'date', label: 'Date', render: (r) => r.date },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Request Stock Transfer</Button></Box>
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        {branches.map((b) => {
          const bItems = items.filter((i) => i.branch === b.name);
          const valuation = bItems.reduce((s, i) => s + i.stock * i.purchasePrice, 0);
          return (
            <Grid key={b.id} size={{ xs: 12, md: 4 }}>
              <Card variant="outlined" sx={{ borderRadius: '14px' }}>
                <CardContent>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
                    <Stack direction="row" spacing={1} alignItems="center"><StoreOutlinedIcon fontSize="small" color="primary" /><Typography variant="subtitle1" fontWeight={700}>{b.name}</Typography></Stack>
                    <InventoryStatusBadge status={b.status} />
                  </Stack>
                  <Typography variant="h5" fontWeight={700} sx={{ my: 0.5 }}>{formatMoney(valuation, currencySymbol)}</Typography>
                  <Typography variant="caption" color="text.secondary">{bItems.length} allocated SKUs · Code {b.code}</Typography>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>
      <InventoryDataTable
        rows={filteredTransfers as (StockTransfer & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-branch-transfers"
        tabs={<Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{['All', 'Pending Approval', 'Approved', 'Dispatched', 'Received', 'Rejected'].map((t) => <Tab key={t} value={t} label={t} />)}</Tabs>}
        renderActions={(tr) => (
          <Stack direction="row" spacing={0.75} justifyContent="flex-end">
            {tr.status === 'Pending Approval' && permissions.canApproveTransfer && (<><Button size="small" variant="contained" onClick={() => approveTransfer(tr.id)}>Approve</Button><Button size="small" variant="outlined" color="error" onClick={() => rejectTransfer(tr.id)}>Reject</Button></>)}
            {tr.status === 'Approved' && <Button size="small" variant="contained" onClick={() => dispatchTransfer(tr.id)}>Dispatch</Button>}
            {tr.status === 'Dispatched' && <Button size="small" variant="contained" color="success" onClick={() => confirmTransferReceipt(tr.id)}>Confirm Receipt</Button>}
          </Stack>
        )}
      />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Request Inter-branch Stock Transfer</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField select label="Source Branch" fullWidth size="small" value={form.fromBranch} onChange={(e) => { const fb = e.target.value; const first = items.find((i) => i.branch === fb); setForm({ ...form, fromBranch: fb, itemId: first?.id || '' }); }}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField>
              <TextField select label="Destination Branch" fullWidth size="small" value={form.toBranch} onChange={(e) => setForm({ ...form, toBranch: e.target.value })}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField>
              <TextField select label="Item" fullWidth size="small" value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })}>{sourceItems.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} (Avail: {i.stock} {i.unit})</MenuItem>)}</TextField>
              <TextField type="number" label="Quantity" required fullWidth size="small" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
              <TextField label="Notes" fullWidth multiline rows={2} size="small" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Submit Request</Button></DialogActions>
        </form>
      </Dialog>
    </Box>
  );
};
