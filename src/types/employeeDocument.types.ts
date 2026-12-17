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
  notes?: string;
  active?: boolean;
}

export interface UpdateEmployeeDocumentRequest extends Partial<CreateEmployeeDocumentRequest> {
  rowVersion?: number;
}

export interface FileDto {
  id: string;
  fileName: string;
  contentType?: string;
  size?: number;
  createdAt?: string;
}
