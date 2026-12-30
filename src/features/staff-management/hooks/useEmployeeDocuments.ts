import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  createDocument,
  deleteDocument,
  listDocuments,
  updateDocument,
} from '@/features/staff-management/services/employeeDocumentService';
import { downloadFile, getFileMetadata, uploadFile } from '@/services/fileService';
import type {
  CreateEmployeeDocumentRequest,
  EmployeeDocumentDto,
  UpdateEmployeeDocumentRequest,
} from '@/features/staff-management/types/employeeDocument.types';
import { staffErrorMessage } from './staffHookUtils';

export function useEmployeeDocuments(employeeId: string): {
  documents: EmployeeDocumentDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  create: (body: CreateEmployeeDocumentRequest) => Promise<EmployeeDocumentDto>;
  update: (id: string, body: UpdateEmployeeDocumentRequest) => Promise<EmployeeDocumentDto>;
  remove: (id: string) => Promise<void>;
  uploadAndAttach: (file: File, body: Omit<CreateEmployeeDocumentRequest, 'storedFileId'>) => Promise<EmployeeDocumentDto>;
  download: (documentId: string) => Promise<{ blob: Blob; fileName: string }>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [documents, setDocuments] = useState<EmployeeDocumentDto[]>([]);
  const [loading, setLoading] = useState(Boolean(employeeId));
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated || !employeeId) {
      setDocuments([]);
      setLoading(Boolean(employeeId) && authLoading);
      return;
    }
    setLoading(true);
    try {
      setDocuments(await listDocuments(employeeId));
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [authLoading, employeeId, isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    documents,
    loading,
    error,
    reload,
    create: async (body) => {
      const created = await createDocument(employeeId, body);
      await reload();
      return created;
    },
    update: async (id, body) => {
      const updated = await updateDocument(employeeId, id, body);
      await reload();
      return updated;
    },
    remove: async (id) => {
      await deleteDocument(employeeId, id);
      await reload();
    },
    uploadAndAttach: async (file, body) => {
      const stored = await uploadFile(file);
      try {
        return await createDocument(employeeId, {
          ...body,
          storedFileId: stored.id,
          contentType: body.contentType ?? stored.contentType ?? file.type,
          fileSize: body.fileSize ?? stored.size ?? file.size,
        });
      } finally {
        await reload();
      }
    },
    download: async (documentId) => {
      const document = documents.find(item => item.id === documentId);
      if (!document?.storedFileId) throw new Error('This document has no uploaded file.');
      const [blob, metadata] = await Promise.all([
        downloadFile(document.storedFileId),
        getFileMetadata(document.storedFileId),
      ]);
      return { blob, fileName: metadata.fileName || document.fileName };
    },
  };
}
