import * as XLSX from 'xlsx';
import type { BatchStatus, InventoryItem, StockStatus } from '../types/inventory.types';

export const formatMoney = (amount: number | undefined | null, symbol = '₹'): string =>
  symbol + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const formatDisplayDate = (date: Date = new Date()): string =>
  date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export const getTodayIso = (): string => new Date().toISOString().split('T')[0];

export const getStockStatus = (item: Pick<InventoryItem, 'stock' | 'minLevel'>): StockStatus => {
  if (item.stock <= 0) return 'Out of Stock';
  if (item.stock <= item.minLevel) return 'Low Stock';
  return 'In Stock';
};

export const computeBatchStatus = (expiryDate: string, nearExpiryDays = 30, currentStatus?: BatchStatus): BatchStatus => {
  if (currentStatus === 'Written Off') return 'Written Off';
  const today = new Date('2026-12-31T00:00:00');
  const exp = new Date(expiryDate + 'T00:00:00');
  const diffDays = (exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return 'Expired';
  if (diffDays <= nearExpiryDays) return 'Near Expiry';
  return 'Active';
};

export interface ExportColumn<T> {
  key: string;
  label: string;
  accessor?: (row: T) => string | number;
}

export function exportToCsv<T extends Record<string, unknown>>(filename: string, columns: ExportColumn<T>[], rows: T[]): void {
  const header = columns.map((c) => `"${c.label.replaceAll('"', '""')}"`).join(',');
  const body = rows
    .map((row) =>
      columns
        .map((col) => {
          const raw = col.accessor ? col.accessor(row) : row[col.key];
          const str = raw === undefined || raw === null ? '' : String(raw);
          return `"${str.replaceAll('"', '""')}"`;
        })
        .join(',')
    )
    .join('\n');

  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportToExcel<T extends Record<string, unknown>>(filename: string, sheetName: string, columns: ExportColumn<T>[], rows: T[]): void {
  const data = rows.map((row) => {
    const out: Record<string, string | number> = {};
    for (const col of columns) {
      const val = col.accessor ? col.accessor(row) : row[col.key];
      out[col.label] = val === undefined || val === null ? '' : typeof val === 'number' ? val : String(val);
    }
    return out;
  });
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
