import React, { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { StockAudit } from '../types/inventory.types';

export const StockAuditPage: React.FC = () => {
  const { audits, items, branches, selectedBranch, permissions, createAudit, approveAuditAdjustment, rejectAuditAdjustment, notify } = useInventory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ branch: selectedBranch || branches[0]?.name || '', itemId: '', physicalQty: 0, notes: '' });

  const branchItems = useMemo(() => items.filter((i) => !form.branch || i.branch === form.branch), [items, form.branch]);

  const openCreate = () => {
    const defBranch = selectedBranch || branches[0]?.name || '';
    const first = items.find((i) => i.branch === defBranch);
    setForm({ branch: defBranch, itemId: first?.id || '', physicalQty: first?.stock ?? 0, notes: '' });
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { createAudit(form); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };
  const filtered = useMemo(() => audits.filter((a) => !selectedBranch || a.branch === selectedBranch), [audits, selectedBranch]);

  const columns: InvTableColumn<StockAudit & Record<string, unknown>>[] = [
    { id: 'id', label: 'Audit ID', render: (r) => <strong>{r.id}</strong> },
    { id: 'itemName', label: 'Item', render: (r) => r.itemName },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'systemQty', label: 'System Qty', render: (r) => r.systemQty },
    { id: 'physicalQty', label: 'Physical Qty', render: (r) => r.physicalQty },
    { id: 'discrepancy', label: 'Discrepancy', render: (r) => <Typography variant="body2" fontWeight={700} color={r.discrepancy === 0 ? 'success.main' : 'error.main'}>{r.discrepancy > 0 ? `+${r.discrepancy}` : r.discrepancy}</Typography> },
    { id: 'auditor', label: 'Auditor', render: (r) => r.auditor },
    { id: 'date', label: 'Date', render: (r) => r.date },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  return (
    <Box>
      {permissions.canRecordAudit && <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>New Stock Count</Button></Box>}
      <InventoryDataTable
        rows={filtered as (StockAudit & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-stock-audits"
        renderActions={(audit) => audit.status === 'Pending Approval' && permissions.canApproveAudit ? (
          <Stack direction="row" spacing={0.75} justifyContent="flex-end">
            <Button size="small" variant="contained" onClick={() => approveAuditAdjustment(audit.id)}>Approve Adjustment</Button>
            <Button size="small" variant="outlined" color="error" onClick={() => rejectAuditAdjustment(audit.id)}>Reject</Button>
          </Stack>
        ) : null}
      />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Record Physical Stock Count</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField select label="Branch" fullWidth size="small" value={form.branch} onChange={(e) => { const b = e.target.value; const first = items.find((i) => i.branch === b); setForm({ ...form, branch: b, itemId: first?.id || '', physicalQty: first?.stock ?? 0 }); }}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField>
              <TextField select label="Item" fullWidth size="small" value={form.itemId} onChange={(e) => { const id = e.target.value; const found = branchItems.find((i) => i.id === id); setForm({ ...form, itemId: id, physicalQty: found?.stock ?? 0 }); }}>{branchItems.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} (System: {i.stock} {i.unit})</MenuItem>)}</TextField>
              <TextField type="number" label="Physical Count Quantity" required fullWidth size="small" value={form.physicalQty} onChange={(e) => setForm({ ...form, physicalQty: Number(e.target.value) })} />
              <TextField label="Audit Notes" fullWidth multiline rows={2} size="small" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Submit Count</Button></DialogActions>
        </form>
      </Dialog>
    </Box>
  );
};
