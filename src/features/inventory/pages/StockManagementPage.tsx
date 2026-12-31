import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import KeyboardReturnIcon from '@mui/icons-material/KeyboardReturn';
import TuneIcon from '@mui/icons-material/Tune';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { MovementType, StockMovement } from '../types/inventory.types';
import { getStockStatus } from '../utils/inventoryExport';

const MOVEMENT_TYPES: MovementType[] = [
  'Opening Stock',
  'Stock Inward',
  'Stock Outward',
  'Stock Adjustment',
  'Damaged Stock',
  'Expired Stock',
  'Stock Return',
];

const MOVEMENT_ACTION_META: Record<
  MovementType,
  { icon: React.ReactNode; color: 'primary' | 'success' | 'warning' | 'error' | 'info' | 'inherit' }
> = {
  'Opening Stock': { icon: <Inventory2OutlinedIcon sx={{ fontSize: 16 }} />, color: 'primary' },
  'Stock Inward': { icon: <ArrowDownwardIcon sx={{ fontSize: 16 }} />, color: 'success' },
  'Stock Outward': { icon: <ArrowUpwardIcon sx={{ fontSize: 16 }} />, color: 'warning' },
  'Stock Adjustment': { icon: <TuneIcon sx={{ fontSize: 16 }} />, color: 'info' },
  'Damaged Stock': { icon: <BrokenImageOutlinedIcon sx={{ fontSize: 16 }} />, color: 'error' },
  'Expired Stock': { icon: <EventBusyOutlinedIcon sx={{ fontSize: 16 }} />, color: 'error' },
  'Stock Return': { icon: <KeyboardReturnIcon sx={{ fontSize: 16 }} />, color: 'primary' },
};

export const StockManagementPage: React.FC = () => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const cardShadow = isDark ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)';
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
      <Grid container spacing={2} sx={{ mb: 2.25 }}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%', boxShadow: cardShadow, display: 'flex', flexDirection: 'column' }}>
            <CardHeader
              title="Available Stock Balances"
              subheader="Live on-hand quantities across selected branch"
              action={<Chip label={`${scopedItems.length} SKUs`} size="small" variant="outlined" sx={{ fontWeight: 600 }} />}
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
              subheaderTypographyProps={{ variant: 'caption' }}
              sx={{ py: 1.5, px: 2.25 }}
            />
            <Divider />
            <TableContainer sx={{ maxHeight: 280, flex: 1 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell>Branch</TableCell>
                    <TableCell>Available</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {scopedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} align="center" sx={{ py: 5 }}>
                        <Typography variant="body2" color="text.secondary">
                          No stock items available for the selected branch.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    scopedItems.map((item) => (
                      <TableRow key={item.id} hover>
                        <TableCell><strong>{item.name}</strong></TableCell>
                        <TableCell>{item.branch}</TableCell>
                        <TableCell><strong>{item.stock}</strong> {item.unit}</TableCell>
                        <TableCell><InventoryStatusBadge status={getStockStatus(item)} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%', boxShadow: cardShadow, display: 'flex', flexDirection: 'column' }}>
            <CardHeader
              title="Quick Stock Actions"
              subheader="Select a transaction type to record"
              action={
                permissions.canRecordStock ? (
                  <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => openMovementDialog('Stock Inward')}>
                    Record Movement
                  </Button>
                ) : null
              }
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
              subheaderTypographyProps={{ variant: 'caption' }}
              sx={{ py: 1.5, px: 2.25 }}
            />
            <Divider />
            <CardContent sx={{ p: 2, flex: 1 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                  gap: 1.15,
                }}
              >
                {MOVEMENT_TYPES.map((t) => {
                  const meta = MOVEMENT_ACTION_META[t];
                  return (
                    <Button
                      key={t}
                      variant="outlined"
                      color={meta.color}
                      size="small"
                      startIcon={meta.icon}
                      disabled={!permissions.canRecordStock}
                      onClick={() => openMovementDialog(t)}
                      sx={{
                        justifyContent: 'flex-start',
                        px: 1.5,
                        py: 1,
                        borderRadius: '10px',
                        whiteSpace: 'nowrap',
                        fontWeight: 600,
                      }}
                    >
                      {t}
                    </Button>
                  );
                })}
              </Box>
            </CardContent>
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
