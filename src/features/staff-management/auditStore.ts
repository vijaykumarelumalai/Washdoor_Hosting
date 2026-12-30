import type { StaffAuditDto } from '@/features/staff-management/types/employee.types';

export type AuditModule = 'Staff & HR' | 'Attendance' | 'Payroll' | 'Reports';

export interface AuditEntry {
  id: string;
  at: string;
  who: string;
  module?: AuditModule;
  action: string;
  target: string;
  detail: string;
  entityName?: string;
  entityId?: string;
  employeeId?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
}

const DELETE_ACTIONS = new Set([
  'deleted',
  'softdeleted',
  'harddeleted',
  'permanentdeleted',
  'permanentlydeleted',
  'removed',
]);

export function normalizeStaffAuditAction(rawAction: string | null | undefined): string {
  const trimmed = (rawAction ?? '').trim();
  const lower = trimmed.toLowerCase();
  if (!lower) return 'Updated';
  if (DELETE_ACTIONS.has(lower)) return 'Deleted';
  if (lower === 'added' || lower === 'created') return 'Added';
  if (lower === 'modified' || lower === 'updated') return 'Updated';
  return trimmed;
}

export function mapStaffAuditDtoToEntry(dto: StaffAuditDto): AuditEntry {
  const name = (dto.employeeName ?? '').trim();
  const code = (dto.employeeCode ?? '').trim();
  const fallbackTarget = name && code ? `${name} (${code})` : name || code || dto.entityId || dto.entityName || '-';
  return {
    id: dto.id,
    at: dto.at,
    who: (dto.who ?? '').trim() || 'System',
    action: normalizeStaffAuditAction(dto.action),
    target: (dto.target ?? '').trim() || fallbackTarget,
    detail: (dto.detail ?? '').trim() || normalizeStaffAuditAction(dto.action),
    entityName: dto.entityName,
    entityId: dto.entityId,
    employeeId: dto.employeeId ?? null,
    employeeName: dto.employeeName ?? null,
    employeeCode: dto.employeeCode ?? null,
  };
}
