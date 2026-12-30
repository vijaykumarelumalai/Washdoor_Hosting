import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/authentication/context/AuthContext';
import {
  approveEsiRule,
  approvePfRule,
  createEsiRule,
  createPfRule,
  listAllEsiRules,
  listAllPfRules,
} from '@/features/staff-management/services/statutoryRuleService';
import type {
  CreateEsiRuleRequest,
  CreatePfRuleRequest,
  EsiContributionRuleDto,
  PfContributionRuleDto,
} from '@/features/staff-management/types/statutoryRule.types';
import { staffErrorMessage } from './staffHookUtils';

export function useStatutoryRules(): {
  pfRules: PfContributionRuleDto[];
  esiRules: EsiContributionRuleDto[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  createPf: (body: CreatePfRuleRequest) => Promise<PfContributionRuleDto>;
  approvePf: (id: string) => Promise<PfContributionRuleDto>;
  createEsi: (body: CreateEsiRuleRequest) => Promise<EsiContributionRuleDto>;
  approveEsi: (id: string) => Promise<EsiContributionRuleDto>;
} {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [pfRules, setPfRules] = useState<PfContributionRuleDto[]>([]);
  const [esiRules, setEsiRules] = useState<EsiContributionRuleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (authLoading || !isAuthenticated) {
      setLoading(authLoading);
      return;
    }
    setLoading(true);
    try {
      const [pf, esi] = await Promise.all([listAllPfRules(), listAllEsiRules()]);
      setPfRules(pf);
      setEsiRules(esi);
      setError('');
    } catch (caught) {
      setError(staffErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    pfRules,
    esiRules,
    loading,
    error,
    reload,
    createPf: async (body) => {
      const created = await createPfRule(body);
      await reload();
      return created;
    },
    approvePf: async (id) => {
      const approved = await approvePfRule(id);
      await reload();
      return approved;
    },
    createEsi: async (body) => {
      const created = await createEsiRule(body);
      await reload();
      return created;
    },
    approveEsi: async (id) => {
      const approved = await approveEsiRule(id);
      await reload();
      return approved;
    },
  };
}
