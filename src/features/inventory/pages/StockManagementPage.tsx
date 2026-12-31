import React, { useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, MenuItem, Stack, Tab, Tabs, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { MovementType, StockMovement } from '../types/inventory.types';
import { getStockStatus } from '../utils/inventoryExport';

const MOVEMENT_TYPES: MovementType[] = ['Opening Stock', 'Stock Inward', 'Stock Outward', 'Stock Adjustment', 'Damaged Stock', 'Expired Stock', 'Stock Return'];

export const StockManagementPage: React.FC = () => {
  const { items, movements, branches, selectedBranch, permissions, recordStockMovement, notify } = useInventory();
  const [tab, setTab] = useState('All');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ type: 'Stock Inward' as MovementType, branch: selectedBranch || branches[0]?.name || '', itemId: '', quantity: 1, remarks: '' });

  const branchItems = useMemo(() => items.filter((i) => !form.branch || i.branch === form.branch), [items, form.branch]);

  const openMovementDialog = (presetType: MovementType = 'Stock Inward') => {
    const defBranch = selectedBranch || branches[0]?.name || '';
    const first = items.find((i) => i.branch === defBranch) || items[0];
    setForm({ type: presetType, branch: defBranch, itemId: first?.id || '', quantity: 1, remarks: '' });
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { recordStockMovement(form); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };
  const scopedItems = useMemo(() => items.filter((i) => !selectedBranch || i.branch === selectedBranch), [items, selectedBranch]);
  const filteredMovements = useMemo(() => movements.filter((m) => (!selectedBranch || m.branch === selectedBranch) && (tab === 'All' || m.type === tab)), [movements, selectedBranch, tab]);

  const columns: InvTableColumn<StockMovement & Record<string, unknown>>[] = [
    { id: 'id', label: 'Reference', render: (r) => r.id },
    { id: 'itemName', label: 'Item', render: (r) => (<Box><Typography variant="body2" fontWeight={600}>{r.itemName}</Typography><Typography variant="caption" color="text.secondary">{r.sku}</Typography></Box>) },
    { id: 'type', label: 'Movement Type', render: (r) => <InventoryStatusBadge status={r.type} /> },
    { id: 'quantity', label: 'Qty', render: (r) => r.quantity },
    { id: 'newStock', label: 'Balance After', render: (r) => `${r.previousStock} → ${r.newStock}` },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'date', label: 'Date', render: (r) => r.date },
    { id: 'recordedBy', label: 'Recorded By', render: (r) => r.recordedBy },
  ];

  return (
    <Box>
      {permissions.canRecordStock && <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={() => openMovementDialog('Stock Inward')}>Record Stock Movement</Button></Box>}
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%' }}>
            <CardHeader title="Available Stock Balances" titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }} />
            <Divider />
            <TableContainer sx={{ maxHeight: 260 }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow><TableCell>Item</TableCell><TableCell>Branch</TableCell><TableCell>Available</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
                <TableBody>{scopedItems.map((item) => (<TableRow key={item.id} hover><TableCell><strong>{item.name}</strong></TableCell><TableCell>{item.branch}</TableCell><TableCell><strong>{item.stock}</strong> {item.unit}</TableCell><TableCell><InventoryStatusBadge status={getStockStatus(item)} /></TableCell></TableRow>))}</TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%' }}>
            <CardHeader title="Quick Stock Actions" subheader="Select a transaction type to record" titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }} />
            <Divider />
            <CardContent><Stack direction="row" flexWrap="wrap" gap={1}>{MOVEMENT_TYPES.map((t) => <Button key={t} variant="outlined" size="small" disabled={!permissions.canRecordStock} onClick={() => openMovementDialog(t)}>{t}</Button>)}</Stack></CardContent>
          </Card>
        </Grid>
      </Grid>
      <InventoryDataTable
        rows={filteredMovements as (StockMovement & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-stock-movements"
        tabs={<Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{['All', ...MOVEMENT_TYPES].map((t) => <Tab key={t} value={t} label={t} />)}</Tabs>}
      />
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record Stock Movement</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField select label="Movement Type" fullWidth size="small" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MovementType })}>{MOVEMENT_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField>
              <TextField select label="Branch" fullWidth size="small" value={form.branch} onChange={(e) => { const b = e.target.value; const first = items.find((i) => i.branch === b); setForm({ ...form, branch: b, itemId: first?.id || '' }); }}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField>
              <TextField select label="Item" fullWidth size="small" value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })}>{branchItems.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} (Avail: {i.stock} {i.unit})</MenuItem>)}</TextField>
              <TextField type="number" label="Quantity" required fullWidth size="small" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
              <TextField label="Remarks" fullWidth multiline rows={2} size="small" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Save Movement</Button></DialogActions>
        </form>
      </Dialog>
    </Box>
  );
};
