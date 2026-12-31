import { apiClient, apiRequestBlob } from '../../../services/api/apiClient.ts';
import { apiArray, apiObject } from '../../../services/api/apiResponse.ts';
import type { PagedResponse } from '../../../types/api.types.ts';
import type {
  ComplaintDocument,
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  ComplaintSummary,
  ComplaintTypeMaster,
  UpsertComplaintPayload,
} from '../types/complaint.types';

export const ALLOWED_DOC_EXTENSIONS = /\.(pdf|png|jpe?g|webp|docx?|xlsx?)$/i;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const COMPLAINT_API_ENDPOINTS = {
  complaints: '/complaints',
  summary: '/complaints/summary',
  complaintTypes: '/complaint-types',
  uploadDocument: (id: string) => `/complaints/${encodeURIComponent(id)}/documents`,
  downloadDocument: (id: string, docId: string) =>
    `/complaints/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}/download`,
  deleteDocument: (id: string, docId: string) =>
    `/complaints/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}`,
};

interface BackendComplaintTypeDto {
  id: string;
  typeCode?: string;
  typeName: string;
  active?: boolean;
  createdAt?: string;
}

interface BackendDocumentDto {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt?: string;
}

interface BackendComplaintDto {
  id: string;
  complaintNumber: string;
  storeId?: string;
  customerId?: string | null;
  customerName: string;
  phoneNumber?: string | null;
  workId?: string | null;
  orderReference?: string | null;
  complaintTypeId: string;
  complaintTypeName?: string;
  attendingUserId?: string | null;
  attendingStaffName?: string | null;
  complaintDetails: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  complaintDate: string;
  resolutionNotes?: string | null;
  rowVersion: number;
  documents?: BackendDocumentDto[];
  createdAt?: string;
  updatedAt?: string;
}

export function formatDisplayDate(dateInput?: string | Date): string {
  const date = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(date.getTime())) return String(dateInput || '—');
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function mapType(dto: BackendComplaintTypeDto): ComplaintTypeMaster {
  return {
    id: dto.id,
    name: dto.typeName,
    typeCode: dto.typeCode,
    active: dto.active,
    createdAt: dto.createdAt || new Date().toISOString(),
  };
}

function mapDocument(dto: BackendDocumentDto): ComplaintDocument {
  return {
    id: dto.id,
    name: dto.fileName,
    size: Number(dto.fileSizeBytes || 0),
    mimeType: dto.mimeType || 'application/octet-stream',
    uploadedAt: dto.uploadedAt || new Date().toISOString(),
  };
}

function mapComplaint(dto: BackendComplaintDto): ComplaintRecord {
  return {
    id: dto.id,
    complaintNumber: dto.complaintNumber,
    storeId: dto.storeId,
    customerId: dto.customerId ?? null,
    customerName: dto.customerName,
    phoneNumber: dto.phoneNumber || '',
    orderId: dto.orderReference || '',
    workId: dto.workId ?? null,
    complaintTypeId: dto.complaintTypeId,
    complaintType: dto.complaintTypeName || '',
    attendingStaffId: dto.attendingUserId || '',
    attendingStaffName: dto.attendingStaffName || undefined,
    details: dto.complaintDetails,
    documents: Array.isArray(dto.documents) ? dto.documents.map(mapDocument) : [],
    complaintDate: formatDisplayDate(dto.complaintDate),
    priority: dto.priority,
    status: dto.status,
    resolutionNotes: dto.resolutionNotes ?? null,
    rowVersion: Number(dto.rowVersion ?? 0),
    createdAt: dto.createdAt || new Date().toISOString(),
    updatedAt: dto.updatedAt || dto.createdAt || new Date().toISOString(),
  };
}

export async function fetchComplaintTypes(): Promise<ComplaintTypeMaster[]> {
  const raw = await apiClient.get(COMPLAINT_API_ENDPOINTS.complaintTypes);
  return apiArray<BackendComplaintTypeDto>(raw).map(mapType);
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

  try {
    const raw = await apiClient.post(COMPLAINT_API_ENDPOINTS.complaintTypes, {
      typeName: normalized,
    });
    const createdType = mapType(apiObject<BackendComplaintTypeDto>(raw));
    const allTypes = await fetchComplaintTypes();
    return { created: true, type: createdType, allTypes };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 409) {
      const allTypes = await fetchComplaintTypes();
      const existing = allTypes.find(
        (t) => t.name.toLowerCase() === normalized.toLowerCase()
      );
      if (existing) {
        return { created: false, type: existing, allTypes };
      }
    }
    throw err;
  }
}

export async function fetchComplaints(): Promise<ComplaintRecord[]> {
  const raw = await apiClient.get(`${COMPLAINT_API_ENDPOINTS.complaints}?pageNumber=1&pageSize=100`);
  const page = apiObject<PagedResponse<BackendComplaintDto>>(raw);
  return Array.isArray(page.items) ? page.items.map(mapComplaint) : [];
}

export async function fetchComplaintSummary(): Promise<ComplaintSummary> {
  const raw = await apiClient.get(COMPLAINT_API_ENDPOINTS.summary);
  return apiObject<ComplaintSummary>(raw);
}

export async function saveComplaintRecord(
  payload: UpsertComplaintPayload,
  editingId?: string | null
): Promise<ComplaintRecord> {
  if (!payload.customerName.trim() || payload.customerName.trim().length < 2) {
    throw new Error('Customer name must be at least 2 characters.');
  }
  if (payload.phoneNumber.trim()) {
    const digits = payload.phoneNumber.replace(/\D/g, '');
    if (digits.length !== 10) {
      throw new Error('Phone number must be exactly 10 digits.');
    }
  }
  if (!payload.complaintType.trim() && !payload.complaintTypeId) {
    throw new Error('Complaint type is required.');
  }
  if (!payload.details.trim() || payload.details.trim().length < 5) {
    throw new Error('Complaint details must be at least 5 characters.');
  }

  const body: Record<string, unknown> = {
    customerName: payload.customerName.trim(),
    phoneNumber: payload.phoneNumber.trim() || null,
    orderReference: payload.orderId.trim() || null,
    complaintTypeId: payload.complaintTypeId || null,
    complaintTypeName: payload.complaintType.trim() || null,
    attendingUserId: payload.attendingStaffId || null,
    complaintDetails: payload.details.trim(),
    priority: payload.priority,
    status: payload.status,
  };
  if (editingId && payload.rowVersion !== undefined) {
    body.rowVersion = payload.rowVersion;
  }

  const savedRaw = editingId
    ? await apiClient.put(`${COMPLAINT_API_ENDPOINTS.complaints}/${encodeURIComponent(editingId)}`, body)
    : await apiClient.post(COMPLAINT_API_ENDPOINTS.complaints, body);
  const saved = apiObject<BackendComplaintDto>(savedRaw);

  if (payload.removedDocumentIds && payload.removedDocumentIds.length > 0) {
    await Promise.all(
      payload.removedDocumentIds.map((docId) =>
        apiClient.delete(COMPLAINT_API_ENDPOINTS.deleteDocument(saved.id, docId))
      )
    );
  }

  const pendingFiles = payload.documents
    .map((d) => d.file)
    .filter((f): f is File => Boolean(f));

  if (pendingFiles.length > 0) {
    const form = new FormData();
    for (const file of pendingFiles) {
      form.append('files', file);
    }
    await apiClient.post(COMPLAINT_API_ENDPOINTS.uploadDocument(saved.id), form);
  }

  const refreshed = await apiClient.get(`${COMPLAINT_API_ENDPOINTS.complaints}/${encodeURIComponent(saved.id)}`);
  return mapComplaint(apiObject<BackendComplaintDto>(refreshed));
}

export function validateComplaintFile(file: File): ComplaintDocument {
  if (!ALLOWED_DOC_EXTENSIONS.test(file.name)) {
    throw new Error(`Unsupported file type: ${file.name}`);
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File exceeds 10 MB limit: ${file.name}`);
  }
  return {
    id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    size: file.size,
    mimeType: file.type || 'application/octet-stream',
    uploadedAt: new Date().toISOString(),
    file,
  };
}

export async function downloadComplaintDocument(
  doc: ComplaintDocument,
  complaintId?: string
): Promise<void> {
  if (doc.file) {
    const url = URL.createObjectURL(doc.file);
    const link = document.createElement('a');
    link.href = url;
    link.download = doc.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }
  if (!complaintId) return;
  const blob = await apiRequestBlob(COMPLAINT_API_ENDPOINTS.downloadDocument(complaintId, doc.id));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = doc.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
