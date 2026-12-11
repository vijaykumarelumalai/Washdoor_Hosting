import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { todayStr } from '../attendance/attendanceEngine';
import { useStaff } from './staffStore';
import { readDoc } from './docUtils';
import Pager, { usePaged } from './Pager';
import type { StaffDocument, StaffMember } from './staff.types';

interface Row { s: StaffMember; type: string; doc?: StaffDocument; status: string }

const DOC_TYPES = [
  { type: 'Aadhaar', required: true },
  { type: 'PAN', required: true },
  { type: 'Address proof', required: true },
  { type: 'Educational certificate', required: false },
  { type: 'Employment agreement', required: false },
];
const STATUSES = ['Uploaded', 'Record only', 'Missing', 'Expiring soon', 'Expired'];
const BADGE: Record<string, string> = {
  Uploaded: 't-present', 'Record only': 't-leave', Missing: 't-absent', 'Expiring soon': 't-pending', Expired: 't-absent',
};
const box: CSSProperties = { border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card, #fff)' };

function statusOf(doc: StaffDocument | undefined, today: string): string {
  if (!doc || !doc.fileName) return 'Missing';
  if (doc.expiry) {
    if (doc.expiry < today) return 'Expired';
    const days = (new Date(doc.expiry).getTime() - new Date(today).getTime()) / 86400000;
    if (days <= 30) return 'Expiring soon';
  }
  return doc.dataUrl ? 'Uploaded' : 'Record only';
}

export default function DocumentsPage(): ReactNode {
  const { staff, updateStaff } = useStaff();
  const today = todayStr();
  const pg = usePaged(6);
  const [q, setQ] = useState('');
  const [st, setSt] = useState('');
  const [msg, setMsg] = useState('');
  const [viewing, setViewing] = useState<{ title: string; doc: StaffDocument } | null>(null);
  const [blobUrl, setBlobUrl] = useState('');

  // Turn the saved data URL into a blob URL so PDFs and images open reliably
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
  const shown = all.filter(r => (!st || r.status === st) && (!q || (r.s.name + r.s.code).toLowerCase().includes(q.toLowerCase())));
  const count = (x: string): number => all.filter(r => r.status === x).length;

  function saveDoc(s: StaffMember, type: string, patch: Partial<StaffDocument>): void {
    const cur = s.documents.find(d => d.type === type) ?? { type, fileName: '' };
    updateStaff(s.id, { documents: [...s.documents.filter(d => d.type !== type), { ...cur, ...patch }] });
  }

  async function upload(s: StaffMember, type: string, file?: File): Promise<void> {
    if (!file) return;
    const r = await readDoc(file);
    if (r.error) { setMsg(r.error); return; }
    saveDoc(s, type, { fileName: file.name, dataUrl: r.dataUrl });
    setMsg(`${type} uploaded for ${s.name}.`);
  }

  const stat = (label: string, value: number, color?: string): ReactNode => (
    <div style={{ ...box, padding: '8px 12px' }}>
      <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
    </div>
  );
  const dataUrl = viewing?.doc.dataUrl ?? '';

  return (
    <div style={{ height: 'calc(100vh - 180px)', minHeight: 440, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {stat('Files uploaded', count('Uploaded'), 'var(--ok)')}
        {stat('Record only (no file)', count('Record only'))}
        {stat('Missing required', count('Missing'), count('Missing') ? 'var(--bad)' : undefined)}
        {stat('Expiring / expired', count('Expiring soon') + count('Expired'), count('Expired') ? 'var(--bad)' : undefined)}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or ID" aria-label="Search employee" />
        <select value={st} onChange={e => setSt(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {STATUSES.map(x => <option key={x}>{x}</option>)}
        </select>
        {msg && <span className="att-note" role="status">{msg}</span>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--mut)' }}>Demo storage: files up to 800 KB, saved in this browser only.</span>
      </div>

      <div style={{ ...box, flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <table style={{ width: '100%', tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={{ width: '22%' }}>Employee</th>
              <th style={{ width: '16%' }}>Document</th>
              <th style={{ width: '20%' }}>File name</th>
              <th style={{ width: '15%' }}>Expiry date</th>
              <th style={{ width: '12%' }}>Status</th>
              <th style={{ width: '15%' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {pg.slice(shown).map(r => (
              <tr key={r.s.id + r.type}>
                <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <b>{r.s.name}</b> <span style={{ color: 'var(--mut)', fontSize: 11.5 }}>{r.s.code}</span>
                </td>
                <td>{r.type}</td>
                <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.doc?.fileName || '-'}</td>
                <td>
                  {r.doc?.fileName
                    ? <input type="date" style={{ width: '100%' }} value={r.doc.expiry ?? ''} onChange={e => saveDoc(r.s, r.type, { expiry: e.target.value })} aria-label="Expiry date" />
                    : '-'}
                </td>
                <td><span className={`att-badge ${BADGE[r.status]}`}>{r.status}</span></td>
                <td>
                  <div className="att-inline">
                    {r.doc?.fileName && (
                      <button type="button" className="mini" onClick={() => setViewing({ title: `${r.s.name} - ${r.type}`, doc: r.doc as StaffDocument })}>View</button>
                    )}
                    <label className="mini" style={{ cursor: 'pointer' }}>
                      {r.doc?.fileName ? 'Replace' : 'Upload'}
                      <input type="file" hidden onChange={e => { void upload(r.s, r.type, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </div>
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--mut)' }}>No documents found.</td></tr>}
          </tbody>
          <tfoot><Pager pg={pg} total={shown.length} cols={6} /></tfoot>
        </table>
      </div>

      {viewing && (
        <div
          onClick={() => setViewing(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', zIndex: 1000, display: 'grid', placeItems: 'center' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ ...box, width: 'min(900px, 94vw)', height: '85vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid var(--line)' }}>
              <div><b>{viewing.title}</b><div style={{ fontSize: 12, color: 'var(--mut)' }}>{viewing.doc.fileName}</div></div>
              <div className="att-inline">
                {dataUrl && blobUrl && <a className="mini" href={blobUrl} download={viewing.doc.fileName}>Download</a>}
                <button type="button" className="primary" onClick={() => setViewing(null)}>Close</button>
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', background: 'var(--brand-soft)', overflow: 'auto' }}>
              {!dataUrl && (
                <p style={{ color: 'var(--mut)', textAlign: 'center', padding: 20 }}>
                  This is a sample record with a file name only.<br />Close this window and use Replace to upload the real file, then View it here.
                </p>
              )}
              {dataUrl && !blobUrl && <p style={{ color: 'var(--mut)' }}>Loading...</p>}
              {dataUrl && blobUrl && dataUrl.startsWith('data:image') && (
                <img src={blobUrl} alt={viewing.doc.fileName} style={{ maxWidth: '100%', maxHeight: '100%' }} />
              )}
              {dataUrl && blobUrl && dataUrl.startsWith('data:application/pdf') && (
                <iframe src={blobUrl} title={viewing.doc.fileName} style={{ width: '100%', height: '100%', border: 0 }} />
              )}
              {dataUrl && blobUrl && !dataUrl.startsWith('data:image') && !dataUrl.startsWith('data:application/pdf') && (
                <p style={{ color: 'var(--mut)', padding: 20 }}>This file type cannot be previewed. Use Download.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}