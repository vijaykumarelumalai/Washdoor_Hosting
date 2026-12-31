export type ComplaintPriority = 'Low' | 'Medium' | 'High';
export type ComplaintStatus = 'Open' | 'In Progress' | 'Resolved';

export interface ComplaintTypeMaster {
  id: string;
  name: string;
  typeCode?: string;
  active?: boolean;
  createdAt: string;
}

export interface ComplaintDocument {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
  /** Present only for newly selected local files before upload. */
  file?: File;
}

export interface ComplaintSummary {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
}

export interface ComplaintRecord {
  id: string;
  complaintNumber: string;
  storeId?: string;
  customerId?: string | null;
  customerName: string;
  phoneNumber: string;
  orderId: string;
  workId?: string | null;
  complaintTypeId: string;
  complaintType: string;
  attendingStaffId: string;
  attendingStaffName?: string;
  details: string;
  documents: ComplaintDocument[];
  complaintDate: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  resolutionNotes?: string | null;
  rowVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertComplaintPayload {
  customerName: string;
  phoneNumber: string;
  orderId: string;
  complaintTypeId?: string;
  complaintType: string;
  attendingStaffId: string;
  attendingStaffName?: string;
  details: string;
  documents: ComplaintDocument[];
  removedDocumentIds?: string[];
  priority: ComplaintPriority;
  status: ComplaintStatus;
  rowVersion?: number;
}
