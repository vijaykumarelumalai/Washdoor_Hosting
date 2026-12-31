import type {
  ComplaintDocument,
  ComplaintRecord,
  ComplaintTypeMaster,
  UpsertComplaintPayload,
} from '../types/complaint.types';

const COMPLAINTS_KEY = 'washdoor_complaints_v1';
const TYPES_KEY = 'washdoor_complaint_types_v1';

export const ALLOWED_DOC_EXTENSIONS = /\.(pdf|png|jpe?g|webp|docx?|xlsx?)$/i;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const COMPLAINT_API_ENDPOINTS = {
  complaints: '/api/v1/complaints',
  complaintTypes: '/api/v1/complaint-types',
  uploadDocument: (id: string) => `/api/v1/complaints/${id}/documents`,
};

export function formatDisplayDate(date = new Date()): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generateComplaintId(existing: ComplaintRecord[]): string {
  const maxNum = existing.reduce((max, c) => {
    const num = Number(c.id.replace(/\D/g, '')) || 0;
    return Math.max(max, num);
  }, 0);
  return `CMP-${String(maxNum + 1).padStart(4, '0')}`;
}

export async function fetchComplaintTypes(): Promise<ComplaintTypeMaster[]> {
  try {
    const raw = localStorage.getItem(TYPES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function createComplaintType(name: string): Promise<{
  created: boolean;
  type: ComplaintTypeMaster;
  allTypes: ComplaintTypeMaster[];
}> {
  const normalized = name.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    throw new Error('Complaint type name is required.');
  }
  const existing = await fetchComplaintTypes();
  const duplicate = existing.find(
    (t) => t.name.toLowerCase() === normalized.toLowerCase()
  );
  if (duplicate) {
    return { created: false, type: duplicate, allTypes: existing };
  }
  const newType: ComplaintTypeMaster = {
    id: `CT-${Date.now().toString(36).toUpperCase()}`,
    name: normalized,
    createdAt: new Date().toISOString(),
  };
  const next = [...existing, newType];
  localStorage.setItem(TYPES_KEY, JSON.stringify(next));
  return { created: true, type: newType, allTypes: next };
}

export async function fetchComplaints(): Promise<ComplaintRecord[]> {
  try {
    const raw = localStorage.getItem(COMPLAINTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveComplaintRecord(
  payload: UpsertComplaintPayload,
  editingId?: string | null
): Promise<ComplaintRecord[]> {
  if (!payload.customerName.trim() || payload.customerName.trim().length < 2) {
    throw new Error('Customer name must be at least 2 characters.');
  }
  if (payload.phoneNumber.trim()) {
    const digits = payload.phoneNumber.replace(/\D/g, '');
    if (digits.length !== 10) {
      throw new Error('Phone number must be exactly 10 digits.');
    }
  }
  if (!payload.complaintType.trim()) {
    throw new Error('Complaint type is required.');
  }
  if (!payload.details.trim() || payload.details.trim().length < 5) {
    throw new Error('Complaint details must be at least 5 characters.');
  }

  const list = await fetchComplaints();
  const nowIso = new Date().toISOString();

  let next: ComplaintRecord[];
  if (editingId) {
    next = list.map((item) =>
      item.id === editingId
        ? {
            ...item,
            ...payload,
            customerName: payload.customerName.trim(),
            phoneNumber: payload.phoneNumber.trim(),
            orderId: payload.orderId.trim(),
            details: payload.details.trim(),
            updatedAt: nowIso,
          }
        : item
    );
  } else {
    const record: ComplaintRecord = {
      id: generateComplaintId(list),
      customerName: payload.customerName.trim(),
      phoneNumber: payload.phoneNumber.trim(),
      orderId: payload.orderId.trim(),
      complaintType: payload.complaintType,
      attendingStaffId: payload.attendingStaffId,
      attendingStaffName: payload.attendingStaffName,
      details: payload.details.trim(),
      documents: payload.documents,
      complaintDate: formatDisplayDate(),
      priority: payload.priority,
      status: payload.status,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    next = [record, ...list];
  }

  localStorage.setItem(COMPLAINTS_KEY, JSON.stringify(next));
  return next;
}

export function readFileAsDocument(file: File): Promise<ComplaintDocument> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_DOC_EXTENSIONS.test(file.name)) {
      reject(new Error(`Unsupported file type: ${file.name}`));
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      reject(new Error(`File exceeds 10 MB limit: ${file.name}`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
        dataUrl: String(reader.result || ''),
        uploadedAt: new Date().toISOString(),
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function downloadComplaintDocument(doc: ComplaintDocument): void {
  const link = document.createElement('a');
  link.href = doc.dataUrl;
  link.download = doc.name;
  link.click();
}
