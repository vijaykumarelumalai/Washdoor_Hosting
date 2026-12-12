import type { ReactNode } from 'react';
import { Icon } from '../attendance/attendanceUi';
import { SALARY_UNIT } from './staffStore';
import { useStaffPrefs } from './staffPrefs';
import type { StaffMember, StaffStatus } from './staff.types';

const STATUS_BADGE: Record<StaffStatus, { cls: string; key: string }> = {
  Active: { cls: 'is-active', key: 'staff_status_active' },
  Probation: { cls: 'is-probation', key: 'staff_status_probation' },
  'On Leave': { cls: 'is-leave', key: 'staff_status_on_leave' },
  Inactive: { cls: 'is-inactive', key: 'staff_status_inactive' },
};

const REQUIRED_DOCS = ['Aadhaar', 'PAN', 'Address proof'];

const initials = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function InfoPair({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }): ReactNode {
  return (
    <div className="staff-vp-pair">
      <span className="staff-vp-lbl">{label}</span>
      <strong className={`staff-vp-val${mono ? ' is-mono' : ''}`}>{value}</strong>
    </div>
  );
}

export default function EmployeeViewProfile({
  employee: emp,
  branch,
  shiftLabel,
}: {
  employee: StaffMember;
  branch: string;
  shiftLabel: string;
}): ReactNode {
  const { formatMoney, t } = useStaffPrefs();
  const statusInfo = STATUS_BADGE[emp.status] ?? STATUS_BADGE.Active;
  const photoDoc = emp.documents.find(d => d.type === 'Employee Photo' && d.dataUrl);
  const uploadedDocs = emp.documents.filter(d => Boolean(d.fileName));
  const reqUploaded = REQUIRED_DOCS.filter(req => uploadedDocs.some(d => d.type === req)).length;

  const hasBank = Boolean(emp.bankName || emp.accountNo || emp.ifsc);
  const hasUpi = Boolean(emp.upiId || emp.upiApp || emp.upiMobile);

  return (
    <div className="staff-vp">
      {/* Colorful Hero Banner */}
      <div className="staff-vp-hero">
        <div className="staff-vp-hero-left">
          <div className="staff-vp-avatar" aria-hidden="true">
            {photoDoc?.dataUrl ? (
              <img src={photoDoc.dataUrl} alt={emp.name} />
            ) : (
              <span>{initials(emp.name)}</span>
            )}
          </div>
          <div className="staff-vp-identity">
            <div className="staff-vp-name-row">
              <h4>{emp.name}</h4>
              <span className="staff-vp-code">{emp.code}</span>
              <span className={`staff-vp-status ${statusInfo.cls}`}>
                <i aria-hidden="true" />
                {t(statusInfo.key, emp.status)}
              </span>
            </div>
            <p className="staff-vp-subtitle">
              {emp.role || t('staff_unassigned', 'Unassigned')}
              {emp.dept ? ` • ${emp.dept}` : ''}
              {branch ? ` • ${branch}` : ''}
            </p>
            <div className="staff-vp-pills">
              <span className="staff-vp-pill">
                <Icon name="payroll" size={13} />
                {formatMoney(emp.baseSalary)} / {SALARY_UNIT[emp.salaryType]}
              </span>
              <span className="staff-vp-pill">
                <Icon name="shifts" size={13} />
                {emp.employmentType}
              </span>
              {emp.joinDate && (
                <span className="staff-vp-pill">
                  <Icon name="calendarCheck" size={13} />
                  {emp.joinDate}
                </span>
              )}
              <span className="staff-vp-pill">
                <Icon name={emp.crmAccess ? 'unlock' : 'lock'} size={13} />
                CRM: {emp.crmAccess ? t('staff_yes', 'Yes') : t('staff_no', 'No')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Colorful Quick Summary Tiles */}
      <div className="staff-vp-kpis">
        <div className="staff-vp-kpi tone-blue">
          <div className="staff-vp-kpi-ico"><Icon name="daily" size={16} /></div>
          <div className="staff-vp-kpi-body">
            <span>{t('staff_col_department', 'Department')}</span>
            <b>{emp.dept || '-'}</b>
            <small>{emp.role || '-'}</small>
          </div>
        </div>
        <div className="staff-vp-kpi tone-teal">
          <div className="staff-vp-kpi-ico"><Icon name="branches" size={16} /></div>
          <div className="staff-vp-kpi-body">
            <span>{t('staff_col_branch', 'Branch')}</span>
            <b>{branch || '-'}</b>
            <small>{shiftLabel}</small>
          </div>
        </div>
        <div className="staff-vp-kpi tone-emerald">
          <div className="staff-vp-kpi-ico"><Icon name="payroll" size={16} /></div>
          <div className="staff-vp-kpi-body">
            <span>{t('staff_col_salary_type', 'Salary & Type')}</span>
            <b>{formatMoney(emp.baseSalary)}</b>
            <small>{emp.salaryType} · {emp.payMode || 'Bank Transfer'}</small>
          </div>
        </div>
        <div className="staff-vp-kpi tone-amber">
          <div className="staff-vp-kpi-ico"><Icon name="regularize" size={16} /></div>
          <div className="staff-vp-kpi-body">
            <span>{t('staff_nav_documents', 'Documents')}</span>
            <b>{uploadedDocs.length} {t('staff_st_uploaded', 'Uploaded')}</b>
            <small>KYC: {reqUploaded}/{REQUIRED_DOCS.length}</small>
          </div>
        </div>
      </div>

      {/* Organized Colorful Section Panels */}
      <div className="staff-vp-sections">
        {/* 01 Personal & Contact */}
        <section className="staff-vp-card accent-blue">
          <header className="staff-vp-card-head">
            <span className="staff-vp-sec-badge">01</span>
            <h5>{t('staff_sec_personal', '01 · Personal Details').replace(/^01\s*·\s*/, '')}</h5>
          </header>
          <div className="staff-vp-pairs">
            <InfoPair label="Mobile Number" value={emp.phone || '-'} mono />
            <InfoPair label="Email ID" value={emp.email || '-'} />
            <InfoPair label="Date of Birth" value={emp.dob || '-'} mono />
            <InfoPair label="Gender" value={emp.gender || '-'} />
            <InfoPair label="Address" value={emp.address || '-'} />
            <InfoPair
              label="Referred Person"
              value={emp.refName ? `${emp.refName}${emp.refPhone ? ` (${emp.refPhone})` : ''}` : '-'}
            />
            <InfoPair
              label="Emergency Contact"
              value={emp.emergencyName ? `${emp.emergencyName}${emp.emergencyPhone ? ` (${emp.emergencyPhone})` : ''}` : '-'}
            />
          </div>
        </section>

        {/* 02 Job & Work Details */}
        <section className="staff-vp-card accent-teal">
          <header className="staff-vp-card-head">
            <span className="staff-vp-sec-badge">02</span>
            <h5>{t('staff_sec_job', '02 · Job Details').replace(/^02\s*·\s*/, '')}</h5>
          </header>
          <div className="staff-vp-pairs">
            <InfoPair label={t('staff_col_department', 'Department')} value={emp.dept || '-'} />
            <InfoPair label={t('staff_col_designation', 'Designation')} value={emp.role || '-'} />
            <InfoPair label={t('staff_col_branch', 'Branch')} value={branch || '-'} />
            <InfoPair label="Shift" value={shiftLabel} />
            <InfoPair label="Joining Date" value={emp.joinDate || '-'} mono />
            <InfoPair label="Employment Type" value={emp.employmentType || '-'} />
            {emp.workHistory?.trim() && (
              <div className="staff-vp-pair is-wide">
                <span className="staff-vp-lbl">Work Experience</span>
                <strong className="staff-vp-val">{emp.workHistory}</strong>
              </div>
            )}
          </div>
        </section>

        {/* 03 Salary, PF/ESI, Bank & UPI */}
        <section className="staff-vp-card accent-emerald">
          <header className="staff-vp-card-head">
            <span className="staff-vp-sec-badge">03</span>
            <h5>{t('staff_sec_salary', '04 · Salary & Bank Details').replace(/^04\s*·\s*/, '')}</h5>
          </header>
          <div className="staff-vp-pairs">
            <InfoPair label="Base Salary" value={`${formatMoney(emp.baseSalary)} / ${SALARY_UNIT[emp.salaryType]}`} />
            <InfoPair label="Salary Type" value={emp.salaryType} />
            <InfoPair label="Pay Mode" value={emp.payMode || 'Bank Transfer'} />
            <InfoPair label="Divisor / OT / Allowance" value={`${emp.divisor ?? 26}d • OT ${formatMoney(emp.otRate ?? 0)}/hr • +${formatMoney(emp.allowance ?? 0)}`} />
            <InfoPair
              label="PF Applicable"
              value={emp.pfApplicable === 'Yes' ? `Yes${emp.pfUan ? ` (UAN: ${emp.pfUan})` : ''}${emp.pfMemberId ? ` • ${emp.pfMemberId}` : ''}` : 'No'}
            />
            <InfoPair
              label="ESI Applicable"
              value={emp.esiApplicable === 'Yes' ? `Yes${emp.esiNumber ? ` (${emp.esiNumber})` : ''}` : 'No'}
            />
            <InfoPair
              label={t('staff_col_bank', 'Bank')}
              value={hasBank ? `${emp.bankName || '-'} • ${emp.accountNo || '-'}${emp.ifsc ? ` (${emp.ifsc})` : ''}` : t('staff_not_added', 'Not added')}
              mono={hasBank}
            />
            <InfoPair
              label="UPI Details"
              value={hasUpi ? `${emp.upiId || '-'}${emp.upiApp ? ` (${emp.upiApp})` : ''}${emp.upiMobile ? ` • ${emp.upiMobile}` : ''}` : t('staff_not_added', 'Not added')}
            />
          </div>
        </section>

        {/* 04 Documents & CRM Access */}
        <section className="staff-vp-card accent-violet">
          <header className="staff-vp-card-head">
            <span className="staff-vp-sec-badge">04</span>
            <h5>{t('staff_sec_docs', '03 · Documents').replace(/^03\s*·\s*/, '')} &amp; {t('staff_sec_crm', '05 · CRM Access').replace(/^05\s*·\s*/, '')}</h5>
          </header>

          <div className="staff-vp-subblock">
            <span className="staff-vp-lbl">{t('staff_nav_documents', 'Documents')} ({uploadedDocs.length})</span>
            <div className="staff-vp-doc-list">
              {REQUIRED_DOCS.map(reqType => {
                const found = uploadedDocs.find(d => d.type === reqType);
                return (
                  <span key={reqType} className={`staff-vp-doc-chip ${found ? 'is-ok' : 'is-miss'}`}>
                    <Icon name={found ? 'check' : 'close'} size={12} />
                    <span>{reqType}</span>
                    {found?.expiry && <small>· {found.expiry}</small>}
                  </span>
                );
              })}
              {uploadedDocs
                .filter(d => !REQUIRED_DOCS.includes(d.type))
                .map(d => (
                  <span key={d.type} className="staff-vp-doc-chip is-ok">
                    <Icon name="check" size={12} />
                    <span>{d.type}</span>
                    {d.expiry && <small>· {d.expiry}</small>}
                  </span>
                ))}
            </div>
          </div>

          <div className="staff-vp-subblock">
            <span className="staff-vp-lbl">{t('staff_sec_crm', '05 · CRM Access').replace(/^05\s*·\s*/, '')}</span>
            {emp.crmAccess ? (
              <div className="staff-vp-crm-box">
                <div className="staff-vp-crm-meta">
                  <span className="staff-vp-crm-badge is-on">Enabled</span>
                  <strong>@{emp.username || '-'}</strong>
                </div>
                <div className="staff-vp-perm-pills">
                  {emp.permissions.length > 0 ? (
                    emp.permissions.map(p => (
                      <span key={p} className="staff-vp-perm-pill">{p}</span>
                    ))
                  ) : (
                    <span className="att-mut">No modules assigned</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="staff-vp-crm-meta">
                <span className="staff-vp-crm-badge is-off">Disabled</span>
                <span className="att-mut">No CRM login access</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
