import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { todayStr } from './attendance/attendanceEngine';
import { Card, Fld, Icon, Stat, Tbl } from './attendance/attendanceUi';
import { useStaff } from './staffStore';
import { downloadFile, uploadFile } from '@/services/fileService';
import { staffErrorMessage } from '@/features/staff-management/hooks/staffHookUtils';
import { useOrg } from './orgStore';
import StaffSelect from './StaffSelect';
import { showMessage } from './confirmDialog';
import { matchesSearch } from './tableSearch';
import { useStaffPrefs } from './staffPrefs';
import type { StaffDocument, StaffMember } from './staff.types';

interface Row { s: StaffMember; type: string; doc?: StaffDocument; status: string }

const DOC_TYPES = [
  { type: 'Aadhaar', required: true },
  { type: 'PAN', required: true },
  { type: 'Address proof', required: true },
  { type: 'Bank Passbook', required: false },
  { type: 'UPI QR Code', required: false },
  { type: 'Employee Photo', required: false },
  { type: 'Resume', required: false },
  { type: 'Educational certificate', required: false },
  { type: 'Employment agreement', required: false },
];
const DOC_STATUS_KEYS: Record<string, string> = {
  Uploaded: 'staff_st_uploaded',
  'Record only': 'staff_st_record_only',
  Missing: 'staff_st_missing',
  'Expiring soon': 'staff_st_expiring',
  Expired: 'staff_st_expired',
};
const STATUSES = ['Uploaded', 'Record only', 'Missing', 'Expiring soon', 'Expired'];
const BADGE: Record<string, string> = {
  Uploaded: 't-present', 'Record only': 't-leave', Missing: 't-absent', 'Expiring soon': 't-pending', Expired: 't-absent',
};

const initials = (name: string): string =>
  name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

function statusOf(doc: StaffDocument | undefined, today: string): string {
  if (!doc || !doc.fileName) return 'Missing';
  if (doc.expiry) {
    if (doc.expiry < today) return 'Expired';
    const days = (new Date(doc.expiry).getTime() - new Date(today).getTime()) / 86400000;
    if (days <= 30) return 'Expiring soon';
  }
  return doc.storedFileId || doc.dataUrl ? 'Uploaded' : 'Record only';
}

export default function DocumentsPage({ onNotify }: { onNotify?: (msg: string) => void }): ReactNode {
  const { staff, loading, error, reload, updateStaff } = useStaff();
  const { stores } = useOrg();
  const { t } = useStaffPrefs();
  const today = todayStr();
  const [q, setQ] = useState('');
  const [docType, setDocType] = useState('');
  const [dept, setDept] = useState('');
  const [branch, setBranch] = useState('');
  const [st, setSt] = useState('');
  const [viewing, setViewing] = useState<{ title: string; doc: StaffDocument } | null>(null);
  const [blobUrl, setBlobUrl] = useState('');

  useEffect(() => {
    if (!viewing) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setViewing(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewing]);

  useEffect(() => {
    let url = '';
    let dead = false;
    if (viewing?.doc.storedFileId) {
      downloadFile(viewing.doc.storedFileId)
        .then(blob => { if (!dead) { url = URL.createObjectURL(blob); setBlobUrl(url); } })
        .catch(() => setBlobUrl(''));
    } else if (viewing?.doc.dataUrl) {
      fetch(viewing.doc.dataUrl)
        .then(r => r.blob())
        .then(b => { if (!dead) { url = URL.createObjectURL(b); setBlobUrl(url); } })
        .catch(() => setBlobUrl(''));
    } else {
      setBlobUrl('');
    }
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [viewing]);

  const all: Row[] = staff.flatMap(s =>
    DOC_TYPES.flatMap((t): Row[] => {
      const doc = s.documents.find(d => d.type === t.type);
      if (!doc?.fileName && !t.required) return [];
      return [{ s, type: t.type, doc, status: statusOf(doc, today) }];
    })
  );
  const depts = [...new Set(staff.map(s => s.dept).filter(Boolean))];
  const shown = all.filter(r =>
    (!docType || r.type === docType) &&
    (!dept || r.s.dept === dept) &&
    (!branch || r.s.branchId === branch) &&
    (!st || r.status === st) &&
    matchesSearch(q, [r.s.name, r.s.code, r.type, r.doc?.fileName, r.doc?.expiry, r.doc?.expiry?.split('-').reverse().join('-'), r.status, t(DOC_STATUS_KEYS[r.status] || r.status, r.status)])
  );
  const hasFilter = Boolean(q || docType || dept || branch || st);
  const clearFilters = (): void => {
    setQ('');
    setDocType('');
    setDept('');
    setBranch('');
    setSt('');
  };
  const count = (x: string): number => all.filter(r => r.status === x).length;
  const expCount = count('Expiring soon') + count('Expired');
  const missCount = count('Missing');

  async function saveDoc(s: StaffMember, type: string, patch: Partial<StaffDocument>, notifyMessage?: string): Promise<void> {
    const cur = s.documents.find(d => d.type === type) ?? { type, fileName: '' };
    try {
      await updateStaff(s.id, { documents: [...s.documents.filter(d => d.type !== type), { ...cur, ...patch }] });
      if (notifyMessage) onNotify?.(notifyMessage);
    } catch (caught) {
      onNotify?.(staffErrorMessage(caught));
    }
  }

  async function upload(s: StaffMember, type: string, file?: File): Promise<void> {
    if (!file) return;
    if (file.size > 800 * 1024) {
      void showMessage('File is larger than 800 KB. Choose a smaller file.');
      return;
    }
    try {
      const stored = await uploadFile(file);
      await saveDoc(s, type, {
        fileName: stored.fileName,
        dataUrl: '',
        storedFileId: stored.id,
        contentType: stored.contentType ?? file.type,
        fileSize: stored.size ?? file.size,
      });
      onNotify?.(`${type} uploaded for ${s.name}.`);
    } catch (caught) {
      onNotify?.(staffErrorMessage(caught));
    }
  }

  const dataUrl = viewing?.doc.dataUrl ?? '';
  const previewSource = viewing?.doc.contentType ?? (dataUrl.startsWith('data:') ? dataUrl.slice(5).split(';')[0] : '');
  const hasPreview = Boolean(viewing?.doc.storedFileId) || Boolean(dataUrl);
  const isImage = previewSource.startsWith('image/');
  const isPdf = previewSource === 'application/pdf';

  const isInitialLoading = loading && staff.length === 0;

  return (
    <>
      {error && !loading && (
        <div className="staff-err" role="alert">
          <span>{error}</span>
          <button type="button" className="mini" onClick={() => { void reload(); }}>
            {t('staff_refresh', 'Refresh')}
          </button>
        </div>
      )}
      <div className="att-stats">
        <Stat label={t('staff_doc_uploaded', 'Files uploaded')} value={isInitialLoading ? '...' : count('Uploaded')} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label={t('staff_doc_record_only', 'Record only')} value={isInitialLoading ? '...' : count('Record only')} tone="info" sub={t('staff_doc_file_name_only', 'File name only')} icon={<Icon name="regularize" size={18} />} />
        <Stat label={t('staff_doc_missing_req', 'Missing required')} value={isInitialLoading ? '...' : missCount} tone={missCount ? 'bad' : 'ok'} icon={<Icon name="close" size={18} />} />
        <Stat label={t('staff_doc_exp_count', 'Expiring / expired')} value={isInitialLoading ? '...' : expCount} tone={count('Expired') ? 'bad' : expCount ? 'warn' : 'ok'} icon={<Icon name="shifts" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>{t('staff_search', 'Search')}</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('staff_ph_search_doc', 'Name, ID, document or file...')} aria-label="Search employee or document" />
              </div>
            </div>
            <Fld label={t('staff_document_type', 'Document Type')}>
              <StaffSelect
                value={docType}
                onChange={setDocType}
                placeholder={t('staff_doc_all', 'All documents')}
                options={DOC_TYPES.map(dt => dt.type)}
                aria-label="Filter by document type"
              />
            </Fld>
            <Fld label={t('staff_department', 'Department')}>
              <StaffSelect
                value={dept}
                onChange={setDept}
                placeholder={t('staff_all_depts', 'All departments')}
                options={depts}
                aria-label="Filter by department"
              />
            </Fld>
            <Fld label={t('staff_branch', 'Branch')}>
              <StaffSelect
                value={branch}
                onChange={setBranch}
                placeholder={t('staff_all_branches', 'All branches')}
                options={stores.map(store => ({ value: store.id, label: store.name }))}
                aria-label="Filter by branch"
              />
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">{t('staff_showing', 'Showing')}<strong>{shown.length}</strong>{t('staff_of', 'of')}<strong>{all.length}</strong></span>
            {hasFilter && (
              <button type="button" className="mini cancel" onClick={clearFilters}>
                <Icon name="close" size={12} /> {t('staff_clear', 'Clear')}
              </button>
            )}
          </div>
        </div>
        <div className="staff-filter-foot">
          <div className="staff-filter-pills" role="group" aria-label="Quick document status filters">
            <button type="button" className={`staff-filter-pill${!st ? ' on' : ''}`} onClick={() => setSt('')}>
              {t('staff_all', 'All')} <span className="staff-pill-cnt">{all.length}</span>
            </button>
            {STATUSES.map(x => (
              <button key={x} type="button" className={`staff-filter-pill${st === x ? ' on' : ''}`} onClick={() => setSt(st === x ? '' : x)}>
                {t(DOC_STATUS_KEYS[x] || x, x)} <span className="staff-pill-cnt">{count(x)}</span>
              </button>
            ))}
          </div>
          <span>{t('staff_doc_note', 'Files up to 800 KB, stored securely by the Staff API.')}</span>
        </div>
      </div>

      <Card title={t('staff_emp_docs', 'Employee Documents')} icon={<Icon name="regularize" size={16} />}>
        <Tbl
          resizable
          resizeKey="washdoor_staff_documents_col_widths"
          head={[
            t('staff_col_employee', 'Employee'),
            t('staff_col_document', 'Document'),
            t('staff_col_filename', 'File name'),
            t('staff_col_expiry', 'Expiry date'),
            t('staff_col_status', 'Status'),
            t('staff_col_action', 'Action'),
          ]}
          defaultPageSize={10}
          empty={isInitialLoading ? 'Loading documents...' : t('staff_no_docs', 'No documents found.')}
          rows={shown.map(r => [
            <div className="staff-emp" key={`${r.s.id}-${r.type}`}>
              <span className="staff-avatar">{initials(r.s.name)}</span>
              <div className="staff-emp-meta">
                <b>{r.s.name}</b>
                <small>{r.s.code}</small>
              </div>
            </div>,
            r.type,
            r.doc?.fileName || '-',
            r.doc?.fileName
              ? (
                <div className="staff-doc-expiry-wrap">
                  <input
                    type="date"
                    value={r.doc.expiry ?? ''}
                    onChange={e => {
                      const nextExpiry = e.target.value;
                      void saveDoc(
                        r.s,
                        r.type,
                        { expiry: nextExpiry },
                        nextExpiry
                          ? `${r.type} expiry date updated for ${r.s.name}.`
                          : `${r.type} expiry date cleared for ${r.s.name}.`,
                      );
                    }}
                    aria-label="Expiry date"
                  />
                  {r.doc.expiry && (
                    <button
                      type="button"
                      className="mini cancel staff-doc-expiry-clear"
                      onClick={() => {
                        void saveDoc(
                          r.s,
                          r.type,
                          { expiry: '' },
                          `${r.type} expiry date cleared for ${r.s.name}.`,
                        );
                      }}
                      title={`Clear ${r.type} expiry date`}
                      aria-label={`Clear ${r.type} expiry date`}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </div>
              )
              : '-',
            <span className={`att-badge ${BADGE[r.status]}`}>{t(DOC_STATUS_KEYS[r.status] || r.status, r.status)}</span>,
            <div className="att-inline">
              {r.doc?.fileName && (
                <button type="button" className="mini" onClick={() => setViewing({ title: `${r.s.name} - ${r.type}`, doc: r.doc as StaffDocument })}>
                  <Icon name="eye" size={13} /> {t('staff_view', 'View')}
                </button>
              )}
              <label className="mini">
                <Icon name="download" size={13} />
                {r.doc?.fileName ? t('staff_replace', 'Replace') : t('staff_upload', 'Upload')}
                <input type="file" hidden onChange={e => { void upload(r.s, r.type, e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </div>,
          ])}
        />
      </Card>

      {viewing && (
        <div
          className="att-modal-overlay att-view-modal-overlay"
          onClick={() => setViewing(null)}
          role="dialog"
          aria-modal="true"
          aria-label={viewing.title}
        >
          <div className="att-modal att-view-modal" onClick={e => e.stopPropagation()} style={{ width: 'min(860px, 95vw)' }}>
            <div className="att-modal-head">
              <div>
                <h3>{viewing.title}</h3>
                <div className="att-note" style={{ margin: 0, fontSize: 12 }}>{viewing.doc.fileName}</div>
              </div>
              <button type="button" className="att-modal-close" onClick={() => setViewing(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="att-modal-body">
              <div className="staff-doc-preview">
                {!hasPreview && (
                  <p className="att-note" style={{ textAlign: 'center', padding: 24, margin: 0 }}>
                    Record only. Use Replace to upload a file, then View it here.
                  </p>
                )}
                {hasPreview && !blobUrl && <p className="att-note" style={{ margin: 0 }}>Loading...</p>}
                {hasPreview && blobUrl && isImage && (
                  <img src={blobUrl} alt={viewing.doc.fileName} style={{ maxWidth: '100%', maxHeight: '62vh' }} />
                )}
                {hasPreview && blobUrl && isPdf && (
                  <iframe src={blobUrl} title={viewing.doc.fileName} style={{ width: '100%', height: '62vh', border: 0 }} />
                )}
                {hasPreview && blobUrl && !isImage && !isPdf && (
                  <p className="att-note" style={{ padding: 20, margin: 0 }}>This file type cannot be previewed. Use Download.</p>
                )}
              </div>
            </div>
            <div className="att-modal-foot">
              {hasPreview && blobUrl && (
                <a className="mini" href={blobUrl} download={viewing.doc.fileName} style={{ textDecoration: 'none' }}>
                  <Icon name="download" size={13} /> {t('staff_download', 'Download')}
                </a>
              )}
              <button type="button" className="primary" onClick={() => setViewing(null)}>{t('staff_close', 'Close')}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
