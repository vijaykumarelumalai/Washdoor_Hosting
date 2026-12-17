import { apiClient } from './api/apiClient';
import { apiObject } from './api/apiResponse';
import { staffApiPath } from '../app/config/staffApiConfig';
import { toPageQuery } from '../types/api.types';

export interface StoreOption {
  id: string;
  name: string;
  code: string;
}

interface StoreSettingsPage {
  items: Array<{
    id: string;
    storeKey?: string;
    shopName?: string;
    storeBranch?: string;
    active?: boolean;
  }>;
  totalPages: number;
}

export async function listStores(): Promise<StoreOption[]> {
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
  return raw
    .filter(store => store.active !== false)
    .map(store => ({
      id: store.id,
      name: store.storeBranch || store.shopName || store.storeKey || store.id,
      code: store.storeKey ?? '',
    }));
}
