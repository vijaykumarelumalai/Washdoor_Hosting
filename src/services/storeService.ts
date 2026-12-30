import { apiClient } from './api/apiClient.ts';
import { apiObject } from './api/apiResponse.ts';
import { staffApiPath } from '../features/staff-management/config/staffApiConfig.ts';
import { toPageQuery } from '../types/api.types.ts';

export interface StoreOption {
  id: string;
  name: string;
  code: string;
  stateCode?: string;
  settingsJson?: Record<string, unknown>;
  rowVersion?: number;
  active?: boolean;
}

export interface CreateStoreRequest {
  storeKey: string;
  shopName: string;
  shopTagline?: string;
  storeBranch?: string;
  phone?: string;
  email?: string;
  whatsappNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  gstin?: string;
  settingsJson?: Record<string, unknown>;
  logoFileId?: string;
  active?: boolean;
}

export interface UpdateStoreRequest {
  shopName?: string;
  shopTagline?: string;
  storeBranch?: string;
  phone?: string;
  email?: string;
  whatsappNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  gstin?: string;
  settingsJson?: Record<string, unknown>;
  logoFileId?: string;
  active?: boolean;
  rowVersion?: number;
}

interface RawStoreSetting {
  id: string;
  storeKey?: string;
  shopName?: string;
  storeBranch?: string;
  stateCode?: string;
  settingsJson?: Record<string, unknown>;
  rowVersion?: number;
  active?: boolean;
}

interface StoreSettingsPage {
  items: RawStoreSetting[];
  totalPages: number;
}

const DEFAULT_STATE_CODE = '33';

export class StoreRefreshError extends Error {
  readonly createdStore: StoreOption;

  constructor(createdStore: StoreOption, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : 'Unable to refresh branches.';
    super(`Branch "${createdStore.name}" was created, but refreshing the branch list failed: ${detail}`);
    this.name = 'StoreRefreshError';
    this.createdStore = createdStore;
  }
}

type StoreListener = (stores: StoreOption[]) => void;

let sharedStores: StoreOption[] = [];
const listeners = new Set<StoreListener>();

function notifySharedStores(next: StoreOption[]): void {
  sharedStores = next;
  listeners.forEach(listener => {
    listener(next);
  });
}

export function getSharedStores(): StoreOption[] {
  return sharedStores;
}

export function subscribeStores(listener: StoreListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function upsertSharedStore(store: StoreOption): StoreOption[] {
  const index = sharedStores.findIndex(item => item.id === store.id);
  const next =
    index >= 0
      ? sharedStores.map(item => (item.id === store.id ? store : item))
      : [...sharedStores, store];
  notifySharedStores(next);
  return next;
}

function normalizeStateCode(value: string | undefined): string {
  const clean = String(value ?? '').trim().toUpperCase().slice(0, 2);
  if (clean.length === 2) return clean;
  const fallback = sharedStores.find(store => store.stateCode && store.stateCode.trim().length === 2)?.stateCode;
  return fallback ? fallback.trim().slice(0, 2) : DEFAULT_STATE_CODE;
}

function toStoreOption(raw: RawStoreSetting): StoreOption {
  return {
    id: raw.id,
    name: raw.storeBranch || raw.shopName || raw.storeKey || raw.id,
    code: raw.storeKey ?? '',
    stateCode: raw.stateCode,
    settingsJson: raw.settingsJson ?? {},
    rowVersion: raw.rowVersion,
    active: raw.active,
  };
}

export async function createStore(body: CreateStoreRequest): Promise<StoreOption> {
  const shopName = body.shopName.trim().slice(0, 150);
  const storeBranch = (body.storeBranch ?? body.shopName).trim().slice(0, 80);
  const payload: CreateStoreRequest = {
    ...body,
    storeKey: body.storeKey.trim().slice(0, 50),
    shopName,
    storeBranch,
    stateCode: normalizeStateCode(body.stateCode),
    settingsJson: body.settingsJson ?? {},
    active: body.active ?? true,
  };
  const saved = apiObject<RawStoreSetting>(
    await apiClient.post(staffApiPath('/store-settings'), payload),
  );
  const option = toStoreOption(saved);
  upsertSharedStore(option);
  return option;
}

export async function updateStore(id: string, body: UpdateStoreRequest): Promise<StoreOption> {
  const payload: UpdateStoreRequest = {
    ...body,
    ...(body.shopName !== undefined ? { shopName: body.shopName.trim().slice(0, 150) } : {}),
    ...(body.storeBranch !== undefined ? { storeBranch: body.storeBranch.trim().slice(0, 80) } : {}),
    ...(body.stateCode !== undefined ? { stateCode: normalizeStateCode(body.stateCode) } : {}),
  };
  const saved = apiObject<RawStoreSetting>(
    await apiClient.put(staffApiPath(`/store-settings/${encodeURIComponent(id)}`), payload),
  );
  const option = toStoreOption(saved);
  upsertSharedStore(option);
  return option;
}

export async function deleteStore(id: string): Promise<void> {
  await apiClient.delete(staffApiPath(`/store-settings/${encodeURIComponent(id)}`));
  notifySharedStores(sharedStores.filter(store => store.id !== id));
}

let inFlightListStores: Promise<StoreOption[]> | null = null;

export async function listStores(): Promise<StoreOption[]> {
  if (!inFlightListStores) {
    const tracked = (async () => {
      const pageSize = 100;
      const first = apiObject<StoreSettingsPage>(
        await apiClient.get(staffApiPath(`/store-settings${toPageQuery({ pageNumber: 1, pageSize })}`)),
      );
      const raw = [...first.items];
      for (let page = 2; page <= first.totalPages; page += 1) {
        const next = apiObject<StoreSettingsPage>(
          await apiClient.get(staffApiPath(`/store-settings${toPageQuery({ pageNumber: page, pageSize })}`)),
        );
        raw.push(...next.items);
      }
      const active = raw
        .filter(store => store.active !== false)
        .map(toStoreOption);
      notifySharedStores(active);
      return active;
    })().finally(() => {
      if (inFlightListStores === tracked) inFlightListStores = null;
    });
    inFlightListStores = tracked;
    return tracked;
  }
  return inFlightListStores;
}

/** Refreshes the shared store list, retrying only the refresh (never creation) once on transient error. */
export async function refreshStoresWithRetry(createdStore?: StoreOption): Promise<StoreOption[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const list = await listStores();
      if (createdStore && !list.some(item => item.id === createdStore.id)) {
        return upsertSharedStore(createdStore);
      }
      return list;
    } catch (caught) {
      lastError = caught;
    }
  }
  if (createdStore) {
    upsertSharedStore(createdStore);
    throw new StoreRefreshError(createdStore, lastError);
  }
  throw lastError;
}
