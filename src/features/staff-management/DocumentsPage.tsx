import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { todayStr, useAttendanceDb } from '../attendance/attendanceEngine';
import { Card, Fld, Icon, Stat, Tbl } from '../attendance/attendanceUi';
import { useStaff } from './staffStore';
import { readDoc } from './docUtils';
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
  return doc.dataUrl ? 'Uploaded' : 'Record only';
}

export default function DocumentsPage({ onNotify }: { onNotify?: (msg: string) => void }): ReactNode {
  const { db } = useAttendanceDb();
  const { staff, updateStaff } = useStaff();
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
    if (viewing?.doc.dataUrl) {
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
    (!q || (r.s.name + r.s.code + r.type + (r.doc?.fileName ?? '')).toLowerCase().includes(q.toLowerCase()))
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

  function saveDoc(s: StaffMember, type: string, patch: Partial<StaffDocument>): void {
    const cur = s.documents.find(d => d.type === type) ?? { type, fileName: '' };
    updateStaff(s.id, { documents: [...s.documents.filter(d => d.type !== type), { ...cur, ...patch }] });
  }

  async function upload(s: StaffMember, type: string, file?: File): Promise<void> {
    if (!file) return;
    const r = await readDoc(file);
    if (r.error) { onNotify?.(r.error); return; }
    saveDoc(s, type, { fileName: file.name, dataUrl: r.dataUrl });
    onNotify?.(`${type} uploaded for ${s.name}.`);
  }

  const dataUrl = viewing?.doc.dataUrl ?? '';

  return (
    <>
      <div className="att-stats">
        <Stat label="Files uploaded" value={count('Uploaded')} tone="ok" icon={<Icon name="check" size={18} />} />
        <Stat label="Record only" value={count('Record only')} tone="info" sub="File name only" icon={<Icon name="regularize" size={18} />} />
        <Stat label="Missing required" value={missCount} tone={missCount ? 'bad' : 'ok'} icon={<Icon name="close" size={18} />} />
        <Stat label="Expiring / expired" value={expCount} tone={count('Expired') ? 'bad' : expCount ? 'warn' : 'ok'} icon={<Icon name="shifts" size={18} />} />
      </div>

      <div className="staff-filter-bar">
        <div className="staff-filter-top">
          <div className="staff-filter-controls">
            <div className="att-fld grow">
              <span>Search</span>
              <div className="staff-search-wrap">
                <Icon name="search" size={15} />
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name, ID, document or file..." aria-label="Search employee or document" />
              </div>
            </div>
            <Fld label="Document Type">
              <select value={docType} onChange={e => setDocType(e.target.value)} aria-label="Filter by document type">
                <option value="">All documents</option>
                {DOC_TYPES.map(t => <option key={t.type} value={t.type}>{t.type}</option>)}
              </select>
            </Fld>
            <Fld label="Department">
              <select value={dept} onChange={e => setDept(e.target.value)} aria-label="Filter by department">
                <option value="">All departments</option>
                {depts.map(d => <option key={d}>{d}</option>)}
              </select>
            </Fld>
            <Fld label="Branch">
              <select value={branch} onChange={e => setBranch(e.target.value)} aria-label="Filter by branch">
                <option value="">All branches</option>
                {db.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Fld>
            <Fld label="Status">
              <select value={st} onChange={e => setSt(e.target.value)} aria-label="Filter by status">
                <option value="">All statuses</option>
                {STATUSES.map(x => <option key={x}>{x}</option>)}
              </select>
            </Fld>
          </div>
          <div className="staff-filter-actions">
            <span className="staff-count-pill">Showing<strong>{shown.length}</strong>of<strong>{all.length}</strong></span>
            {hasFilter && (
              <button type="button" className="mini cancel" onClick={clearFilters}>
                <Icon name="close" size={12} /> Clear
              </button>
            )}
          </div>
        </div>
        <div className="staff-filter-foot">
          <div className="staff-filter-pills" role="group" aria-label="Quick document status filters">
            <button type="button" className={`staff-filter-pill${!st ? ' on' : ''}`} onClick={() => setSt('')}>
              All <span className="staff-pill-cnt">{all.length}</span>
            </button>
            {STATUSES.map(x => (
              <button key={x} type="button" className={`staff-filter-pill${st === x ? ' on' : ''}`} onClick={() => setSt(st === x ? '' : x)}>
                {x} <span className="staff-pill-cnt">{count(x)}</span>
              </button>
            ))}
          </div>
          <span>Files up to 800 KB, saved locally in this browser.</span>
        </div>
      </div>

      <Card title="Employee Documents" icon={<Icon name="regularize" size={16} />}>
        <Tbl
          head={['Employee', 'Document', 'File name', 'Expiry date', 'Status', 'Action']}
          defaultPageSize={10}
          empty="No documents found."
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
              ? <input type="date" value={r.doc.expiry ?? ''} onChange={e => saveDoc(r.s, r.type, { expiry: e.target.value })} aria-label="Expiry date" />
              : '-',
            <span className={`att-badge ${BADGE[r.status]}`}>{r.status}</span>,
            <div className="att-inline">
              {r.doc?.fileName && (
                <button type="button" className="mini" onClick={() => setViewing({ title: `${r.s.name} - ${r.type}`, doc: r.doc as StaffDocument })}>
                  <Icon name="eye" size={13} /> View
                </button>
              )}
              <label className="mini">
                <Icon name="download" size={13} />
                {r.doc?.fileName ? 'Replace' : 'Upload'}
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
                {!dataUrl && (
                  <p className="att-note" style={{ textAlign: 'center', padding: 24, margin: 0 }}>
                    Sample record with file name only.<br />Use Replace to upload a file, then View it here.
                  </p>
                )}
                {dataUrl && !blobUrl && <p className="att-note" style={{ margin: 0 }}>Loading...</p>}
                {dataUrl && blobUrl && dataUrl.startsWith('data:image') && (
                  <img src={blobUrl} alt={viewing.doc.fileName} style={{ maxWidth: '100%', maxHeight: '62vh' }} />
                )}
                {dataUrl && blobUrl && dataUrl.startsWith('data:application/pdf') && (
                  <iframe src={blobUrl} title={viewing.doc.fileName} style={{ width: '100%', height: '62vh', border: 0 }} />
                )}
                {dataUrl && blobUrl && !dataUrl.startsWith('data:image') && !dataUrl.startsWith('data:application/pdf') && (
                  <p className="att-note" style={{ padding: 20, margin: 0 }}>This file type cannot be previewed. Use Download.</p>
                )}
              </div>
            </div>
            <div className="att-modal-foot">
              {dataUrl && blobUrl && (
                <a className="mini" href={blobUrl} download={viewing.doc.fileName} style={{ textDecoration: 'none' }}>
                  <Icon name="download" size={13} /> Download
                </a>
              )}
              <button type="button" className="primary" onClick={() => setViewing(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
