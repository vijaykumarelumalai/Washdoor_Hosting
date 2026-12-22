import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type { ExpenseReportSummaryDto } from '../../services/expenseApiService.ts';
import {
  computeExpenseStats,
  formatExpenseDate,
  formatInrMoney,
  type ApiExpenseRecord,
} from './expenseMappers.ts';

export interface ExpenseReportExportPayload {
  expenses: ApiExpenseRecord[];
  visibleHead: string[];
  filterRows: <T>(rows: readonly (readonly T[])[]) => T[][];
  from: string;
  to: string;
  storeLabel: string;
  serverSummary: ExpenseReportSummaryDto | null;
  resolveStoreName: (id: string | null | undefined, fallback: string) => string;
}

function sanitizePdfText(value: unknown): string {
  return String(value ?? '')
    .replace(/[—–]/g, '-')
    .replace(/₹/g, 'Rs. ');
}

function computeSheetCols(rows: (string | number)[][]): XLSX.ColInfo[] {
  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const cols: XLSX.ColInfo[] = [];
  for (let idx = 0; idx < maxCols; idx++) {
    const maxLen = Math.max(
      10,
      ...rows.map(r => String(r[idx] ?? '').length),
    );
    cols.push({ wch: Math.min(44, maxLen + 3) });
  }
  return cols;
}

export function buildExpenseReportTable(
  expenses: ApiExpenseRecord[],
  visibleHead: string[],
  filterRows: <T>(rows: readonly (readonly T[])[]) => T[][],
): { head: string[]; rows: (string | number)[][] } {
  const fullRows: (string | number)[][] = expenses.map(e => [
    formatExpenseDate(e.date),
    e.storeName,
    e.scope,
    e.categoryName,
    e.subcategoryName || '-',
    e.amount,
    e.paidVia,
    e.locked ? 'Locked' : e.status,
  ]);

  const head = visibleHead.map(h => (h === 'Amount' ? 'Amount (₹)' : h));
  const filteredRows = filterRows(fullRows);
  return { head, rows: filteredRows };
}

export function buildExpenseReportPdfRows(
  expenses: ApiExpenseRecord[],
  visibleHead: string[],
  filterRows: <T>(rows: readonly (readonly T[])[]) => T[][],
): { head: string[]; rows: (string | number)[][] } {
  const fullRows: (string | number)[][] = expenses.map(e => [
    formatExpenseDate(e.date),
    e.storeName,
    e.scope,
    e.categoryName,
    e.subcategoryName || '-',
    formatInrMoney(e.amount),
    e.paidVia,
    e.locked ? 'Locked' : e.status,
  ]);

  const head = visibleHead.map(h => (h === 'Amount' ? 'Amount (Rs.)' : h));
  const filteredRows = filterRows(fullRows);
  return { head, rows: filteredRows };
}

export function exportExpenseReportExcel(payload: ExpenseReportExportPayload): void {
  const { expenses, visibleHead, filterRows, from, to, storeLabel, serverSummary, resolveStoreName } = payload;
  const stats = computeExpenseStats(expenses);
  const { head, rows } = buildExpenseReportTable(expenses, visibleHead, filterRows);

  const wb = XLSX.utils.book_new();
  const detailSheetData: (string | number)[][] = [
    head,
    ...rows,
  ];
  if (rows.length > 0) {
    const amountColIdx = head.findIndex(h => h.startsWith('Amount'));
    const totalRow: (string | number)[] = head.map((_, idx) => {
      if (idx === 0) return 'Total';
      if (idx === amountColIdx) return stats.total;
      return '';
    });
    detailSheetData.push(totalRow);
  }
  const detailWs = XLSX.utils.aoa_to_sheet(detailSheetData);
  detailWs['!cols'] = computeSheetCols(detailSheetData);
  XLSX.utils.book_append_sheet(wb, detailWs, 'Expense Report');

  const summaryRows: (string | number)[][] = [
    ['Expense Report Summary'],
    ['Date Range', `${from || '-'} to ${to || '-'}`],
    ['Store / Consolidated', storeLabel],
    ['Generated', new Date().toLocaleString()],
    [],
    ['Metric', 'Count / Details', 'Amount (₹)'],
    ['Filtered Total', `${stats.count} entries`, stats.total],
    ['Cash Outflow', '', stats.cashOut],
    ['Bank / UPI Outflow', '', stats.bankOut],
    ['Operating Expenses', '', stats.operating],
    ['Capital Outflow', '', stats.capitalOut],
    ['Salary Advance', '', stats.salaryAdvance],
  ];

  if (serverSummary) {
    summaryRows.push(['Server Summary Total', 'Store + Date range', serverSummary.totalAmount]);
    if ((serverSummary.byCategory ?? []).length > 0) {
      summaryRows.push([], ['By Category', 'Entries', 'Amount (₹)']);
      serverSummary.byCategory.forEach(item => {
        summaryRows.push([item.label, item.count, item.amount]);
      });
    }
    if ((serverSummary.byPaymentMethod ?? []).length > 0) {
      summaryRows.push([], ['By Payment Method', 'Entries', 'Amount (₹)']);
      serverSummary.byPaymentMethod.forEach(item => {
        summaryRows.push([item.label, item.count, item.amount]);
      });
    }
    if ((serverSummary.byBranch ?? []).length > 0) {
      summaryRows.push([], ['By Store / Scope', 'Entries', 'Amount (₹)']);
      serverSummary.byBranch.forEach(item => {
        summaryRows.push([resolveStoreName(item.id, item.label), item.count, item.amount]);
      });
    }
  }

  const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
  summaryWs['!cols'] = computeSheetCols(summaryRows);
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

  XLSX.writeFile(wb, `expense_report_${from || 'all'}_${to || 'all'}.xlsx`);
}

export function exportExpenseReportPdf(payload: ExpenseReportExportPayload): void {
  const { expenses, visibleHead, filterRows, from, to, storeLabel, serverSummary } = payload;
  const stats = computeExpenseStats(expenses);
  const { head, rows } = buildExpenseReportPdfRows(expenses, visibleHead, filterRows);

  const doc = new jsPDF({
    orientation: head.length > 6 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const marginX = 36;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const tableW = pageW - marginX * 2;

  const colWeights = head.map((h, idx) => {
    const maxLen = Math.max(
      sanitizePdfText(h).length,
      ...rows.map(r => sanitizePdfText(r[idx]).length),
    );
    return Math.min(34, Math.max(9, maxLen + 2));
  });
  const totalWeight = colWeights.reduce((sum, w) => sum + w, 0) || 1;
  const colWidths = colWeights.map(w => (w / totalWeight) * tableW);

  const drawReportHeader = (includeKpis: boolean): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('Washdoor Expense Report', marginX, 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(
        `Period: ${from || '-'} to ${to || '-'}  |  Scope: ${storeLabel}  |  Generated: ${new Date().toLocaleString()}`,
      ),
      marginX,
      52,
    );
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.75);
    doc.line(marginX, 60, pageW - marginX, 60);

    if (!includeKpis) return 72;

    const kpiItems = [
      `Filtered Total: ${sanitizePdfText(formatInrMoney(stats.total))} (${stats.count} entries)`,
      `Cash Out: ${sanitizePdfText(formatInrMoney(stats.cashOut))}`,
      `Bank/UPI Out: ${sanitizePdfText(formatInrMoney(stats.bankOut))}`,
      `Operating: ${sanitizePdfText(formatInrMoney(stats.operating))}`,
      `Salary Advance: ${sanitizePdfText(formatInrMoney(stats.salaryAdvance))}`,
      ...(serverSummary ? [`Summary Total: ${sanitizePdfText(formatInrMoney(serverSummary.totalAmount))}`] : []),
    ];

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, 68, tableW, 24, 4, 4, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    const kpiText = doc.splitTextToSize(kpiItems.join('   |   '), tableW - 16) as string[];
    doc.text(kpiText[0] ?? '', marginX + 8, 83);
    return 102;
  };

  const drawTableRow = (cols: (string | number)[], yPos: number, isHead: boolean, rowIdx: number): number => {
    doc.setFont('helvetica', isHead ? 'bold' : 'normal');
    doc.setFontSize(isHead ? 8.5 : 8);
    const lineHeight = 10.5;
    const cellLines = cols.map((c, idx) => {
      const cellW = Math.max(24, (colWidths[idx] ?? 40) - 8);
      return doc.splitTextToSize(sanitizePdfText(c), cellW) as string[];
    });
    const maxLines = Math.max(1, ...cellLines.map(lines => lines.length));
    const rowH = maxLines * lineHeight + 10;

    if (isHead) {
      doc.setFillColor(238, 244, 255);
      doc.rect(marginX, yPos, tableW, rowH, 'F');
    } else if (rowIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, yPos, tableW, rowH, 'F');
    }

    doc.setDrawColor(isHead ? 148 : 226, isHead ? 163 : 232, isHead ? 184 : 240);
    doc.setLineWidth(0.5);
    doc.rect(marginX, yPos, tableW, rowH, 'S');

    let x = marginX;
    doc.setTextColor(isHead ? 15 : 30, isHead ? 23 : 41, isHead ? 42 : 59);
    cellLines.forEach((lines, idx) => {
      const w = colWidths[idx] ?? 40;
      lines.forEach((line, lIdx) => {
        doc.text(line, x + 4, yPos + 12 + lIdx * lineHeight);
      });
      if (idx > 0) {
        doc.line(x, yPos, x, yPos + rowH);
      }
      x += w;
    });

    return yPos + rowH;
  };

  let y = drawReportHeader(true);
  y = drawTableRow(head, y, true, 0);

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No expense rows for the selected filters.', marginX, y + 20);
  } else {
    rows.forEach((r, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const estLines = Math.max(
        1,
        ...r.map(
          (c, colIdx) =>
            (doc.splitTextToSize(sanitizePdfText(c), Math.max(24, (colWidths[colIdx] ?? 40) - 8)) as string[]).length,
        ),
      );
      const estH = estLines * 10.5 + 10;
      if (y + estH > pageH - 42) {
        doc.addPage();
        y = drawReportHeader(false);
        y = drawTableRow(head, y, true, 0);
      }
      y = drawTableRow(r, y, false, idx);
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 18, { align: 'right' });
  }

  doc.save(`expense_report_${from || 'all'}_${to || 'all'}.pdf`);
}
