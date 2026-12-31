export type ComplaintPriority = 'Low' | 'Medium' | 'High';
export type ComplaintStatus = 'Open' | 'In Progress' | 'Resolved';

export interface ComplaintTypeMaster {
  id: string;
  name: string;
  createdAt: string;
}

export interface ComplaintDocument {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
}

export interface ComplaintRecord {
  id: string;
  customerName: string;
  phoneNumber: string;
  orderId: string;
  complaintType: string;
  attendingStaffId: string;
  attendingStaffName?: string;
  details: string;
  documents: ComplaintDocument[];
  complaintDate: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertComplaintPayload {
  customerName: string;
  phoneNumber: string;
  orderId: string;
  complaintType: string;
  attendingStaffId: string;
  attendingStaffName?: string;
  details: string;
  documents: ComplaintDocument[];
  priority: ComplaintPriority;
  status: ComplaintStatus;
}
