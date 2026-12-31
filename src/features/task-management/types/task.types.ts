export type TaskPriority = 'Low' | 'Medium' | 'High';
export type TaskStatus = 'To do' | 'In progress' | 'Completed';

export interface TaskDocument {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  uploadedAt: string;
}

export interface TaskRecord {
  id: string;
  name: string;
  description: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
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
}
