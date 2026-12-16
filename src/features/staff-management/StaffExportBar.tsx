import type { ReactNode } from 'react';
import { Icon } from '../attendance/attendanceUi';
import { exportTabularData, printSheet } from '../attendance/attendanceEngine';
import type { ExportFormat } from '../attendance/attendance.types';
import { useStaffPrefs } from './staffPrefs';

export interface StaffExportBarProps {
  filenameBase: string;
  title: string;
  head: string[];
  rows: (string | number)[][];
  onAfterExport?: (fmt: ExportFormat) => void;
}

/**
 * Standardized export toolbar for Staff Management tables and reports.
 * Uses consistent Export CSV / Export Excel / Export PDF labels and download icons.
 */
export default function StaffExportBar({
  filenameBase,
  title,
  head,
  rows,
  onAfterExport,
}: StaffExportBarProps): ReactNode {
  const { t } = useStaffPrefs();
  const run = (format: ExportFormat): void => {
    exportTabularData(format, filenameBase, title, head, rows);
    onAfterExport?.(format);
  };

  return (
    <div className="staff-export-bar no-print" role="group" aria-label="Export options">
      <button type="button" className="mini staff-export-btn" onClick={() => run('csv')} disabled={!rows.length}>
        <Icon name="download" size={14} />
        <span>{t('btn_export_csv', 'Export CSV')}</span>
      </button>
      <button type="button" className="mini staff-export-btn" onClick={() => run('xlsx')} disabled={!rows.length}>
        <Icon name="download" size={14} />
        <span>{t('btn_export_excel', 'Export Excel')}</span>
      </button>
      <button type="button" className="mini staff-export-btn" onClick={() => run('pdf')} disabled={!rows.length}>
        <Icon name="download" size={14} />
        <span>{t('btn_export_pdf', 'Export PDF')}</span>
      </button>
      <button type="button" className="mini staff-export-btn" onClick={() => printSheet()} disabled={!rows.length}>
        <Icon name="printer" size={14} />
        <span>{t('staff_print', 'Print')}</span>
      </button>
    </div>
  );
}
