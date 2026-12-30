import { apiClient } from '../../../services/api/apiClient';
import { apiArray, apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import type {
  CreateEmployeeDocumentRequest,
  EmployeeDocumentDto,
  UpdateEmployeeDocumentRequest,
} from '../types/employeeDocument.types';

function employeePath(employeeId: string): string {
  return `/employees/${encodeURIComponent(employeeId)}/documents`;
}

export async function listDocuments(employeeId: string): Promise<EmployeeDocumentDto[]> {
  const response = await apiClient.get(staffApiPath(employeePath(employeeId)));
  return apiArray<EmployeeDocumentDto>(response);
}

export async function createDocument(
  employeeId: string,
  body: CreateEmployeeDocumentRequest,
): Promise<EmployeeDocumentDto> {
  const response = await apiClient.post(staffApiPath(employeePath(employeeId)), body);
  return apiObject<EmployeeDocumentDto>(response);
}

export async function updateDocument(
  employeeId: string,
  documentId: string,
  body: UpdateEmployeeDocumentRequest,
): Promise<EmployeeDocumentDto> {
  const response = await apiClient.put(
    staffApiPath(`${employeePath(employeeId)}/${encodeURIComponent(documentId)}`),
    body,
  );
  return apiObject<EmployeeDocumentDto>(response);
}

export async function deleteDocument(employeeId: string, documentId: string): Promise<void> {
  await apiClient.delete(staffApiPath(`${employeePath(employeeId)}/${encodeURIComponent(documentId)}`));
}
