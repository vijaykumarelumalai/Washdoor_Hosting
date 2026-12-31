import { apiClient, apiRequestBlob } from '../../../services/api/apiClient.ts';
import { apiObject } from '../../../services/api/apiResponse.ts';
import type { PagedResponse } from '../../../types/api.types.ts';
import type {
  TaskDocument,
  TaskInput,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  TaskSummary,
} from '../types/task.types';

const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png|webp|docx?|xlsx?)$/i;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const TASK_API_ENDPOINTS = {
  tasks: '/tasks',
  summary: '/tasks/summary',
  uploadDocument: (id: string) => `/tasks/${encodeURIComponent(id)}/documents`,
  downloadDocument: (id: string, docId: string) =>
    `/tasks/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}/download`,
  deleteDocument: (id: string, docId: string) =>
    `/tasks/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}`,
};

interface BackendDocumentDto {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt?: string;
}

interface BackendTaskDto {
  id: string;
  taskNumber: string;
  storeId?: string;
  taskName: string;
  description?: string | null;
  assignedUserId: string;
  assigneeName?: string | null;
  dueDate: string;
  overdue?: boolean;
  priority: TaskPriority;
  status: TaskStatus;
  rowVersion: number;
  documents?: BackendDocumentDto[];
  createdAt?: string;
  updatedAt?: string;
}

function mapDocument(dto: BackendDocumentDto): TaskDocument {
  return {
    id: dto.id,
    name: dto.fileName,
    size: Number(dto.fileSizeBytes || 0),
    type: dto.mimeType || 'application/octet-stream',
    uploadedAt: dto.uploadedAt || new Date().toISOString(),
  };
}

function mapTask(dto: BackendTaskDto): TaskRecord {
  return {
    id: dto.id,
    taskNumber: dto.taskNumber,
    storeId: dto.storeId,
    name: dto.taskName,
    description: dto.description || '',
    assigneeId: dto.assignedUserId,
    assigneeName: dto.assigneeName || '',
    dueDate: dto.dueDate,
    overdue: Boolean(dto.overdue),
    priority: dto.priority,
    status: dto.status,
    rowVersion: Number(dto.rowVersion ?? 0),
    documents: Array.isArray(dto.documents) ? dto.documents.map(mapDocument) : [],
    createdAt: dto.createdAt || new Date().toISOString(),
    updatedAt: dto.updatedAt || dto.createdAt || new Date().toISOString(),
  };
}

export const fetchTasks = async (): Promise<TaskRecord[]> => {
  const raw = await apiClient.get(`${TASK_API_ENDPOINTS.tasks}?pageNumber=1&pageSize=100`);
  const page = apiObject<PagedResponse<BackendTaskDto>>(raw);
  return Array.isArray(page.items) ? page.items.map(mapTask) : [];
};

export const fetchTaskSummary = async (): Promise<TaskSummary> => {
  const raw = await apiClient.get(TASK_API_ENDPOINTS.summary);
  return apiObject<TaskSummary>(raw);
};

export const saveTaskRecord = async (input: TaskInput): Promise<TaskRecord> => {
  const body: Record<string, unknown> = {
    taskName: input.name.trim(),
    description: input.description.trim() || null,
    assignedUserId: input.assigneeId,
    dueDate: input.dueDate,
    priority: input.priority,
    status: input.status,
  };
  if (input.id && input.rowVersion !== undefined) {
    body.rowVersion = input.rowVersion;
  }

  const savedRaw = input.id
    ? await apiClient.put(`${TASK_API_ENDPOINTS.tasks}/${encodeURIComponent(input.id)}`, body)
    : await apiClient.post(TASK_API_ENDPOINTS.tasks, body);
  const saved = apiObject<BackendTaskDto>(savedRaw);

  if (input.removedDocumentIds && input.removedDocumentIds.length > 0) {
    await Promise.all(
      input.removedDocumentIds.map((docId) =>
        apiClient.delete(TASK_API_ENDPOINTS.deleteDocument(saved.id, docId))
      )
    );
  }

  const pendingFiles = input.documents
    .map((d) => d.file)
    .filter((f): f is File => Boolean(f));

  if (pendingFiles.length > 0) {
    const form = new FormData();
    for (const file of pendingFiles) {
      form.append('files', file);
    }
    await apiClient.post(TASK_API_ENDPOINTS.uploadDocument(saved.id), form);
  }

  const refreshed = await apiClient.get(`${TASK_API_ENDPOINTS.tasks}/${encodeURIComponent(saved.id)}`);
  return mapTask(apiObject<BackendTaskDto>(refreshed));
};

export const validateTaskFile = (file: File): string | null => {
  if (!ALLOWED_EXTENSIONS.test(file.name)) {
    return `Unsupported file format: ${file.name}. Allowed: PDF, JPG, JPEG, PNG, WEBP, Word, Excel.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `${file.name} exceeds the 10 MB limit.`;
  }
  return null;
};

export const createPendingTaskDocument = (file: File): TaskDocument => ({
  id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  name: file.name,
  size: file.size,
  type: file.type || 'application/octet-stream',
  uploadedAt: new Date().toISOString(),
  file,
});

export const downloadTaskDocument = async (
  doc: TaskDocument,
  taskId?: string
): Promise<void> => {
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
  if (!taskId) return;
  const blob = await apiRequestBlob(TASK_API_ENDPOINTS.downloadDocument(taskId, doc.id));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = doc.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
