export interface EmployeeDocumentDto {
  id: string;
  employeeId: string;
  tenantId?: string;
  documentType: string;
  fileName: string;
  storedFileId?: string;
  contentType?: string;
  fileSize?: number;
  expiryDate?: string;
  clearExpiryDate?: boolean;
  notes?: string;
  active?: boolean;
  version: number;
}

export interface CreateEmployeeDocumentRequest {
  documentType: string;
  fileName: string;
  storedFileId: string;
  contentType?: string;
  fileSize?: number;
  expiryDate?: string;
  clearExpiryDate?: boolean;
  notes?: string;
  active?: boolean;
}

export interface UpdateEmployeeDocumentRequest extends Omit<Partial<CreateEmployeeDocumentRequest>, 'expiryDate'> {
  expiryDate?: string | null;
  rowVersion?: number;
}

export interface FileDto {
  id: string;
  fileName: string;
  contentType?: string;
  size?: number;
  createdAt?: string;
}
