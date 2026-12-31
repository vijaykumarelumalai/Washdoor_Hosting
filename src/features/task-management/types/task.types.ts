export type TaskPriority = 'Low' | 'Medium' | 'High';
export type TaskStatus = 'To do' | 'In progress' | 'Completed';

export interface TaskDocument {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  /** Present only for newly selected local files before upload. */
  file?: File;
}

export interface TaskSummary {
  total: number;
  todo: number;
  inProgress: number;
  completed: number;
  overdue: number;
}

export interface TaskRecord {
  id: string;
  taskNumber: string;
  storeId?: string;
  name: string;
  description: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string;
  overdue?: boolean;
  priority: TaskPriority;
  status: TaskStatus;
  rowVersion: number;
  documents: TaskDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskInput {
  id?: string;
  name: string;
  description: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  documents: TaskDocument[];
  removedDocumentIds?: string[];
  rowVersion?: number;
}
