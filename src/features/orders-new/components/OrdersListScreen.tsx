import React, { useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Popover,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import { EditOrderDialog, OrderDetailsDialog } from './OrdersNewDialogs';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import { ORDER_STATUSES, type OrderStatus, type PosOrder } from '../types/orderTypes';
import { countPendingGarments, getOrderGarments } from '../utils/laundryWorkflow';
import { formatMoney, getServiceTitle } from '../utils/pricingCalculator';

type ColumnId =
  | 'orderId'
  | 'customer'
  | 'customerType'
  | 'address'
  | 'services'
  | 'status'
  | 'payment'
  | 'driver'
  | 'dueDate'
  | 'notes'
  | 'actions';

interface ColumnConfig {
  id: ColumnId;
  label: string;
  required?: boolean;
  defaultVisible: boolean;
  defaultWidth: number;
  filterable?: boolean;
}

const ALL_COLUMNS: readonly ColumnConfig[] = [
  { id: 'orderId', label: 'Order ID', required: true, defaultVisible: true, defaultWidth: 135, filterable: true },
  { id: 'customer', label: 'Customer', required: true, defaultVisible: true, defaultWidth: 130, filterable: true },
  { id: 'customerType', label: 'Type', defaultVisible: true, defaultWidth: 92, filterable: true },
  { id: 'address', label: 'Address', defaultVisible: true, defaultWidth: 130, filterable: true },
  { id: 'services', label: 'Services', defaultVisible: true, defaultWidth: 145, filterable: true },
  { id: 'status', label: 'Status', defaultVisible: true, defaultWidth: 125, filterable: true },
  { id: 'payment', label: 'Payment', defaultVisible: true, defaultWidth: 120, filterable: true },
  { id: 'driver', label: 'Driver', defaultVisible: true, defaultWidth: 100, filterable: true },
  { id: 'dueDate', label: 'Due Date', defaultVisible: false, defaultWidth: 110, filterable: true },
  { id: 'notes', label: 'Notes', defaultVisible: false, defaultWidth: 150, filterable: true },
  { id: 'actions', label: 'Actions', required: true, defaultVisible: true, defaultWidth: 158, filterable: false },
];

const DEFAULT_VISIBLE: ColumnId[] = ALL_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.id);

export interface OrdersListScreenProps {
  store: OrdersNewStore;
  currencySymbol: string;
}

export const OrdersListScreen: React.FC<OrdersListScreenProps> = ({
  store,
  currencySymbol,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<PosOrder | null>(null);

  const [visibleColumns, setVisibleColumns] = useState<ColumnId[]>(DEFAULT_VISIBLE);
  const [draftColumns, setDraftColumns] = useState<ColumnId[]>(DEFAULT_VISIBLE);
  const [columnsAnchorEl, setColumnsAnchorEl] = useState<HTMLElement | null>(null);

  const [columnWidths, setColumnWidths] = useState<Record<ColumnId, number>>(() =>
    Object.fromEntries(ALL_COLUMNS.map((c) => [c.id, c.defaultWidth])) as Record<ColumnId, number>
  );

  const [columnFilters, setColumnFilters] = useState<Partial<Record<ColumnId, string>>>({});
  const [filterAnchor, setFilterAnchor] = useState<{
    colId: ColumnId;
    el: HTMLElement;
  } | null>(null);

  const getCellSearchText = (order: PosOrder, colId: ColumnId): string => {
    switch (colId) {
      case 'orderId':
        return `${order.id} ${order.time}`;
      case 'customer':
        return `${order.person.name} ${order.person.phone}`;
      case 'customerType':
        return order.customerType ?? order.person.customerType ?? 'Walk-in';
      case 'address':
        return order.selectedAddressText || order.person.address || '';
      case 'services':
        return order.cart.map((l) => `${l.name} x ${l.qty}`).join(', ');
      case 'status':
        return order.status;
      case 'payment':
        return `${order.due} ${order.payment} ${order.method}`;
      case 'driver':
        return order.assignedDriver ?? '';
      case 'dueDate':
        return order.delivery ?? '';
      case 'notes':
        return order.notes ?? '';
      default:
        return '';
    }
  };

  const matchingOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.orders.filter((order) => {
      const matchesQuery =
        !q ||
        `${order.id} ${order.person.name} ${order.person.phone} ${order.assignedDriver ?? ''}`
          .toLowerCase()
          .includes(q);
      const matchesDate = !dateFilter || order.day === dateFilter;
      if (!matchesQuery || !matchesDate) return false;

      for (const [colKey, filterVal] of Object.entries(columnFilters)) {
        const needle = (filterVal ?? '').trim().toLowerCase();
        if (!needle) continue;
        const hay = getCellSearchText(order, colKey as ColumnId).toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [columnFilters, dateFilter, searchQuery, store.orders]);

  const visibleOrders = useMemo(
    () =>
      matchingOrders.filter(
        (order) => statusFilter === 'All' || order.status === statusFilter
      ),
    [matchingOrders, statusFilter]
  );

  const selectedOrder = useMemo(
    () => store.orders.find((o) => o.id === selectedOrderId) ?? null,
    [selectedOrderId, store.orders]
  );

  const activeColumns = useMemo(
    () => ALL_COLUMNS.filter((c) => visibleColumns.includes(c.id)),
    [visibleColumns]
  );

  const activeFilterCount = Object.values(columnFilters).filter(
    (v) => Boolean(v && v.trim() !== '')
  ).length;

  const startResizeColumn = (colId: ColumnId, startX: number): void => {
    const initialWidth = columnWidths[colId];
    const onMouseMove = (moveEvent: MouseEvent): void => {
      const nextWidth = Math.max(90, Math.min(480, initialWidth + (moveEvent.clientX - startX)));
      setColumnWidths((prev) => ({ ...prev, [colId]: nextWidth }));
    };
    const onMouseUp = (): void => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleExportCsv = (): void => {
    const header = [
      'Order',
      'Created',
      'Customer',
      'Mobile',
      'Type',
      'Address',
      'Driver',
      'Items',
      'Status',
      'Payment',
      'Method',
      'Total INR',
    ];
    const rows = visibleOrders.map((order) => [
      order.id,
      order.time,
      order.person.name,
      order.person.phone,
      order.customerType ?? 'Walk-in',
      order.selectedAddressText || order.person.address || '',
      order.assignedDriver ?? '',
      order.cart
        .map(
          (line) =>
            `${line.name} x ${line.qty} ${line.detail ?? getServiceTitle(line.s)}`
        )
        .join(', '),
      order.status,
      order.payment,
      order.method,
      order.due,
    ]);

    const csvContent =
      '\ufeff' +
      [header, ...rows]
        .map((row) =>
          row
            .map(
              (cell) =>
                `"${String(cell ?? '')
                  .replace(/^[=+@-]/, "'$&")
                  .replaceAll('"', '""')}"`
            )
            .join(',')
        )
        .join('\r\n');

    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(new Blob([csvContent], { type: 'text/csv' }));
    anchor.download = 'Orders.csv';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <Typography variant="h5" fontWeight={700}>
          Orders & POS
        </Typography>
        <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
          <TextField
            size="small"
            placeholder="Search order ID, name, mobile, driver"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => store.setActiveScreen('new-order')}
          >
            Create order
          </Button>
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Box
          sx={{
            mb: 2,
            width: '100%',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 0.75,
              flex: '1 1 420px',
              minWidth: 0,
            }}
          >
            {(['All', ...ORDER_STATUSES] as const).map((status) => {
              const count = matchingOrders.filter(
                (o) => status === 'All' || o.status === status
              ).length;
              return (
                <Chip
                  key={status}
                  label={`${status} ${count}`}
                  size="small"
                  clickable
                  color={statusFilter === status ? 'primary' : 'default'}
                  variant={statusFilter === status ? 'filled' : 'outlined'}
                  onClick={() => setStatusFilter(status)}
                  sx={{ height: 32, px: 0.5, fontWeight: 600 }}
                />
              );
            })}
          </Box>

          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 1,
              ml: 'auto',
            }}
          >
            <TextField
              type="date"
              size="small"
              aria-label="Order date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              sx={{
                minWidth: 155,
                '& .MuiInputBase-root': { height: 40, fontSize: '0.82rem' },
              }}
            />
            {activeFilterCount > 0 && (
              <Button
                size="small"
                color="warning"
                onClick={() => setColumnFilters({})}
                sx={{ height: 40, px: 1.5, whiteSpace: 'nowrap' }}
              >
                Clear filters ({activeFilterCount})
              </Button>
            )}
            <Button
              size="small"
              variant="outlined"
              startIcon={<ViewColumnIcon fontSize="small" />}
              endIcon={
                <Chip
                  label={visibleColumns.length}
                  size="small"
                  color="primary"
                  sx={{
                    height: 20,
                    minWidth: 20,
                    '& .MuiChip-label': {
                      px: 0.75,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      lineHeight: 1,
                    },
                  }}
                />
              }
              onClick={(e) => {
                setDraftColumns(visibleColumns);
                setColumnsAnchorEl(e.currentTarget);
              }}
              sx={{
                height: 40,
                px: 1.75,
                fontSize: '0.8125rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              Columns
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<DownloadIcon fontSize="small" />}
              onClick={handleExportCsv}
              disabled={visibleOrders.length === 0}
              sx={{ height: 40, px: 1.75, fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              Export
            </Button>
          </Box>
        </Box>

        {visibleOrders.length === 0 ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 5, textAlign: 'center' }}
          >
            No orders to display
          </Typography>
        ) : (
          <TableContainer className="orders-new-scroll" sx={{ overflowX: 'auto' }}>
            <Table
              size="small"
              aria-label="Orders list"
              sx={{ tableLayout: 'fixed', width: '100%' }}
            >
              <TableHead>
                <TableRow sx={{ bgcolor: '#f5f9ff', height: 42 }}>
                  {activeColumns.map((col, colIdx) => {
                    const hasFilter = Boolean(columnFilters[col.id]?.trim());
                    const isLast = colIdx === activeColumns.length - 1;
                    return (
                      <TableCell
                        key={col.id}
                        sx={{
                          width: columnWidths[col.id],
                          position: 'relative',
                          userSelect: 'none',
                          fontWeight: 700,
                          px: 1.25,
                          py: 1,
                          whiteSpace: 'nowrap',
                          borderBottom: '1px solid #e2e8f0',
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ pr: 1 }}>
                          <Typography
                            variant="caption"
                            fontWeight={700}
                            color="text.secondary"
                            noWrap
                            sx={{ fontSize: '0.73rem', letterSpacing: 0.3 }}
                          >
                            {col.label}
                          </Typography>
                          {col.filterable && (
                            <IconButton
                              size="small"
                              aria-label={`Filter ${col.label}`}
                              color={hasFilter ? 'primary' : 'default'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setFilterAnchor({ colId: col.id, el: e.currentTarget });
                              }}
                              sx={{ p: 0.25 }}
                            >
                              <Badge variant="dot" color="primary" invisible={!hasFilter}>
                                <FilterAltOutlinedIcon
                                  sx={{
                                    fontSize: 15,
                                    color: hasFilter ? '#1976D2' : '#64748b',
                                  }}
                                />
                              </Badge>
                            </IconButton>
                          )}
                        </Stack>
                        {!isLast && (
                          <Box
                            onMouseDown={(e) => {
                              e.preventDefault();
                              startResizeColumn(col.id, e.clientX);
                            }}
                            title="Drag to resize column"
                            sx={{
                              position: 'absolute',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              right: 0,
                              width: 8,
                              height: 18,
                              cursor: 'col-resize',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              '&::after': {
                                content: '""',
                                display: 'block',
                                width: '1px',
                                height: '100%',
                                bgcolor: '#cbd5e1',
                                transition: 'background-color 0.15s ease, width 0.15s ease',
                              },
                              '&:hover::after': {
                                width: '2px',
                                bgcolor: '#1976D2',
                              },
                            }}
                          />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {visibleOrders.map((order) => (
                  <TableRow
                    key={order.id}
                    hover
                    sx={{ cursor: 'pointer' }}
                    onClick={() => setSelectedOrderId(order.id)}
                  >
                    {activeColumns.map((col) => {
                      switch (col.id) {
                        case 'orderId':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" fontWeight={700} noWrap>
                                {order.id}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap display="block">
                                {order.time}
                              </Typography>
                            </TableCell>
                          );
                        case 'customer':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" fontWeight={600} noWrap>
                                {order.person.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap display="block">
                                {order.person.phone || 'No mobile'}
                              </Typography>
                            </TableCell>
                          );
                        case 'customerType':
                          return (
                            <TableCell key={col.id}>
                              <Chip
                                label={order.customerType ?? order.person.customerType ?? 'Walk-in'}
                                size="small"
                                variant="outlined"
                              />
                            </TableCell>
                          );
                        case 'address':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {order.selectedAddressText || order.person.address || 'Counter Walk-In'}
                              </Typography>
                            </TableCell>
                          );
                        case 'services':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" noWrap>
                                {order.cart.map((l) => `${l.name} × ${l.qty}`).join(', ')}
                              </Typography>
                            </TableCell>
                          );
                        case 'status': {
                          const pending = countPendingGarments(getOrderGarments(order));
                          return (
                            <TableCell key={col.id}>
                              <Stack spacing={0.5} alignItems="flex-start">
                                <Chip
                                  label={order.status}
                                  size="small"
                                  color={
                                    order.status === 'Cancelled'
                                      ? 'error'
                                      : order.status === 'Collected / Delivered'
                                        ? 'success'
                                        : order.status === 'Yet to Update'
                                          ? 'warning'
                                          : 'primary'
                                  }
                                  variant="outlined"
                                />
                                {pending > 0 && order.status !== 'Cancelled' && (
                                  <Typography variant="caption" color="warning.main" sx={{ fontSize: '0.68rem' }}>
                                    {pending} garment(s) pending
                                  </Typography>
                                )}
                              </Stack>
                            </TableCell>
                          );
                        }
                        case 'payment':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" fontWeight={700} noWrap>
                                {formatMoney(order.due, currencySymbol)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap display="block">
                                {order.payment} · {order.method}
                              </Typography>
                            </TableCell>
                          );
                        case 'driver':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {order.assignedDriver || 'Unassigned'}
                              </Typography>
                            </TableCell>
                          );
                        case 'dueDate':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {order.delivery || '—'}
                              </Typography>
                            </TableCell>
                          );
                        case 'notes':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {order.notes || '—'}
                              </Typography>
                            </TableCell>
                          );
                        case 'actions':
                          return (
                            <TableCell
                              key={col.id}
                              onClick={(e) => e.stopPropagation()}
                              sx={{ whiteSpace: 'nowrap', px: 1.25 }}
                            >
                              <Stack direction="row" spacing={0.75} alignItems="center">
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<EditOutlinedIcon sx={{ fontSize: 14 }} />}
                                  onClick={() => setEditingOrder(order)}
                                  sx={{
                                    minWidth: 'auto',
                                    px: 1,
                                    py: 0.35,
                                    fontSize: '0.75rem',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="error"
                                  startIcon={<DeleteOutlinedIcon sx={{ fontSize: 14 }} />}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Delete order ${order.id} from local counter list?`
                                      )
                                    ) {
                                      store.deleteOrder(order.id);
                                    }
                                  }}
                                  sx={{
                                    minWidth: 'auto',
                                    px: 1,
                                    py: 0.35,
                                    fontSize: '0.75rem',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  Delete
                                </Button>
                              </Stack>
                            </TableCell>
                          );
                      }
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <Popover
        open={Boolean(columnsAnchorEl)}
        anchorEl={columnsAnchorEl}
        onClose={() => setColumnsAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              mt: 1,
              width: 360,
              maxWidth: 'calc(100vw - 24px)',
              borderRadius: 2.5,
              border: '1px solid #e2e8f0',
              boxShadow: '0 10px 30px rgba(15, 23, 42, 0.12)',
              overflow: 'hidden',
            },
          },
        }}
      >
        <Box
          sx={{
            px: 2,
            py: 1.5,
            bgcolor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ lineHeight: 1.3 }}>
              Manage Columns
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              Choose which columns to display
            </Typography>
          </Box>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ flexShrink: 0 }}>
            <Chip
              label={`${draftColumns.length}/${ALL_COLUMNS.length}`}
              size="small"
              color="primary"
              sx={{ height: 24, fontWeight: 700, fontSize: '0.72rem' }}
            />
            <Button
              size="small"
              variant="outlined"
              onClick={() => setDraftColumns(ALL_COLUMNS.map((c) => c.id))}
              sx={{
                height: 26,
                minWidth: 0,
                px: 1.25,
                fontSize: '0.74rem',
                fontWeight: 600,
                borderRadius: 1.5,
              }}
            >
              All
            </Button>
          </Stack>
        </Box>

        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography
            variant="caption"
            fontWeight={700}
            color="text.secondary"
            sx={{ display: 'block', mb: 1, letterSpacing: '0.06em', fontSize: '0.68rem' }}
          >
            TABLE COLUMNS
          </Typography>
          <Stack
            spacing={0.75}
            className="orders-new-scroll"
            sx={{
              maxHeight: 280,
              overflowY: 'auto',
              pr: 0.5,
              scrollbarWidth: 'thin',
              scrollbarColor: '#cbd5e1 transparent',
              '&::-webkit-scrollbar': { width: 5 },
              '&::-webkit-scrollbar-track': { bgcolor: 'transparent' },
              '&::-webkit-scrollbar-thumb': {
                bgcolor: '#cbd5e1',
                borderRadius: 99,
                '&:hover': { bgcolor: '#94a3b8' },
              },
            }}
          >
            {ALL_COLUMNS.map((col) => {
              const checked = draftColumns.includes(col.id);
              return (
                <Box
                  key={col.id}
                  sx={{
                    px: 1.25,
                    py: 0.5,
                    borderRadius: 1.75,
                    border: '1px solid #e2e8f0',
                    bgcolor: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    '&:hover': { bgcolor: '#f8fafc', borderColor: '#cbd5e1' },
                  }}
                >
                  <Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0 }}>
                    <Checkbox
                      size="small"
                      checked={checked}
                      disabled={col.required}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setDraftColumns((prev) => [...prev, col.id]);
                        } else {
                          setDraftColumns((prev) => prev.filter((id) => id !== col.id));
                        }
                      }}
                    />
                    <Typography variant="body2" fontWeight={600} noWrap>
                      {col.label}
                    </Typography>
                  </Stack>
                  {col.required ? (
                    <Chip
                      icon={<LockOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                      label="Required"
                      size="small"
                      variant="outlined"
                      sx={{
                        height: 22,
                        fontSize: '0.7rem',
                        color: 'text.secondary',
                        borderColor: '#cbd5e1',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <Chip
                      label={col.defaultVisible ? 'Default' : 'Optional'}
                      size="small"
                      variant="outlined"
                      sx={{
                        height: 22,
                        fontSize: '0.7rem',
                        color: 'text.secondary',
                        borderColor: '#e2e8f0',
                        flexShrink: 0,
                      }}
                    />
                  )}
                </Box>
              );
            })}
          </Stack>
        </Box>

        <Box
          sx={{
            px: 2,
            py: 1.25,
            bgcolor: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Button
            size="small"
            variant="outlined"
            startIcon={<RestartAltIcon fontSize="small" />}
            onClick={() => setDraftColumns(DEFAULT_VISIBLE)}
            sx={{ height: 34, px: 1.5, fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            Reset
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<CheckIcon fontSize="small" />}
            onClick={() => {
              setVisibleColumns(draftColumns);
              setColumnsAnchorEl(null);
            }}
            sx={{
              flex: 1,
              height: 34,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              bgcolor: '#1565C0',
            }}
          >
            Apply Columns
          </Button>
        </Box>
      </Popover>

      <Popover
        open={Boolean(filterAnchor)}
        anchorEl={filterAnchor?.el}
        onClose={() => setFilterAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        {filterAnchor && (
          <Box sx={{ p: 1.5, width: 230 }}>
            <Typography variant="caption" fontWeight={700} sx={{ display: 'block', mb: 1 }}>
              Filter {ALL_COLUMNS.find((c) => c.id === filterAnchor.colId)?.label}
            </Typography>
            <TextField
              size="small"
              fullWidth
              autoFocus
              placeholder="Type to filter..."
              value={columnFilters[filterAnchor.colId] ?? ''}
              onChange={(e) =>
                setColumnFilters((prev) => ({
                  ...prev,
                  [filterAnchor.colId]: e.target.value,
                }))
              }
            />
            <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
              <Button
                size="small"
                onClick={() =>
                  setColumnFilters((prev) => {
                    const next = { ...prev };
                    delete next[filterAnchor.colId];
                    return next;
                  })
                }
              >
                Clear
              </Button>
              <Button size="small" variant="contained" onClick={() => setFilterAnchor(null)}>
                Done
              </Button>
            </Stack>
          </Box>
        )}
      </Popover>

      <OrderDetailsDialog
        open={Boolean(selectedOrder)}
        title="Order details"
        order={selectedOrder}
        currencySymbol={currencySymbol}
        onClose={() => setSelectedOrderId(null)}
        onUpdateOrder={store.updateOrder}
      />

      <EditOrderDialog
        open={Boolean(editingOrder)}
        order={editingOrder}
        onClose={() => setEditingOrder(null)}
        onSave={store.updateOrder}
      />
    </Box>
  );
};
