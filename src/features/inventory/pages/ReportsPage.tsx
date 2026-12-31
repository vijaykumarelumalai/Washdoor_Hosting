import React, { useMemo, useState } from 'react';
import { Box, MenuItem, Select, Stack, TextField } from '@mui/material';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import { formatMoney, getStockStatus } from '../utils/inventoryExport';

const REPORT_TYPES = [
  'Current Stock Report', 'Low Stock Report', 'Out-of-Stock Report', 'Stock Movement Report',
  'Purchase Report', 'Supplier-wise Purchase Report', 'Branch-wise Stock Report',
  'Stock Consumption Report', 'Damaged Stock Report', 'Inventory Valuation Report', 'Stock Audit Report',
] as const;

type ReportType = (typeof REPORT_TYPES)[number];

export const ReportsPage: React.FC = () => {
  const { items, movements, purchases, consumption, audits, selectedBranch, currencySymbol } = useInventory();
  const [reportType, setReportType] = useState<ReportType>('Current Stock Report');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { rows, columns } = useMemo(() => {
    const inBranch = (b?: string) => !selectedBranch || !b || b === selectedBranch;
    const inDateRange = (iso?: string) => {
      if (!iso) return true;
      if (fromDate && iso < fromDate) return false;
      if (toDate && iso > toDate) return false;
      return true;
    };

    const itemCols: InvTableColumn<Record<string, unknown>>[] = [
      { id: 'sku', label: 'SKU', render: (r) => String(r.sku) },
      { id: 'name', label: 'Item Name', render: (r) => <strong>{String(r.name)}</strong> },
      { id: 'category', label: 'Category', render: (r) => String(r.category) },
      { id: 'branch', label: 'Branch', render: (r) => String(r.branch) },
      { id: 'stock', label: 'Stock', render: (r) => `${r.stock} ${r.unit}` },
      { id: 'purchasePrice', label: 'Unit Cost', render: (r) => formatMoney(Number(r.purchasePrice), currencySymbol) },
      { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={getStockStatus({ stock: Number(r.stock), minLevel: Number(r.minLevel) })} /> },
    ];

    if (['Current Stock Report', 'Low Stock Report', 'Out-of-Stock Report', 'Branch-wise Stock Report'].includes(reportType)) {
      const data = items.filter((i) => {
        if (!inBranch(i.branch)) return false;
        if (reportType === 'Low Stock Report') return getStockStatus(i) === 'Low Stock';
        if (reportType === 'Out-of-Stock Report') return getStockStatus(i) === 'Out of Stock';
        return true;
      });
      return { rows: data as unknown as Record<string, unknown>[], columns: itemCols };
    }

    if (reportType === 'Inventory Valuation Report') {
      const data = items.filter((i) => inBranch(i.branch)).map((i) => ({ ...i, totalValue: i.stock * i.purchasePrice }));
      return { rows: data as unknown as Record<string, unknown>[], columns: [...itemCols, { id: 'totalValue', label: 'Total Value', render: (r) => <strong>{formatMoney(Number(r.totalValue), currencySymbol)}</strong> }] };
    }

    if (reportType === 'Stock Movement Report' || reportType === 'Damaged Stock Report') {
      const data = movements.filter((m) => inBranch(m.branch) && inDateRange(m.isoDate) && (reportType !== 'Damaged Stock Report' || m.type === 'Damaged Stock'));
      const movCols: InvTableColumn<Record<string, unknown>>[] = [
        { id: 'id', label: 'Ref', render: (r) => String(r.id) }, { id: 'itemName', label: 'Item', render: (r) => String(r.itemName) },
        { id: 'type', label: 'Type', render: (r) => <InventoryStatusBadge status={String(r.type)} /> }, { id: 'quantity', label: 'Qty', render: (r) => Number(r.quantity) },
        { id: 'branch', label: 'Branch', render: (r) => String(r.branch) }, { id: 'date', label: 'Date', render: (r) => String(r.date) }, { id: 'recordedBy', label: 'By', render: (r) => String(r.recordedBy) },
      ];
      return { rows: data as unknown as Record<string, unknown>[], columns: movCols };
    }

    if (reportType === 'Purchase Report' || reportType === 'Supplier-wise Purchase Report') {
      const data = purchases.filter((p) => inBranch(p.branch) && inDateRange(p.isoDate));
      const poCols: InvTableColumn<Record<string, unknown>>[] = [
        { id: 'id', label: 'PO Number', render: (r) => String(r.id) }, { id: 'supplier', label: 'Supplier', render: (r) => <strong>{String(r.supplier)}</strong> },
        { id: 'itemName', label: 'Item', render: (r) => String(r.itemName) }, { id: 'quantity', label: 'Ordered', render: (r) => Number(r.quantity) },
        { id: 'totalAmount', label: 'Amount', render: (r) => formatMoney(Number(r.totalAmount), currencySymbol) }, { id: 'branch', label: 'Branch', render: (r) => String(r.branch) },
        { id: 'date', label: 'Date', render: (r) => String(r.date) }, { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={String(r.status)} /> },
      ];
      return { rows: data as unknown as Record<string, unknown>[], columns: poCols };
    }

    if (reportType === 'Stock Consumption Report') {
      const data = consumption.filter((c) => inBranch(c.branch) && inDateRange(c.isoDate));
      const conCols: InvTableColumn<Record<string, unknown>>[] = [
        { id: 'id', label: 'Ref', render: (r) => String(r.id) }, { id: 'itemName', label: 'Item', render: (r) => String(r.itemName) },
        { id: 'department', label: 'Department', render: (r) => String(r.department) }, { id: 'quantity', label: 'Qty', render: (r) => Number(r.quantity) },
        { id: 'totalCost', label: 'Cost', render: (r) => formatMoney(Number(r.totalCost), currencySymbol) }, { id: 'branch', label: 'Branch', render: (r) => String(r.branch) }, { id: 'date', label: 'Date', render: (r) => String(r.date) },
      ];
      return { rows: data as unknown as Record<string, unknown>[], columns: conCols };
    }

    const auditData = audits.filter((a) => inBranch(a.branch) && inDateRange(a.isoDate));
    const auditCols: InvTableColumn<Record<string, unknown>>[] = [
      { id: 'id', label: 'Audit ID', render: (r) => String(r.id) }, { id: 'itemName', label: 'Item', render: (r) => String(r.itemName) },
      { id: 'systemQty', label: 'System Qty', render: (r) => Number(r.systemQty) }, { id: 'physicalQty', label: 'Physical Qty', render: (r) => Number(r.physicalQty) },
      { id: 'discrepancy', label: 'Discrepancy', render: (r) => Number(r.discrepancy) }, { id: 'branch', label: 'Branch', render: (r) => String(r.branch) },
      { id: 'status', label: 'Status', render: (r) => <InventoryStatusBadge status={String(r.status)} /> },
    ];
    return { rows: auditData as unknown as Record<string, unknown>[], columns: auditCols };
  }, [reportType, items, movements, purchases, consumption, audits, selectedBranch, fromDate, toDate, currencySymbol]);

  return (
    <Box>
      <InventoryDataTable
        rows={rows} columns={columns} getRowId={(r) => String(r.id)} exportFileName={reportType.toLowerCase().replaceAll(' ', '-')}
        toolbarFilters={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Select size="small" value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)} sx={{ minWidth: 230 }}>{REPORT_TYPES.map((rt) => <MenuItem key={rt} value={rt}>{rt}</MenuItem>)}</Select>
            <TextField type="date" size="small" label="From" value={fromDate} onChange={(e) => setFromDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="date" size="small" label="To" value={toDate} onChange={(e) => setToDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
        }
      />
    </Box>
  );
};
