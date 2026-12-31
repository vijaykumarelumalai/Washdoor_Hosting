import type { TaskDocument, TaskInput, TaskRecord } from '../types/task.types';

const TASKS_STORAGE_KEY = 'washdoor_tasks_v1';

const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png|webp|docx?|xlsx?)$/i;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const fetchTasks = async (): Promise<TaskRecord[]> => {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TaskRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const persistTasks = (items: TaskRecord[]) => {
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
};

export const generateTaskId = (existing: TaskRecord[]): string => {
  const maxNum = existing.reduce((max, item) => {
    const match = /(\d+)$/.exec(item.id);
    const num = match ? Number(match[1]) : 0;
    return num > max ? num : max;
  }, 0);
  return `TSK-${String(maxNum + 1).padStart(3, '0')}`;
};

export const saveTaskRecord = async (input: TaskInput): Promise<TaskRecord> => {
  const existing = await fetchTasks();
  const nowIso = new Date().toISOString();

  if (input.id) {
    const idx = existing.findIndex((t) => t.id === input.id);
    if (idx >= 0) {
      const updated: TaskRecord = {
        ...existing[idx],
        name: input.name.trim(),
        description: input.description.trim(),
        assigneeId: input.assigneeId,
        assigneeName: input.assigneeName.trim(),
        dueDate: input.dueDate,
        priority: input.priority,
        status: input.status,
        documents: input.documents,
        updatedAt: nowIso,
      };
      const next = [...existing];
      next[idx] = updated;
      persistTasks(next);
      return updated;
    }
  }

  const created: TaskRecord = {
    id: generateTaskId(existing),
    name: input.name.trim(),
    description: input.description.trim(),
    assigneeId: input.assigneeId,
    assigneeName: input.assigneeName.trim(),
    dueDate: input.dueDate,
    priority: input.priority,
    status: input.status,
    documents: input.documents,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  persistTasks([created, ...existing]);
  return created;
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

export const readTaskFileAsDocument = (file: File): Promise<TaskDocument> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        dataUrl: String(reader.result || ''),
        uploadedAt: new Date().toISOString(),
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });

export const downloadTaskDocument = (doc: TaskDocument): void => {
  const link = document.createElement('a');
  link.href = doc.dataUrl;
  link.download = doc.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
