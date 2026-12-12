import type { ExpenseAttachment, ExpenseDb } from './expense.types';

/**
 * Development-preview attachment storage.
 *
 * Bill/proof files are kept as Blobs in IndexedDB; the expense record in
 * localStorage only carries the attachment metadata (id, name, type, size).
 * This module is only reachable from the dev-preview-gated Expenses page.
 */

export const ATTACHMENT_DB_NAME = 'washdoor_expenses_attachments';
export const ATTACHMENT_STORE_NAME = 'attachments';
export const ATTACHMENT_DB_VERSION = 1;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const ALLOWED_EXT = /\.(pdf|jpe?g|png)$/i;

export interface StoredAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

function attachmentId(): string {
  const cryptoApi = globalThis.crypto;
  return `att_${cryptoApi?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
}

export function attachmentStorageAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function storageErrorMessage(error: DOMException | null): string {
  if (error && (error.name === 'QuotaExceededError' || error.code === 22)) return 'Attachment storage is full. Free browser storage or remove old attachments and retry.';
  return 'Attachment storage operation failed. Please retry.';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!attachmentStorageAvailable()) { reject(new Error('Attachment storage is not available in this browser.')); return; }
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open(ATTACHMENT_DB_NAME, ATTACHMENT_DB_VERSION); } catch { reject(new Error('Attachment storage could not be opened.')); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ATTACHMENT_STORE_NAME)) db.createObjectStore(ATTACHMENT_STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Attachment storage could not be opened.'));
    request.onblocked = () => reject(new Error('Attachment storage is blocked by another tab. Close other tabs and retry.'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    let transaction: IDBTransaction;
    try { transaction = db.transaction(ATTACHMENT_STORE_NAME, mode); } catch { db.close(); reject(new Error('Attachment storage transaction failed.')); return; }
    const request = run(transaction.objectStore(ATTACHMENT_STORE_NAME));
    transaction.oncomplete = () => { db.close(); resolve(request.result); };
    transaction.onerror = () => { db.close(); reject(new Error(storageErrorMessage(transaction.error))); };
    transaction.onabort = () => { db.close(); reject(new Error(storageErrorMessage(transaction.error))); };
  });
}

function matchesSignature(type: string, head: Uint8Array): boolean {
  if (type === 'application/pdf') return head.length >= 5 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 && head[4] === 0x2d;
  if (type === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => head[index] === byte);
  if (type === 'image/jpeg' || type === 'image/jpg') return head.length >= 3 && head[0] === 255 && head[1] === 216 && head[2] === 255;
  return false;
}

export async function validateAttachment(file: File): Promise<void> {
  const type = (file.type || '').toLowerCase();
  if (!ALLOWED_TYPES.includes(type) || !ALLOWED_EXT.test(file.name)) throw new Error('Only PDF, JPG, JPEG or PNG files are allowed.');
  if (!Number.isFinite(file.size) || file.size <= 0) throw new Error('The selected file is empty.');
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error('Attachment must be 5 MB or less.');
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!matchesSignature(type, head)) throw new Error('File content does not match its type.');
}

export async function saveAttachmentFile(file: File): Promise<ExpenseAttachment> {
  await validateAttachment(file);
  const id = attachmentId();
  const type = file.type || 'application/octet-stream';
  const record: StoredAttachment = {
    id,
    name: file.name,
    type,
    size: file.size,
    blob: file.slice(0, file.size, type),
    createdAt: new Date().toISOString(),
  };
  await withStore('readwrite', store => store.put(record));
  return { id, name: record.name, type: record.type, size: record.size };
}

export async function loadAttachmentBlob(id: string): Promise<Blob | null> {
  if (!id) return null;
  const record = await withStore<StoredAttachment | undefined>('readonly', store => store.get(id));
  return record?.blob instanceof Blob ? record.blob : null;
}

export async function deleteAttachment(id: string): Promise<void> {
  if (!id) return;
  await withStore('readwrite', store => store.delete(id));
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new Error('Legacy attachment data is invalid.');
  const type = match[1] || 'application/octet-stream';
  const payload = match[3] ?? '';
  if (match[2]) {
    const raw = atob(payload);
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return new Blob([bytes], { type });
  }
  return new Blob([decodeURIComponent(payload)], { type });
}

export async function attachmentUrl(attachment: ExpenseAttachment): Promise<string | null> {
  if (attachment.id) {
    const blob = await loadAttachmentBlob(attachment.id);
    return blob ? URL.createObjectURL(blob) : null;
  }
  return attachment.dataUrl || null;
}

export function releaseAttachmentUrl(url: string): void {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}

export async function downloadAttachment(attachment: ExpenseAttachment): Promise<void> {
  const url = await attachmentUrl(attachment);
  if (!url) throw new Error('Attachment file could not be found.');
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = attachment.name || 'attachment';
  anchor.rel = 'noopener';
  anchor.click();
  if (url.startsWith('blob:')) setTimeout(() => releaseAttachmentUrl(url), 1000);
}

/**
 * Moves legacy Base64 attachments from expense records into IndexedDB Blob
 * storage. Records are only changed when the file was stored successfully, so
 * a storage failure never loses the original legacy attachment.
 */
export async function migrateLegacyAttachments(db: ExpenseDb): Promise<ExpenseDb> {
  if (!attachmentStorageAvailable()) return db;
  let changed = false;
  const expenses: ExpenseDb['expenses'] = [];
  for (const expense of db.expenses) {
    const attachment = expense.attachment;
    if (attachment && !attachment.id && attachment.dataUrl) {
      try {
        const blob = dataUrlToBlob(attachment.dataUrl);
        const id = `att_legacy_${expense.id}`;
        const record: StoredAttachment = {
          id,
          name: attachment.name || 'attachment',
          type: attachment.type || blob.type || 'application/octet-stream',
          size: attachment.size || blob.size,
          blob,
          createdAt: expense.createdAt || new Date().toISOString(),
        };
        await withStore('readwrite', store => store.put(record));
        expenses.push({ ...expense, attachment: { id, name: record.name, type: record.type, size: record.size } });
        changed = true;
        continue;
      } catch { /* keep the legacy attachment untouched */ }
    }
    expenses.push(expense);
  }
  return changed ? { ...db, expenses } : db;
}

/** Applies migrated attachment metadata onto the latest database snapshot. */
export function mergeMigratedAttachments(current: ExpenseDb, migrated: ExpenseDb): ExpenseDb {
  const byExpense = new Map(migrated.expenses.filter(e => e.attachment && !e.attachment.dataUrl && e.attachment.id === `att_legacy_${e.id}`).map(e => [e.id, e.attachment] as const));
  let changed = false;
  const expenses = current.expenses.map(expense => {
    const next = byExpense.get(expense.id);
    if (next && expense.attachment && !expense.attachment.id && expense.attachment.dataUrl) { changed = true; return { ...expense, attachment: next }; }
    return expense;
  });
  return changed ? { ...current, expenses } : current;
}
