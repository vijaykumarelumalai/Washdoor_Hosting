import React, { useMemo } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  Grid,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import CurrencyRupeeIcon from '@mui/icons-material/CurrencyRupee';
import HighlightOffOutlinedIcon from '@mui/icons-material/HighlightOffOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import StoreOutlinedIcon from '@mui/icons-material/StoreOutlined';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { InventoryKpiCard } from '../components/InventoryKpiCard';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { InventoryTab } from '../types/inventory.types';
import { formatMoney, getStockStatus } from '../utils/inventoryExport';

export const InventoryDashboardPage: React.FC<{ onNavigate: (tab: InventoryTab) => void }> = ({
  onNavigate,
}) => {
  const { items, movements, purchases, branches, batches, selectedBranch, currencySymbol } =
    useInventory();

  const scopedItems = useMemo(
    () => items.filter((i) => !selectedBranch || i.branch === selectedBranch),
    [items, selectedBranch]
  );

  const metrics = useMemo(() => {
    const lowStock = scopedItems.filter((i) => getStockStatus(i) === 'Low Stock');
    const outOfStock = scopedItems.filter((i) => getStockStatus(i) === 'Out of Stock');
    const availableCount = scopedItems.filter((i) => i.stock > 0).length;
    const totalValue = scopedItems.reduce((sum, i) => sum + i.stock * i.purchasePrice, 0);
    const pendingPOs = purchases.filter(
      (p) =>
        (!selectedBranch || p.branch === selectedBranch) &&
        ['Purchase Request', 'Pending Approval', 'Approved', 'Partially Received'].includes(p.status)
    ).length;
    return { lowStock, outOfStock, availableCount, totalValue, pendingPOs };
  }, [scopedItems, purchases, selectedBranch]);

  const branchStats = useMemo(() => {
    const rows = branches.map((b) => {
      const bItems = items.filter((i) => i.branch === b.name);
      const value = bItems.reduce((s, i) => s + i.stock * i.purchasePrice, 0);
      return { branch: b.name, count: bItems.length, value };
    });
    return { rows, maxVal: Math.max(1, ...rows.map((r) => r.value)) };
  }, [branches, items]);

  const categoryChart = useMemo(() => {
    const map = new Map<string, number>();
    scopedItems.forEach((i) => {
      const short = i.category.split(' ')[0];
      map.set(short, (map.get(short) || 0) + i.stock * i.purchasePrice);
    });
    const entries = Array.from(map.entries()).map(([label, val]) => ({ label, val }));
    const maxVal = Math.max(1, ...entries.map((e) => e.val));
    return { entries: entries.slice(0, 7), maxVal };
  }, [scopedItems]);

  const reorderAlerts = useMemo(
    () => [...metrics.outOfStock, ...metrics.lowStock].slice(0, 4),
    [metrics.outOfStock, metrics.lowStock]
  );

  const expiryAlerts = useMemo(
    () =>
      batches
        .filter(
          (b) =>
            (!selectedBranch || b.branch === selectedBranch) &&
            (b.status === 'Expired' || b.status === 'Near Expiry')
        )
        .slice(0, 4),
    [batches, selectedBranch]
  );

  const recentMovements = useMemo(
    () => movements.filter((m) => !selectedBranch || m.branch === selectedBranch).slice(0, 5),
    [movements, selectedBranch]
  );

  return (
    <Box>
      {/* Quick Action Buttons */}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
        <Button variant="outlined" size="small" startIcon={<SwapHorizIcon />} onClick={() => onNavigate('stock')}>
          Stock Movement
        </Button>
        <Button variant="outlined" size="small" startIcon={<ShoppingCartOutlinedIcon />} onClick={() => onNavigate('purchases')}>
          New Purchase
        </Button>
        <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => onNavigate('items')}>
          Add Item
        </Button>
      </Stack>

      {/* Single-Row Responsive KPI Strip matching Staff Management */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(1, minmax(0, 1fr))',
            sm: 'repeat(2, minmax(0, 1fr))',
            md: 'repeat(3, minmax(0, 1fr))',
            xl: 'repeat(6, minmax(0, 1fr))',
          },
          gap: 1.5,
          mb: 2.25,
        }}
      >
        <InventoryKpiCard
          label="Total Items"
          value={String(scopedItems.length).padStart(2, '0')}
          icon={<Inventory2OutlinedIcon fontSize="small" />}
          onClick={() => onNavigate('items')}
        />
        <InventoryKpiCard
          label="Stock Value"
          value={formatMoney(metrics.totalValue, currencySymbol)}
          icon={<CurrencyRupeeIcon fontSize="small" />}
          onClick={() => onNavigate('reports')}
        />
        <InventoryKpiCard
          label="Available Stock"
          value={String(metrics.availableCount).padStart(2, '0')}
          icon={<TaskAltIcon fontSize="small" />}
          tone="success"
          onClick={() => onNavigate('stock')}
        />
        <InventoryKpiCard
          label="Low Stock"
          value={String(metrics.lowStock.length).padStart(2, '0')}
          icon={<WarningAmberIcon fontSize="small" />}
          tone="warning"
          onClick={() => onNavigate('reordering')}
        />
        <InventoryKpiCard
          label="Out of Stock"
          value={String(metrics.outOfStock.length).padStart(2, '0')}
          icon={<HighlightOffOutlinedIcon fontSize="small" />}
          tone="error"
          onClick={() => onNavigate('reordering')}
        />
        <InventoryKpiCard
          label="Pending POs"
          value={String(metrics.pendingPOs).padStart(2, '0')}
          icon={<ShoppingCartOutlinedIcon fontSize="small" />}
          tone="warning"
          onClick={() => onNavigate('purchases')}
        />
      </Box>

      {/* Visual Chart + Branch-wise Summary */}
      <Grid container spacing={2} sx={{ mb: 2.25 }}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%' }}>
            <CardHeader
              avatar={<BarChartOutlinedIcon fontSize="small" color="primary" />}
              title="Category-wise Stock Valuation"
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
              action={
                <Chip
                  label={`${categoryChart.entries.length} categories`}
                  size="small"
                  variant="outlined"
                  sx={{ fontWeight: 600 }}
                />
              }
            />
            <Divider />
            <CardContent>
              {categoryChart.entries.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>
                  No inventory items yet. Add items to view category-wise valuation.
                </Typography>
              ) : (
                <>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'space-around',
                      gap: 1.5,
                      height: 185,
                      pt: 2,
                      pb: 1,
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    {categoryChart.entries.map((entry) => {
                      const pct = Math.max(8, Math.round((entry.val / categoryChart.maxVal) * 100));
                      return (
                        <Box
                          key={entry.label}
                          sx={{
                            flex: 1,
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 0.75,
                          }}
                        >
                          <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ fontSize: '0.68rem' }}>
                            {formatMoney(entry.val, currencySymbol)}
                          </Typography>
                          <Box
                            sx={{
                              width: { xs: 18, sm: 26 },
                              height: `${pct}%`,
                              bgcolor: 'primary.main',
                              borderRadius: '6px 6px 0 0',
                              transition: 'height 0.25s ease',
                            }}
                          />
                        </Box>
                      );
                    })}
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-around', pt: 1 }}>
                    {categoryChart.entries.map((entry) => (
                      <Typography key={entry.label} variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }} noWrap>
                        {entry.label}
                      </Typography>
                    ))}
                  </Box>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 6 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%' }}>
            <CardHeader
              avatar={<StoreOutlinedIcon fontSize="small" color="primary" />}
              title="Branch-wise Stock Summary"
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
              action={
                <Button size="small" onClick={() => onNavigate('branches')}>
                  View Branches
                </Button>
              }
            />
            <Divider />
            <CardContent>
              <Stack spacing={2.5} sx={{ pt: 0.5 }}>
                {branchStats.rows.map((row) => (
                  <Box key={row.branch}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                        width: '100%',
                        mb: 0.75,
                      }}
                    >
                      <Typography variant="body2" fontWeight={600}>
                        {row.branch}{' '}
                        <Typography component="span" variant="caption" color="text.secondary">
                          ({row.count} SKUs)
                        </Typography>
                      </Typography>
                      <Typography variant="body2" fontWeight={700}>
                        {formatMoney(row.value, currencySymbol)}
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={(row.value / branchStats.maxVal) * 100}
                      sx={{ height: 9, borderRadius: 5 }}
                    />
                  </Box>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Alerts Row */}
      <Grid container spacing={2} sx={{ mb: 2.25 }}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%' }}>
            <CardHeader
              title="Stock Reordering Alerts"
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
              action={<Button size="small" onClick={() => onNavigate('reordering')}>View All</Button>}
            />
            <Divider />
            <CardContent sx={{ py: 1 }}>
              {reorderAlerts.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1.5 }}>
                  All stock levels are healthy.
                </Typography>
              ) : (
                reorderAlerts.map((item, idx) => (
                  <Box
                    key={item.id}
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1.5,
                      py: 1.1,
                      borderBottom: idx < reorderAlerts.length - 1 ? '1px solid' : 'none',
                      borderColor: 'divider',
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {item.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.stock} {item.unit} left · Min {item.minLevel} · {item.branch}
                      </Typography>
                    </Box>
                    <Button size="small" variant="outlined" onClick={() => onNavigate('reordering')}>
                      Reorder
                    </Button>
                  </Box>
                ))
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 6 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%' }}>
            <CardHeader
              title="Batch & Expiry Alerts"
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
              action={<Button size="small" onClick={() => onNavigate('batches')}>Manage</Button>}
            />
            <Divider />
            <CardContent sx={{ py: 1 }}>
              {expiryAlerts.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1.5 }}>
                  No batch expiry alerts.
                </Typography>
              ) : (
                expiryAlerts.map((b, idx) => (
                  <Box
                    key={b.id}
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1.5,
                      py: 1.1,
                      borderBottom: idx < expiryAlerts.length - 1 ? '1px solid' : 'none',
                      borderColor: 'divider',
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {b.itemName} ({b.batchNumber})
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Exp: {b.expiryDate} · {b.quantity} units
                      </Typography>
                    </Box>
                    <InventoryStatusBadge status={b.status} />
                  </Box>
                ))
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Recent Stock Movements */}
      <Card variant="outlined" sx={{ borderRadius: '14px' }}>
        <CardHeader
          title="Recent Stock Movements"
          titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }}
          action={<Button size="small" onClick={() => onNavigate('activity')}>View History</Button>}
        />
        <Divider />
        <TableContainer>
          <Table size="small" sx={{ whiteSpace: 'nowrap' }}>
            <TableHead>
              <TableRow>
                <TableCell>Reference</TableCell>
                <TableCell>Item</TableCell>
                <TableCell>Movement</TableCell>
                <TableCell>Qty</TableCell>
                <TableCell>Branch</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Recorded By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {recentMovements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                    No stock movements recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                recentMovements.map((m) => (
                  <TableRow key={m.id} hover>
                    <TableCell>{m.id}</TableCell>
                    <TableCell><strong>{m.itemName}</strong></TableCell>
                    <TableCell><InventoryStatusBadge status={m.type} /></TableCell>
                    <TableCell>{m.quantity}</TableCell>
                    <TableCell>{m.branch}</TableCell>
                    <TableCell>{m.date}</TableCell>
                    <TableCell>{m.recordedBy}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Box>
  );
};
