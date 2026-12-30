import { apiClient } from '../../../services/api/apiClient';
import { apiObject } from '../../../services/api/apiResponse';
import { staffApiPath } from '../config/staffApiConfig';
import { toPageQuery } from '../../../types/api.types';
import type { PagedRequest } from '../../../types/api.types';
import type {
  CreateEsiRuleRequest,
  CreatePfRuleRequest,
  EsiContributionRuleDto,
  EsiRulePage,
  PfContributionRuleDto,
  PfRulePage,
} from '../types/statutoryRule.types';

export async function listPfRules(request: PagedRequest = {}): Promise<PfRulePage> {
  const response = await apiClient.get(staffApiPath(`/statutory/pf-rules${toPageQuery(request)}`));
  return apiObject<PfRulePage>(response);
}

export async function listAllPfRules(): Promise<PfContributionRuleDto[]> {
  const pageSize = 100;
  const first = await listPfRules({ pageNumber: 1, pageSize });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await listPfRules({ pageNumber: page, pageSize });
    items.push(...next.items);
  }
  return items;
}

export async function createPfRule(body: CreatePfRuleRequest): Promise<PfContributionRuleDto> {
  const response = await apiClient.post(staffApiPath('/statutory/pf-rules'), body);
  return apiObject<PfContributionRuleDto>(response);
}

export async function approvePfRule(id: string): Promise<PfContributionRuleDto> {
  const response = await apiClient.post(staffApiPath(`/statutory/pf-rules/${encodeURIComponent(id)}/approve`));
  return apiObject<PfContributionRuleDto>(response);
}

export async function listEsiRules(request: PagedRequest = {}): Promise<EsiRulePage> {
  const response = await apiClient.get(staffApiPath(`/statutory/esi-rules${toPageQuery(request)}`));
  return apiObject<EsiRulePage>(response);
}

export async function listAllEsiRules(): Promise<EsiContributionRuleDto[]> {
  const pageSize = 100;
  const first = await listEsiRules({ pageNumber: 1, pageSize });
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await listEsiRules({ pageNumber: page, pageSize });
    items.push(...next.items);
  }
  return items;
}

export async function createEsiRule(body: CreateEsiRuleRequest): Promise<EsiContributionRuleDto> {
  const response = await apiClient.post(staffApiPath('/statutory/esi-rules'), body);
  return apiObject<EsiContributionRuleDto>(response);
}

export async function approveEsiRule(id: string): Promise<EsiContributionRuleDto> {
  const response = await apiClient.post(staffApiPath(`/statutory/esi-rules/${encodeURIComponent(id)}/approve`));
  return apiObject<EsiContributionRuleDto>(response);
}
