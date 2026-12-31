import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Chip,
  Drawer,
  IconButton,
  InputAdornment,
  MenuItem,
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
  TablePagination,
  Tooltip,
  Typography,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import CurrencyRupeeIcon from '@mui/icons-material/CurrencyRupee';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import HistoryIcon from '@mui/icons-material/History';
import PaymentOutlinedIcon from '@mui/icons-material/PaymentOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import PrintIcon from '@mui/icons-material/Print';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { EditOrderDialog, OrderDetailsDialog } from './OrdersNewDialogs';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import { ORDER_STATUSES, type OrderStatus, type PosOrder } from '../types/orderTypes';
import { canTransitionToStatus, countPendingGarments, getOrderGarments } from '../utils/laundryWorkflow';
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
  { id: 'status', label: 'Status', defaultVisible: true, defaultWidth: 190, filterable: true },
  { id: 'payment', label: 'Payment', defaultVisible: true, defaultWidth: 120, filterable: true },
  { id: 'driver', label: 'Driver', defaultVisible: true, defaultWidth: 120, filterable: true },
  { id: 'dueDate', label: 'Due Date', defaultVisible: false, defaultWidth: 110, filterable: true },
  { id: 'notes', label: 'Comments', defaultVisible: true, defaultWidth: 150, filterable: true },
  { id: 'actions', label: 'Actions', required: true, defaultVisible: true, defaultWidth: 130, filterable: false },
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
  const [paymentFilter, setPaymentFilter] = useState<'All' | 'Paid' | 'Unpaid'>('All');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<PosOrder | null>(null);
  const [activityOrderId, setActivityOrderId] = useState<string | null>(null);
  const [activityTab, setActivityTab] = useState<'details' | 'history' | 'payment'>('history');
  const [expandedHistoryKeys, setExpandedHistoryKeys] = useState<Record<string, boolean>>({});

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
      if (paymentFilter !== 'All' && order.payment !== paymentFilter) return false;

      for (const [colKey, filterVal] of Object.entries(columnFilters)) {
        const needle = (filterVal ?? '').trim().toLowerCase();
        if (!needle) continue;
        const hay = getCellSearchText(order, colKey as ColumnId).toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [columnFilters, dateFilter, paymentFilter, searchQuery, store.orders]);

  const visibleOrders = useMemo(
    () =>
      matchingOrders.filter(
        (order) => statusFilter === 'All' || order.status === statusFilter
      ),
    [matchingOrders, statusFilter]
  );

  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const isOpen = (o: PosOrder): boolean => o.status !== 'Cancelled' && o.status !== 'Collected / Delivered';
  const isOverdue = (o: PosOrder): boolean =>
    isOpen(o) && /^\d{4}-\d{2}-\d{2}/.test(o.delivery ?? '') && (o.delivery ?? '').slice(0, 10) < today;
  const unpaidTotal = store.orders
    .filter((o) => o.status !== 'Cancelled' && o.payment !== 'Paid')
    .reduce((sum, o) => sum + Number(o.due || 0), 0);
  const summaryCards = [
    { label: 'Today orders', value: String(store.orders.filter((o) => o.day === today).length), color: 'primary.main' },
    { label: 'Pending orders', value: String(store.orders.filter(isOpen).length), color: 'warning.main' },
    { label: 'Overdue', value: String(store.orders.filter(isOverdue).length), color: 'error.main' },
    { label: 'Unpaid amount', value: formatMoney(unpaidTotal, currencySymbol), color: 'error.main' },
  ];

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  useEffect(() => {
    setPage(0);
  }, [searchQuery, statusFilter, dateFilter, paymentFilter, columnFilters]);
  const safePage = Math.min(page, Math.max(0, Math.ceil(visibleOrders.length / rowsPerPage) - 1));
  const pagedOrders = visibleOrders.slice(safePage * rowsPerPage, (safePage + 1) * rowsPerPage);

  const selectedOrder = useMemo(
    () => store.orders.find((o) => o.id === selectedOrderId) ?? null,
    [selectedOrderId, store.orders]
  );
  const activityOrder = useMemo(
    () => store.orders.find((o) => o.id === activityOrderId) ?? null,
    [activityOrderId, store.orders]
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
      const nextWidth = Math.max(70, Math.min(520, initialWidth + (moveEvent.clientX - startX)));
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
      <Box sx={{ display: 'flex', flexWrap: { xs: 'wrap', lg: 'nowrap' }, alignItems: 'center', gap: 1.5, mb: 2 }}>
        {summaryCards.map((card) => (
          <Paper key={card.label} variant="outlined" sx={{ px: 1.5, py: 0.75, borderRadius: 2, flex: '1 1 110px', minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontWeight: 700 }}>{card.label}</Typography>
            <Typography variant="h6" noWrap sx={{ fontWeight: 800, color: card.color, lineHeight: 1.2 }}>{card.value}</Typography>
          </Paper>
        ))}
        <TextField
          size="small"
          placeholder="Search order ID, name, mobile, driver"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          sx={{ flex: '2 1 240px' }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: searchQuery ? (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={() => setSearchQuery('')}>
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
          onClick={() => {
            store.clearCartAndCustomer();
            store.clearLoadedOrderMeta();
            store.setActiveScreen('new-order');
          }}
          sx={{ height: 40, flexShrink: 0, whiteSpace: 'nowrap' }}
        >
          Create order
        </Button>
      </Box>

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Box sx={{ mb: 2, display: 'flex', flexWrap: { xs: 'wrap', md: 'nowrap' }, alignItems: 'center', gap: 1 }}>
          <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | OrderStatus)} sx={{ width: 220 }}>
            {(['All', ...ORDER_STATUSES] as const).map((status) => (
              <MenuItem key={status} value={status}>
                {status} ({matchingOrders.filter((o) => status === 'All' || o.status === status).length})
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Payment" value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value as 'All' | 'Paid' | 'Unpaid')} sx={{ width: 150 }}>
            <MenuItem value="All">All</MenuItem>
            <MenuItem value="Unpaid">Unpaid</MenuItem>
            <MenuItem value="Paid">Paid</MenuItem>
          </TextField>
          <TextField type="date" size="small" aria-label="Order date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} sx={{ width: 170 }} />
          {(statusFilter !== 'All' ||
            paymentFilter !== 'All' ||
            dateFilter !== '' ||
            searchQuery.trim() !== '' ||
            activeFilterCount > 0) && (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<CloseIcon fontSize="small" />}
              onClick={() => {
                setStatusFilter('All');
                setPaymentFilter('All');
                setDateFilter('');
                setSearchQuery('');
                setColumnFilters({});
                setPage(0);
              }}
              sx={{ height: 40, px: 1.5, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              Clear
            </Button>
          )}
          <Box sx={{ ml: 'auto', display: 'flex', gap: 1, flexShrink: 0 }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<ViewColumnIcon fontSize="small" />}
              onClick={(e) => {
                setDraftColumns(visibleColumns);
                setColumnsAnchorEl(e.currentTarget);
              }}
              sx={{ height: 40, px: 1.75, fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              Columns ({visibleColumns.length})
            </Button>
            <Button size="small" variant="outlined" startIcon={<DownloadIcon fontSize="small" />} onClick={handleExportCsv} disabled={visibleOrders.length === 0} sx={{ height: 40, px: 1.75, fontWeight: 600 }}>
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
              sx={{
                tableLayout: 'fixed',
                width: activeColumns.reduce((sum, c) => sum + (columnWidths[c.id] ?? c.defaultWidth), 0),
                minWidth: '100%',
              }}
            >
              <TableHead>
                <TableRow sx={{ bgcolor: '#f5f9ff', height: 46 }}>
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
                            variant="body2"
                            fontWeight={700}
                            noWrap
                            sx={{ fontSize: '0.84rem', color: '#1e293b', letterSpacing: 0.1 }}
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
                              e.stopPropagation();
                              startResizeColumn(col.id, e.clientX);
                            }}
                            title="Drag to resize column"
                            sx={{
                              position: 'absolute',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              right: -5,
                              width: 12,
                              height: 24,
                              zIndex: 2,
                              cursor: 'col-resize',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              '&::after': {
                                content: '""',
                                display: 'block',
                                width: '2px',
                                height: '100%',
                                borderRadius: 1,
                                bgcolor: '#cbd5e1',
                                transition: 'background-color 0.15s ease, width 0.15s ease',
                              },
                              '&:hover::after': {
                                width: '3px',
                                bgcolor: '#2563EB',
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
                {pagedOrders.map((order) => (
                  <TableRow
                    key={order.id}
                    hover
                    sx={{ cursor: 'pointer', bgcolor: isOverdue(order) ? '#fef2f2' : undefined }}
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
                                <Box component="span" sx={{ display: 'block' }}>{order.time.replace(/[,\s]*\d{1,2}:\d{2}.*$/, '')}</Box>
                                <Box component="span" sx={{ display: 'block' }}>{order.time.match(/\d{1,2}:\d{2}.*$/)?.[0]}</Box>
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
                          const historyList = order.statusHistory ?? [];
                          const latestUpdate = historyList.length > 1 ? historyList[historyList.length - 1] : null;
                          const statusStyle =
                            order.status === 'Cancelled'
                              ? { bg: '#fee2e2', color: '#b91c1c', dot: '#ef4444', label: 'Cancelled' }
                              : order.status === 'Yet to Update'
                              ? {
                                  bg: '#fef3c7',
                                  color: '#b45309',
                                  dot: '#d97706',
                                  label: pending > 0 ? `${pending} Garment${pending === 1 ? '' : 's'} Pending` : 'Yet to Update',
                                }
                              : order.status === 'Orders Processing'
                              ? { bg: '#ffedd5', color: '#c2410c', dot: '#f97316', label: order.status }
                              : order.status === 'Laundry Completed' ||
                                order.status === 'Ready for Collection' ||
                                order.status === 'Collected / Delivered'
                              ? { bg: '#dcfce7', color: '#166534', dot: '#16a34a', label: order.status }
                              : { bg: '#eff6ff', color: '#1d4ed8', dot: '#2563eb', label: order.status };

                          return (
                            <TableCell key={col.id}>
                              <Chip
                                size="small"
                                icon={
                                  <Box
                                    component="span"
                                    sx={{
                                      width: 7,
                                      height: 7,
                                      borderRadius: '50%',
                                      bgcolor: statusStyle.dot,
                                      ml: '8px !important',
                                      mr: '-2px !important',
                                      flexShrink: 0,
                                    }}
                                  />
                                }
                                label={statusStyle.label}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActivityTab('history');
                                  setActivityOrderId(order.id);
                                }}
                                sx={{
                                  height: 24,
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  bgcolor: statusStyle.bg,
                                  color: statusStyle.color,
                                  borderRadius: 99,
                                  cursor: 'pointer',
                                  '&:hover': { filter: 'brightness(0.96)' },
                                }}
                              />
                              {( (pending > 0 && order.status !== 'Yet to Update' && order.status !== 'Cancelled') || latestUpdate ) && (
                                <Stack direction="row" spacing={0.5} sx={{ mt: 0.4, alignItems: 'center', flexWrap: 'nowrap' }}>
                                  {pending > 0 && order.status !== 'Yet to Update' && order.status !== 'Cancelled' && (
                                    <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.68rem' }}>
                                      {pending} pending
                                    </Typography>
                                  )}
                                  {latestUpdate && (
                                    <Typography
                                      component="button"
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActivityTab('history');
                                        setActivityOrderId(order.id);
                                      }}
                                      sx={{
                                        border: 'none',
                                        background: 'transparent',
                                        p: 0,
                                        cursor: 'pointer',
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        color: '#1d4ed8',
                                        whiteSpace: 'nowrap',
                                        '&:hover': { textDecoration: 'underline' },
                                      }}
                                    >
                                      {pending > 0 && order.status !== 'Yet to Update' && order.status !== 'Cancelled' ? '· ' : ''}
                                      History ({historyList.length})
                                    </Typography>
                                  )}
                                </Stack>
                              )}
                            </TableCell>
                          );
                        }
                        case 'payment':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                                {formatMoney(order.due, currencySymbol)}
                              </Typography>
                              <Chip
                                size="small"
                                color={order.payment === 'Paid' ? 'success' : 'error'}
                                label={`${order.payment} ${'\u00B7'} ${order.method}`}
                                sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                              />
                            </TableCell>
                          );
                        case 'driver':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" color="text.secondary" >
                                {order.assignedDriver || 'Unassigned'}
                              </Typography>
                            </TableCell>
                          );
                        case 'dueDate':
                          return (
                            <TableCell key={col.id}>
                              <Typography variant="body2" color="text.secondary" noWrap>
                                {order.delivery || '—'}
                                {isOverdue(order) && <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}> (Overdue)</Box>}
                              </Typography>
                            </TableCell>
                          );
                        case 'notes':
                          return (
                            <TableCell key={col.id}>
                              <Tooltip title={order.notes || ''} disableHoverListener={!order.notes}>
                                <Typography variant="body2" color="text.secondary" noWrap>
                                  {order.notes || '—'}
                                </Typography>
                              </Tooltip>
                            </TableCell>
                          );
                        case 'actions':
                          return (
                            <TableCell
                              key={col.id}
                              onClick={(e) => e.stopPropagation()}
                              sx={{ whiteSpace: 'nowrap', px: 1.25 }}
                            >
                              <Stack direction="row" spacing={0.5}>
                                <Tooltip title="Open in New Order POS">
                                  <IconButton
                                    size="small"
                                    color="info"
                                    aria-label={`Open ${order.id} in New Order POS`}
                                    onClick={() => store.loadOrderIntoPos(order)}
                                  >
                                    <OpenInNewIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="View">
                                  <IconButton size="small" aria-label={`View ${order.id}`} onClick={() => setSelectedOrderId(order.id)}>
                                    <VisibilityOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Edit">
                                  <IconButton size="small" color="primary" aria-label={`Edit ${order.id}`} onClick={() => setEditingOrder(order)}>
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Delete">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    aria-label={`Delete ${order.id}`}
                                    onClick={() => {
                                      if (window.confirm(`Delete order ${order.id} from local counter list?`)) {
                                        store.deleteOrder(order.id);
                                      }
                                    }}
                                  >
                                    <DeleteOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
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
        <TablePagination
          component="div"
          count={visibleOrders.length}
          page={safePage}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[10, 25, 50]}
          onPageChange={(_, next) => setPage(next)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
        />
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
        onEdit={() => {
          setEditingOrder(selectedOrder);
          setSelectedOrderId(null);
        }}
      />

      <EditOrderDialog
        open={Boolean(editingOrder)}
        order={editingOrder}
        rateBook={store.rateBook}
        onClose={() => setEditingOrder(null)}
        onSave={store.updateOrder}
      />

      <Drawer
        anchor="right"
        open={Boolean(activityOrder)}
        onClose={() => setActivityOrderId(null)}
        slotProps={{
          paper: {
            sx: {
              width: { xs: '100%', sm: 440 },
              bgcolor: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
            },
          },
        }}
      >
        {activityOrder && (() => {
          const historyEntries = activityOrder.statusHistory?.length
            ? activityOrder.statusHistory
            : [{ status: activityOrder.status, at: activityOrder.time, note: `New order placed (${activityOrder.customerType || 'Walk-in'})` }];
          const latestAt = historyEntries[historyEntries.length - 1]?.at || activityOrder.time;
          const totalGarments = activityOrder.cart.reduce((sum, c) => sum + (c.w ? 1 : c.qty), 0);
          const initials = (activityOrder.person.name || 'W')
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w.charAt(0).toUpperCase())
            .join('') || 'W';

          return (
            <>
              {/* Sticky Header */}
              <Box sx={{ px: 2.25, pt: 2, pb: 1.5, bgcolor: '#ffffff', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
                <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5 }}>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <CheckCircleIcon sx={{ color: '#2563EB', fontSize: 30, flexShrink: 0 }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                          Order #{activityOrder.id}
                        </Typography>
                        <Chip
                          size="small"
                          label={`• ${activityOrder.status}`}
                          sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#eff6ff', color: '#1d4ed8' }}
                        />
                      </Stack>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.35, flexWrap: 'wrap' }}>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, fontSize: '0.72rem' }}>
                          <AccessTimeIcon sx={{ fontSize: 13 }} />
                          {latestAt}
                        </Typography>
                      </Stack>
                    </Box>
                  </Stack>
                  <IconButton size="small" aria-label="Close side panel" onClick={() => setActivityOrderId(null)}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </Box>

              {/* Tabs */}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', bgcolor: '#ffffff', borderBottom: '1px solid #e2e8f0', px: 1.5, flexShrink: 0 }}>
                {[
                  { id: 'details' as const, label: 'Details', icon: <DescriptionOutlinedIcon sx={{ fontSize: 16 }} /> },
                  {
                    id: 'history' as const,
                    label: 'History',
                    count: historyEntries.length,
                    icon: <HistoryIcon sx={{ fontSize: 16 }} />,
                  },
                  { id: 'payment' as const, label: 'Payment', icon: <PaymentOutlinedIcon sx={{ fontSize: 16 }} /> },
                ].map((t) => {
                  const active = activityTab === t.id;
                  return (
                    <Button
                      key={t.id}
                      onClick={() => setActivityTab(t.id)}
                      startIcon={t.icon}
                      sx={{
                        textTransform: 'none',
                        fontWeight: active ? 700 : 600,
                        fontSize: '0.8rem',
                        color: active ? '#1d4ed8' : '#64748b',
                        borderBottom: active ? '2px solid #1d4ed8' : '2px solid transparent',
                        borderRadius: 0,
                        py: 1.15,
                        gap: 0.5,
                      }}
                    >
                      <span>{t.label}</span>
                      {'count' in t && t.count !== undefined && (
                        <Box
                          component="span"
                          sx={{
                            px: 0.7,
                            py: 0.05,
                            borderRadius: 99,
                            bgcolor: active ? '#dbeafe' : '#f1f5f9',
                            color: active ? '#1d4ed8' : '#475569',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            lineHeight: 1.35,
                          }}
                        >
                          {t.count}
                        </Box>
                      )}
                    </Button>
                  );
                })}
              </Box>

              {/* Scrollable Content */}
              <Box
                sx={{
                  p: 2,
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'scroll',
                  scrollbarWidth: 'thin',
                  scrollbarColor: '#94a3b8 #f1f5f9',
                  '&::-webkit-scrollbar': { width: 8 },
                  '&::-webkit-scrollbar-track': { bgcolor: '#f1f5f9', borderRadius: 4 },
                  '&::-webkit-scrollbar-thumb': { bgcolor: '#94a3b8', borderRadius: 4 },
                  '&::-webkit-scrollbar-thumb:hover': { bgcolor: '#64748b' },
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                }}
              >
                {activityTab === 'details' && (
                  <>
                    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#ffffff', borderColor: '#e2e8f0' }}>
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1.25 }}>
                        <Box
                          sx={{
                            width: 38,
                            height: 38,
                            borderRadius: '50%',
                            bgcolor: '#eff6ff',
                            color: '#1d4ed8',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            flexShrink: 0,
                          }}
                        >
                          {initials}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                            {activityOrder.person.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {activityOrder.person.phone || 'No mobile'}
                          </Typography>
                        </Box>
                      </Stack>
                      <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', useFlexGap: true }}>
                        <Chip
                          size="small"
                          label={activityOrder.customerType || 'Walk-in'}
                          variant="outlined"
                          sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600, bgcolor: '#f8fafc', borderColor: '#e2e8f0' }}
                        />
                        <Chip
                          size="small"
                          label={activityOrder.selectedAddressText || 'Counter Walk-In'}
                          variant="outlined"
                          sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600, bgcolor: '#f8fafc', borderColor: '#e2e8f0' }}
                        />
                      </Stack>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#ffffff', borderColor: '#e2e8f0' }}>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                          Items ({activityOrder.cart.length})
                        </Typography>
                        <Chip
                          size="small"
                          label={`${totalGarments} Garment${totalGarments === 1 ? '' : 's'}`}
                          sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#f1f5f9', color: '#475569' }}
                        />
                      </Stack>
                      <Stack spacing={0.75}>
                        {activityOrder.cart.map((c, idx) => (
                          <Box
                            key={`${c.name}-${idx}`}
                            sx={{
                              py: 0.75,
                              borderTop: idx === 0 ? 'none' : '1px solid #f1f5f9',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 1,
                            }}
                          >
                            <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: '#0f172a', flex: 1, minWidth: 0 }}>
                              {c.name}
                            </Typography>
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                                {c.w ? `${c.w}` : `${c.qty} pc`}
                              </Typography>
                              <Chip
                                size="small"
                                label={getServiceTitle(c.s)}
                                variant="outlined"
                                sx={{ height: 22, fontSize: '0.68rem', fontWeight: 600, bgcolor: '#f8fafc', borderColor: '#e2e8f0' }}
                              />
                            </Stack>
                          </Box>
                        ))}
                      </Stack>
                    </Paper>

                    {activityOrder.notes && (
                      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#ffffff', borderColor: '#e2e8f0' }}>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: '#334155' }}>
                          Notes: {activityOrder.notes}
                        </Typography>
                      </Paper>
                    )}
                  </>
                )}

                {activityTab === 'history' && (
                  <>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                        Activity History
                      </Typography>
                      <Chip
                        size="small"
                        label={`${historyEntries.length} event${historyEntries.length === 1 ? '' : 's'}`}
                        sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#f1f5f9', color: '#475569' }}
                      />
                    </Stack>

                    <Stack spacing={1.5}>
                      {[...historyEntries].reverse().map((entry, idx, arr) => {
                        const isServiceUpdate = entry.note?.startsWith('Service Updated');
                        const isMoved = entry.note?.startsWith('Moved to');
                        const title = isServiceUpdate
                          ? 'Service Updated'
                          : isMoved
                          ? entry.status
                          : 'Order Received';
                        const detail = isServiceUpdate
                          ? entry.note?.replace(/^Service Updated\s*·\s*/, '')
                          : entry.note || entry.status;
                        return (
                          <Box key={`${entry.at}-${idx}`} sx={{ display: 'flex', gap: 1.25 }}>
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 0.4 }}>
                              <Box
                                sx={{
                                  width: 24,
                                  height: 24,
                                  borderRadius: '50%',
                                  bgcolor: isServiceUpdate ? '#fef3c7' : '#dcfce7',
                                  color: isServiceUpdate ? '#d97706' : '#16a34a',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                {isServiceUpdate ? <AutorenewIcon sx={{ fontSize: 14 }} /> : <CheckIcon sx={{ fontSize: 14 }} />}
                              </Box>
                              {idx < arr.length - 1 && (
                                <Box sx={{ width: 2, flex: 1, minHeight: 20, bgcolor: '#e2e8f0', mt: 0.5 }} />
                              )}
                            </Box>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 0.75 }}>
                                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                                  <Typography variant="body2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                                    {title}
                                  </Typography>
                                  {isServiceUpdate && (
                                    <Chip
                                      size="small"
                                      label={`${activityOrder.cart.length} items`}
                                      sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700, bgcolor: '#fef3c7', color: '#b45309' }}
                                    />
                                  )}
                                </Stack>
                                {isServiceUpdate && (
                                  <Button
                                    size="small"
                                    onClick={() => {
                                      const key = `${activityOrder.id}-${entry.at}-${idx}`;
                                      setExpandedHistoryKeys((prev) => ({ ...prev, [key]: !prev[key] }));
                                    }}
                                    sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', minWidth: 0, px: 0.75, py: 0.15 }}
                                  >
                                    {expandedHistoryKeys[`${activityOrder.id}-${entry.at}-${idx}`] ? 'Hide ▲' : 'Expand ▼'}
                                  </Button>
                                )}
                              </Stack>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                                {entry.at}
                              </Typography>

                              {isServiceUpdate ? (
                                expandedHistoryKeys[`${activityOrder.id}-${entry.at}-${idx}`] ? (
                                <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 2, bgcolor: '#ffffff', borderColor: '#e2e8f0' }}>
                                  <Stack spacing={0.6}>
                                    {activityOrder.cart.map((c, cIdx) => (
                                      <Box
                                        key={`${c.name}-${cIdx}`}
                                        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}
                                      >
                                        <Typography variant="caption" noWrap sx={{ fontWeight: 700, color: '#0f172a', flex: 1 }}>
                                          {c.name}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                                          {c.w ? c.w : `${c.qty} pc`}
                                        </Typography>
                                        <Chip
                                          size="small"
                                          label={getServiceTitle(c.s)}
                                          variant="outlined"
                                          sx={{ height: 18, fontSize: '0.62rem', bgcolor: '#f8fafc', borderColor: '#e2e8f0' }}
                                        />
                                        <Chip
                                          size="small"
                                          label="• Updated"
                                          sx={{ height: 18, fontSize: '0.62rem', fontWeight: 700, bgcolor: '#dcfce7', color: '#166534' }}
                                        />
                                      </Box>
                                    ))}
                                  </Stack>
                                  {detail && (
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, pt: 0.75, borderTop: '1px solid #f1f5f9', fontSize: '0.68rem' }}>
                                      Audit: {detail}
                                    </Typography>
                                  )}
                                </Paper>
                                ) : null
                              ) : (
                                detail && (
                                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                    {detail}
                                  </Typography>
                                )
                              )}
                            </Box>
                          </Box>
                        );
                      })}
                    </Stack>
                  </>
                )}

                {activityTab === 'payment' && (
                  <>
                    <Paper
                      variant="outlined"
                      sx={{
                        p: 1.75,
                        borderRadius: 2.5,
                        bgcolor: activityOrder.payment === 'Paid' ? '#f0fdf4' : '#fef2f2',
                        borderColor: activityOrder.payment === 'Paid' ? '#bbf7d0' : '#fecaca',
                      }}
                    >
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <Box>
                          <Chip
                            size="small"
                            label={`• ${activityOrder.payment} · ${activityOrder.method}`}
                            sx={{
                              height: 22,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              bgcolor: '#ffffff',
                              color: activityOrder.payment === 'Paid' ? '#166534' : '#b91c1c',
                              mb: 0.75,
                            }}
                          />
                          <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a' }}>
                            Total {activityOrder.payment === 'Paid' ? 'Paid' : 'Due'}: {formatMoney(activityOrder.due, currencySymbol)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Payment Method: {activityOrder.method}
                          </Typography>
                        </Box>
                        <Chip
                          size="small"
                          label={activityOrder.payment === 'Paid' ? 'Settled' : 'Due Today'}
                          sx={{
                            height: 22,
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            bgcolor: activityOrder.payment === 'Paid' ? '#dcfce7' : '#fee2e2',
                            color: activityOrder.payment === 'Paid' ? '#166534' : '#b91c1c',
                          }}
                        />
                      </Stack>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#ffffff', borderColor: '#e2e8f0', display: 'flex', flexDirection: 'column', gap: 0.85 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a', mb: 0.25 }}>
                        Bill Summary
                      </Typography>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">Subtotal ({totalGarments} garments)</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>{formatMoney(activityOrder.subtotal, currencySymbol)}</Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">Taxes (GST {activityOrder.gstPercent ?? 0}%)</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>{formatMoney(0, currencySymbol)}</Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">Discount</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: '#16a34a' }}>- {formatMoney(activityOrder.off, currencySymbol)}</Typography>
                      </Stack>
                      <Box sx={{ borderTop: '1px solid #f1f5f9', my: 0.25 }} />
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>Total Amount</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>{formatMoney(activityOrder.due, currencySymbol)}</Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">Amount Paid</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {activityOrder.payment === 'Paid' ? formatMoney(activityOrder.due, currencySymbol) : formatMoney(0, currencySymbol)}
                        </Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: activityOrder.payment === 'Paid' ? '#16a34a' : '#dc2626' }}>
                          Balance Due
                        </Typography>
                        <Typography variant="caption" sx={{ fontWeight: 800, color: activityOrder.payment === 'Paid' ? '#16a34a' : '#dc2626' }}>
                          {activityOrder.payment === 'Paid' ? formatMoney(0, currencySymbol) : formatMoney(activityOrder.due, currencySymbol)}
                        </Typography>
                      </Stack>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#ffffff', borderColor: '#e2e8f0', display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                        Payment Timeline
                      </Typography>
                      <Box>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: '#0f172a', display: 'block' }}>
                          {activityOrder.time} · Invoice Generated
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatMoney(activityOrder.due, currencySymbol)} {activityOrder.payment} · Billed by {activityOrder.assignedDriver || 'Counter Staff'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: '#0f172a', display: 'block' }}>
                          {activityOrder.time} · Order Tagged
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Garment Tag #{activityOrder.id}-G001 created
                        </Typography>
                      </Box>
                    </Paper>
                  </>
                )}
              </Box>

              {/* Sticky Footer */}
              <Box sx={{ p: 2, bgcolor: '#ffffff', borderTop: '1px solid #e2e8f0', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                {activityTab === 'payment' ? (
                  <>
                    {activityOrder.payment !== 'Paid' && (
                      <Button
                        fullWidth
                        variant="contained"
                        startIcon={<PaymentOutlinedIcon />}
                        onClick={() => store.updateOrder(activityOrder.id, { payment: 'Paid' })}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, bgcolor: '#2563EB', py: 1 }}
                      >
                        Collect Payment ({formatMoney(activityOrder.due, currencySymbol)})
                      </Button>
                    )}
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<PrintIcon fontSize="small" />}
                        onClick={() => {
                          setSelectedOrderId(activityOrder.id);
                          setActivityOrderId(null);
                        }}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, borderColor: '#cbd5e1', color: '#334155' }}
                      >
                        Print Receipt
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<WhatsAppIcon fontSize="small" sx={{ color: '#16a34a' }} />}
                        onClick={() => {
                          setSelectedOrderId(activityOrder.id);
                          setActivityOrderId(null);
                        }}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, borderColor: '#cbd5e1', color: '#334155' }}
                      >
                        Share Bill
                      </Button>
                    </Box>
                    <Button
                      size="small"
                      endIcon={<ArrowForwardIcon fontSize="small" />}
                      onClick={() => {
                        setSelectedOrderId(activityOrder.id);
                        setActivityOrderId(null);
                      }}
                      sx={{ textTransform: 'none', fontWeight: 700, color: '#334155' }}
                    >
                      Open Full Order Details
                    </Button>
                  </>
                ) : (
                  <>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                        Total: {formatMoney(activityOrder.due, currencySymbol)}
                      </Typography>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: activityOrder.payment === 'Paid' ? '#16a34a' : '#dc2626' }}>
                        • {activityOrder.payment} · {activityOrder.method}
                      </Typography>
                    </Stack>
                    <Button
                      fullWidth
                      variant="contained"
                      endIcon={<ArrowForwardIcon />}
                      onClick={() => {
                        setSelectedOrderId(activityOrder.id);
                        setActivityOrderId(null);
                      }}
                      sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, bgcolor: '#2563EB', py: 1 }}
                    >
                      Open Full Order Details
                    </Button>
                  </>
                )}
              </Box>
            </>
          );
        })()}
      </Drawer>
    </Box>
  );
};
