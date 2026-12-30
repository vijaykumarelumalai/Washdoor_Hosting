import { apiClient, apiRequestBlob } from './api/apiClient';
import { apiObject } from './api/apiResponse';
import { staffApiPath } from '../features/staff-management/config/staffApiConfig';
import { toPageQuery } from '../types/api.types';
import type { PagedRequest } from '../types/api.types';
import type { FileDto } from '../features/staff-management/types/employeeDocument.types';

export interface FilePage {
  items: FileDto[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export async function listFiles(request: PagedRequest = {}): Promise<FilePage> {
  const response = await apiClient.get(staffApiPath(`/files${toPageQuery(request)}`));
  return apiObject<FilePage>(response);
}

export async function uploadFile(file: File): Promise<FileDto> {
  const form = new FormData();
  form.append('file', file);
  const response = await apiClient.post(staffApiPath('/files'), form);
  return apiObject<FileDto>(response);
}

export async function getFileMetadata(id: string): Promise<FileDto> {
  const response = await apiClient.get(staffApiPath(`/files/${encodeURIComponent(id)}`));
  return apiObject<FileDto>(response);
}

export async function deleteFile(id: string): Promise<void> {
  await apiClient.delete(staffApiPath(`/files/${encodeURIComponent(id)}`));
}

export async function downloadFile(id: string): Promise<Blob> {
  return apiRequestBlob(staffApiPath(`/files/${encodeURIComponent(id)}/download`));
}

export async function listAllFiles(): Promise<FileDto[]> {
  const pageSize = 100;
  const first = await listFiles({ pageNumber: 1, pageSize });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await listFiles({ pageNumber: page, pageSize });
    items.push(...next.items);
  }
  return items;
}

export async function findFilesByIds(ids: string[]): Promise<FileDto[]> {
  if (ids.length === 0) return [];
  const files = await listAllFiles();
  const wanted = new Set(ids);
  return files.filter(file => wanted.has(file.id));
}

export async function deleteFiles(ids: string[]): Promise<void> {
  await Promise.all(ids.map(id => deleteFile(id)));
}
