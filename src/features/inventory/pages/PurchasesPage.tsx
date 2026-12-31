import React, { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { PurchaseOrder } from '../types/inventory.types';
import { formatMoney } from '../utils/inventoryExport';

const PO_TABS = ['All', 'Purchase Request', 'Pending Approval', 'Approved', 'Partially Received', 'Received', 'Returned'];

export const PurchasesPage: React.FC = () => {
  const { purchases, suppliers, items, branches, selectedBranch, currencySymbol, permissions, createPurchaseOrder, submitPurchaseRequest, approvePurchaseOrder, rejectPurchaseOrder, receivePurchaseGoods, returnPurchaseGoods, notify } = useInventory();
  const [tab, setTab] = useState('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ supplier: suppliers[0]?.name || '', branch: selectedBranch || branches[0]?.name || '', itemId: items[0]?.id || '', quantity: 20, unitPrice: items[0]?.purchasePrice || 0, status: 'Purchase Request' as 'Purchase Request' | 'Pending Approval' | 'Approved', invoiceNumber: '', notes: '' });
  const [actionPO, setActionPO] = useState<{ po: PurchaseOrder; mode: 'receive' | 'return' } | null>(null);
  const [actionQty, setActionQty] = useState(1);
  const [actionRef, setActionRef] = useState('');

  const openCreate = () => {
    const first = items[0];
    setForm({ supplier: first?.supplier || suppliers[0]?.name || '', branch: selectedBranch || first?.branch || branches[0]?.name || '', itemId: first?.id || '', quantity: 20, unitPrice: first?.purchasePrice || 0, status: 'Purchase Request', invoiceNumber: '', notes: '' });
    setCreateOpen(true);
  };

  const handleCreate = (e: React.FormEvent) => { e.preventDefault(); try { createPurchaseOrder(form); setCreateOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };
  const handleActionConfirm = () => {
    if (!actionPO) return;
    try {
      if (actionPO.mode === 'receive') receivePurchaseGoods(actionPO.po.id, actionQty, actionRef);
      else returnPurchaseGoods(actionPO.po.id, actionQty, actionRef);
      setActionPO(null);
    } catch (err) { notify((err as Error).message, 'error'); }
  };

  const filtered = useMemo(() => purchases.filter((p) => (!selectedBranch || p.branch === selectedBranch) && (tab === 'All' || p.status === tab)), [purchases, selectedBranch, tab]);

  const columns: InvTableColumn<PurchaseOrder & Record<string, unknown>>[] = [
    { id: 'id', label: 'PO Number', render: (r) => <strong>{r.id}</strong> },
    { id: 'supplier', label: 'Supplier', render: (r) => r.supplier },
    { id: 'itemName', label: 'Item', render: (r) => r.itemName },
    { id: 'quantity', label: 'Ordered / Recv', render: (r) => `${r.quantity} / ${r.receivedQuantity}` },
    { id: 'unitPrice', label: 'Unit Price', render: (r) => formatMoney(r.unitPrice, currencySymbol) },
    { id: 'totalAmount', label: 'Total', render: (r) => formatMoney(r.totalAmount, currencySymbol) },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
    { id: 'invoiceNumber', label: 'Invoice', defaultHidden: true, render: (r) => r.invoiceNumber || '—' },
    { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={r.status} /> },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>New Purchase Order</Button></Box>
      <InventoryDataTable
        rows={filtered as (PurchaseOrder & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-purchase-orders"
        tabs={<Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{PO_TABS.map((t) => <Tab key={t} value={t} label={t} />)}</Tabs>}
        renderActions={(po) => (
          <Stack direction="row" spacing={0.75} justifyContent="flex-end">
            {po.status === 'Purchase Request' && <Button size="small" variant="outlined" onClick={() => submitPurchaseRequest(po.id)}>Submit</Button>}
            {po.status === 'Pending Approval' && permissions.canApprovePurchase && (<><Button size="small" variant="contained" onClick={() => approvePurchaseOrder(po.id)}>Approve</Button><Button size="small" variant="outlined" color="error" onClick={() => rejectPurchaseOrder(po.id)}>Reject</Button></>)}
            {['Approved', 'Partially Received'].includes(po.status) && <Button size="small" variant="contained" onClick={() => { setActionPO({ po, mode: 'receive' }); setActionQty(po.quantity - po.receivedQuantity); setActionRef(po.invoiceNumber || ''); }}>Receive Goods</Button>}
            {['Partially Received', 'Received'].includes(po.status) && po.receivedQuantity > 0 && <Button size="small" variant="outlined" color="warning" onClick={() => { setActionPO({ po, mode: 'return' }); setActionQty(1); setActionRef(''); }}>Return</Button>}
          </Stack>
        )}
      />
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Purchase Request / Order</DialogTitle>
        <form onSubmit={handleCreate}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Supplier" fullWidth size="small" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })}>{suppliers.filter((s) => s.status === 'Active').map((s) => <MenuItem key={s.id} value={s.name}>{s.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Branch" fullWidth size="small" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}>{branches.map((b) => <MenuItem key={b.id} value={b.name}>{b.name}</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12 }}><TextField select label="Item" fullWidth size="small" value={form.itemId} onChange={(e) => { const id = e.target.value; const chosen = items.find((i) => i.id === id); setForm({ ...form, itemId: id, unitPrice: chosen ? chosen.purchasePrice : form.unitPrice }); }}>{items.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} ({i.sku} · {i.branch})</MenuItem>)}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField type="number" label="Order Quantity" required fullWidth size="small" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField type="number" label={`Unit Price (${currencySymbol})`} required fullWidth size="small" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })} /></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Initial Stage" fullWidth size="small" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Purchase Request' | 'Pending Approval' | 'Approved' })}><MenuItem value="Purchase Request">Purchase Request</MenuItem><MenuItem value="Pending Approval">Pending Approval</MenuItem>{permissions.canApprovePurchase && <MenuItem value="Approved">Approved</MenuItem>}</TextField></Grid>
              <Grid size={{ xs: 12, sm: 6 }}><TextField label="Invoice Ref (Optional)" fullWidth size="small" value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} /></Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Create Order</Button></DialogActions>
        </form>
      </Dialog>
      <Dialog open={Boolean(actionPO)} onClose={() => setActionPO(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{actionPO?.mode === 'receive' ? 'Goods Received Entry' : 'Purchase Return'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">{actionPO?.po.id} · {actionPO?.po.itemName}</Typography>
            <TextField type="number" label={actionPO?.mode === 'receive' ? 'Received Quantity' : 'Return Quantity'} size="small" fullWidth value={actionQty} onChange={(e) => setActionQty(Number(e.target.value))} />
            <TextField label={actionPO?.mode === 'receive' ? 'Purchase Invoice Number' : 'Return Reason'} size="small" fullWidth value={actionRef} onChange={(e) => setActionRef(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setActionPO(null)}>Cancel</Button><Button variant="contained" onClick={handleActionConfirm}>Confirm</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
