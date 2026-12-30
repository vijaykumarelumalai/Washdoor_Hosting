import type { jsPDF } from 'jspdf';
import type * as XLSXType from 'xlsx';

export type ExportClassification = 'shareable' | 'hr_confidential' | 'payroll_restricted';
export type EnterpriseExportFormat = 'xlsx' | 'pdf' | 'csv';
export type ReportCell = string | number;

export interface ReportSectionTable {
  title: string;
  subtitle?: string;
  head: string[];
  rows: ReportCell[][];
  restricted?: boolean;
}

export interface ReportKpi {
  label: string;
  value: string;
}

export interface EnterpriseReportPayload {
  reportKey: string;
  reportTitle: string;
  category: string;
  organizationName: string;
  organizationAddress?: string;
  branchLabel: string;
  departmentLabel: string;
  statusLabel: string;
  fromDate: string;
  toDate: string;
  asOfDate: string;
  generatedBy: string;
  classification: ExportClassification;
  maskSensitive: boolean;
  kpis: ReportKpi[];
  /** Primary sheet/table for CSV and main preview */
  primaryHead: string[];
  primaryRows: ReportCell[][];
  /** Additional sheets for multi-sheet Excel & multi-section PDF */
  sections: ReportSectionTable[];
  /** Optional individual employee metadata */
  employeeMeta?: Array<[string, string]>;
}

export interface ExportAuditEntry {
  id: string;
  timestamp: string;
  reportKey: string;
  reportTitle: string;
  category: string;
  classification: ExportClassification;
  format: EnterpriseExportFormat;
  recordCount: number;
  filterSummary: string;
  status: 'Completed';
}

const EXPORT_HISTORY_KEY = 'washdoor_staff_export_history';

export const CLASSIFICATION_META: Record<
  ExportClassification,
  { label: string; badge: string; guidance: string }
> = {
  shareable: {
    label: 'Shareable (Redacted)',
    badge: 'SHAREABLE - REDACTED',
    guidance:
      'Safe for general circulation. Salary figures, deductions, bank details, and sensitive IDs are omitted or masked.',
  },
  hr_confidential: {
    label: 'HR Confidential',
    badge: 'CONFIDENTIAL - HR ACCESS',
    guidance:
      'Contains employee profile, attendance, leave, and document verification details. Compensation breakdowns are excluded.',
  },
  payroll_restricted: {
    label: 'Payroll Restricted',
    badge: 'RESTRICTED - HR / PAYROLL ONLY',
    guidance:
      'Contains restricted compensation, deductions, and payout summaries. Share only with authorized HR, Payroll, or Finance roles.',
  },
};

export function maskTail(value: string | undefined | null, keepLast = 4): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw === '-') return '-';
  if (raw.length <= keepLast) return '*'.repeat(raw.length);
  return `${'•'.repeat(Math.min(6, raw.length - keepLast))}${raw.slice(-keepLast)}`;
}

export function maskPhoneValue(
  phone: string | undefined | null,
  classification: ExportClassification,
  maskSensitive: boolean,
): string {
  const raw = String(phone ?? '').trim();
  if (!raw) return '-';
  if (classification === 'shareable' || maskSensitive) return maskTail(raw, 4);
  return raw;
}

export function readExportHistory(): ExportAuditEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(EXPORT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ExportAuditEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendExportHistory(entry: Omit<ExportAuditEntry, 'id' | 'timestamp' | 'status'>): ExportAuditEntry[] {
  const next: ExportAuditEntry = {
    ...entry,
    id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    status: 'Completed',
  };
  const list = [next, ...readExportHistory()].slice(0, 40);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(EXPORT_HISTORY_KEY, JSON.stringify(list));
    } catch {
      /* ignore quota errors */
    }
  }
  return list;
}

export function clearExportHistory(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(EXPORT_HISTORY_KEY);
    } catch {
      /* ignore */
    }
  }
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  const clean = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet';
  let candidate = clean;
  let n = 2;
  while (used.has(candidate)) {
    const suffix = ` ${n++}`;
    candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(candidate);
  return candidate;
}

function autoSizeWorksheet(ws: XLSXType.WorkSheet, rows: ReportCell[][]): void {
  const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const cols: XLSXType.ColInfo[] = [];
  for (let c = 0; c < colCount; c++) {
    let maxLen = 10;
    for (const r of rows) {
      const len = String(r[c] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    cols.push({ wch: Math.min(46, Math.max(11, maxLen + 3)) });
  }
  ws['!cols'] = cols;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body?.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(base: string): string {
  return base.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

export function exportEnterpriseCsv(payload: EnterpriseReportPayload, filenameBase: string): void {
  const lines = [payload.primaryHead, ...payload.primaryRows]
    .map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  triggerDownload(new Blob([`\uFEFF${lines}`], { type: 'text/csv;charset=utf-8;' }), `${safeFilename(filenameBase)}.csv`);
}

export async function exportEnterpriseExcel(payload: EnterpriseReportPayload, filenameBase: string): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  const clsMeta = CLASSIFICATION_META[payload.classification];

  // Sheet 01: Executive / Overview Sheet
  const overviewRows: ReportCell[][] = [
    [`${payload.organizationName.toUpperCase()} | ${payload.reportTitle.toUpperCase()}`],
    [`${clsMeta.label} | Period: ${payload.fromDate} to ${payload.toDate} | As of Date: ${payload.asOfDate}`],
    [],
    ['REPORT METADATA', 'VALUE'],
    ['Organization', payload.organizationName],
    ['Category', payload.category],
    ['Branch Scope', payload.branchLabel],
    ['Department Scope', payload.departmentLabel],
    ['Status Scope', payload.statusLabel],
    ['Reporting Period', `${payload.fromDate} to ${payload.toDate}`],
    ['As of Date', payload.asOfDate],
    ['Generated By', payload.generatedBy],
    ['Classification', clsMeta.label],
    ['Sensitive ID Masking', payload.maskSensitive ? 'Enabled (Masked)' : 'Disabled'],
    [],
    ['KEY METRICS', 'VALUE'],
    ...payload.kpis.map(k => [k.label, k.value]),
  ];

  if (payload.employeeMeta && payload.employeeMeta.length > 0) {
    overviewRows.push([], ['EMPLOYEE PROFILE', 'DETAILS'], ...payload.employeeMeta.map(([k, v]) => [k, v]));
  }

  overviewRows.push(
    [],
    ['DATA CLASSIFICATION & SHARING POLICY'],
    [clsMeta.guidance],
    ['Note: Worksheet formatting is for operational review; enforce access control in storage and sharing channels.'],
  );

  const overviewWs = XLSX.utils.aoa_to_sheet(overviewRows);
  autoSizeWorksheet(overviewWs, overviewRows);
  XLSX.utils.book_append_sheet(wb, overviewWs, sanitizeSheetName('01 Overview', usedNames));

  // Additional structured worksheets (respecting classification restriction)
  const visibleSections = payload.sections.filter(
    sec => !(sec.restricted && payload.classification === 'shareable'),
  );

  visibleSections.forEach((sec, idx) => {
    const prefix = String(idx + 2).padStart(2, '0');
    const sheetRows: ReportCell[][] = [
      [sec.title.toUpperCase()],
      [sec.subtitle || `${payload.organizationName} · ${payload.fromDate} to ${payload.toDate}`],
      [],
      sec.head,
      ...(sec.rows.length > 0 ? sec.rows : [['No records available for the selected filters.']]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    autoSizeWorksheet(ws, sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(`${prefix} ${sec.title}`, usedNames));
  });

  XLSX.writeFile(wb, `${safeFilename(filenameBase)}.xlsx`);
}

function drawPdfTable(
  doc: jsPDF,
  startY: number,
  head: string[],
  rows: ReportCell[][],
  margin: number,
  pageW: number,
  pageH: number,
  footerText: string,
): number {
  const usableW = pageW - margin * 2;
  const colW = usableW / Math.max(1, head.length);
  const rowH = 16;
  let y = startY;

  const drawHeader = () => {
    doc.setFillColor(21, 54, 91);
    doc.rect(margin, y, usableW, rowH + 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    head.forEach((h, i) => {
      const txt = doc.splitTextToSize(String(h ?? ''), Math.max(24, colW - 6))[0] ?? '';
      doc.text(txt, margin + i * colW + 4, y + 11.5);
    });
    y += rowH + 2;
  };

  drawHeader();

  if (rows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No records available for the selected filters.', margin + 4, y + 12);
    return y + 20;
  }

  rows.forEach((row, rIdx) => {
    if (y + rowH > pageH - 42) {
      doc.addPage();
      y = 36;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(footerText, margin, 22);
      drawHeader();
    }
    if (rIdx % 2 === 1) {
      doc.setFillColor(244, 247, 251);
      doc.rect(margin, y, usableW, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowH, margin + usableW, y + rowH);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    head.forEach((_, cIdx) => {
      const val = String(row[cIdx] ?? '-');
      const clipped = doc.splitTextToSize(val, Math.max(20, colW - 6))[0] ?? '';
      doc.text(clipped, margin + cIdx * colW + 4, y + 11);
    });
    y += rowH;
  });

  return y + 10;
}

export async function exportEnterprisePdf(payload: EnterpriseReportPayload, filenameBase: string): Promise<void> {
  const { jsPDF: JsPdfCtor } = await import('jspdf');
  const landscape = payload.primaryHead.length > 6;
  const doc = new JsPdfCtor({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 32;
  const clsMeta = CLASSIFICATION_META[payload.classification];
  const headerRef = `${payload.organizationName} · ${payload.reportTitle} · ${clsMeta.badge}`;

  // Top Brand Banner
  doc.setFillColor(21, 54, 91);
  doc.rect(0, 0, pageW, 64, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(payload.organizationName.toUpperCase(), margin, 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${payload.reportTitle} (${payload.category})`, margin, 44);

  // Classification Pill
  const badgeW = 168;
  doc.setFillColor(payload.classification === 'shareable' ? 22 : payload.classification === 'hr_confidential' ? 180 : 153, payload.classification === 'shareable' ? 101 : payload.classification === 'hr_confidential' ? 83 : 27, payload.classification === 'shareable' ? 52 : payload.classification === 'hr_confidential' ? 9 : 27);
  doc.roundedRect(pageW - margin - badgeW, 18, badgeW, 22, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text(clsMeta.badge, pageW - margin - badgeW / 2, 32, { align: 'center' });

  let y = 82;

  // Classification Notice Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, pageW - margin * 2, 28, 4, 4, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(clsMeta.guidance, margin + 8, y + 17);
  y += 40;

  // Metadata Summary Line
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Branch: ${payload.branchLabel}   |   Department: ${payload.departmentLabel}   |   Period: ${payload.fromDate} to ${payload.toDate}   |   As of: ${payload.asOfDate}`,
    margin,
    y,
  );
  y += 14;

  // KPI Strip
  if (payload.kpis.length > 0) {
    const kpis = payload.kpis.slice(0, 5);
    const boxW = (pageW - margin * 2 - (kpis.length - 1) * 8) / kpis.length;
    kpis.forEach((k, idx) => {
      const bx = margin + idx * (boxW + 8);
      doc.setFillColor(244, 247, 251);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(bx, y, boxW, 38, 4, 4, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(k.label, bx + 8, y + 13);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(k.value, bx + 8, y + 29);
    });
    y += 52;
  }

  // Optional Employee Profile Metadata Table
  if (payload.employeeMeta && payload.employeeMeta.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(21, 54, 91);
    doc.text('Employee & Organization Profile', margin, y);
    y += 8;
    y = drawPdfTable(
      doc,
      y,
      ['Field', 'Details'],
      payload.employeeMeta.map(([k, v]) => [k, v]),
      margin,
      pageW,
      pageH,
      headerRef,
    );
  }

  // Report Sections (excluding restricted financial sections in shareable mode)
  const visibleSections = payload.sections.filter(
    sec => !(sec.restricted && payload.classification === 'shareable'),
  );

  for (const sec of visibleSections) {
    if (y > pageH - 95) {
      doc.addPage();
      y = 36;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(21, 54, 91);
    doc.text(sec.title, margin, y);
    y += 6;
    if (sec.subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(sec.subtitle, margin, y + 6);
      y += 12;
    } else {
      y += 4;
    }
    y = drawPdfTable(doc, y, sec.head, sec.rows, margin, pageW, pageH, headerRef);
  }

  // Authorized Sign-Off Block
  if (y > pageH - 72) {
    doc.addPage();
    y = 42;
  }
  y += 6;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageW - margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Generated by: ${payload.generatedBy}   |   As of Date: ${payload.asOfDate}`, margin, y);
  doc.text('Authorized Signature: ___________________________', pageW - margin - 210, y);

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${payload.organizationName} | ${clsMeta.label}`, margin, pageH - 16);
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 16, { align: 'right' });
  }

  doc.save(`${safeFilename(filenameBase)}.pdf`);
}
