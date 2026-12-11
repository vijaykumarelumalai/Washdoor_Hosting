export interface AuditEntry { id: string; at: string; who: string; action: string; target: string; detail: string }

const KEY = 'washdoor_audit_v1';

function seedAudit(): AuditEntry[] {
  const rows: [string, string, string][] = [
    ['Added', 'Staff Management', 'Employee records imported from Attendance'],
    ['Updated', 'Organization', 'Default departments and roles created'],
    ['Salary', 'Salary & Payroll', 'Salary and bank details filled for all employees'],
    ['Document', 'Documents', 'Sample document records created'],
    ['Review', 'Performance', 'Monthly performance reviews recorded'],
  ];
  const list = rows.map((r, i) => ({
    id: 'seed' + i,
    at: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
    who: 'Admin',
    action: r[0],
    target: r[1],
    detail: r[2],
  }));
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
  return list;
}

export function loadAudit(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AuditEntry[];
  } catch {
    /* ignore */
  }
  return seedAudit();
}

export function logAudit(action: string, target: string, detail: string): void {
  const entry: AuditEntry = {
    id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    at: new Date().toISOString(),
    who: 'Admin',
    action,
    target,
    detail,
  };
  try { localStorage.setItem(KEY, JSON.stringify([entry, ...loadAudit()].slice(0, 500))); } catch { /* ignore */ }
}