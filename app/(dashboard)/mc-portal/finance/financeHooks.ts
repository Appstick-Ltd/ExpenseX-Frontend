'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getFinAccounts, getFinCategories } from '../../../helpers/backend';
import { showErrorToast } from '../../../helpers/notification';
import { apiList, apiMsg, apiOk } from './financeUtils';

export function useLoad<T>(fn: () => Promise<T>, deps: any[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await fn();
      if (!mountedRef.current) return;
      if (res && typeof res === 'object' && !apiOk(res)) {
        const msg = apiMsg(res, 'Failed to load finance data');
        setError(msg);
        showErrorToast(msg);
        return;
      }
      setData(res);
    } catch (e: any) {
      if (!mountedRef.current) return;
      const msg = e?.message || 'Failed to load';
      setError(msg);
      showErrorToast(msg);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
  }, [run]);

  return { data, loading, error, reload: run };
}

export function useAccounts() {
  const { data, loading, error, reload } = useLoad(() => getFinAccounts(), []);
  const allAccounts: any[] = apiList(data).items;
  const accounts: any[] = allAccounts.filter((a) => a.status !== 'archived');
  return {
    allAccounts,
    accounts,
    defaultAccount: accounts.find((a) => a.isDefault) || accounts[0],
    loading,
    error,
    reload,
  };
}

export function useCategories(kind: 'income' | 'expense', all = false) {
  const { data, reload, loading, error } = useLoad(
    () => getFinCategories(kind, all ? {} : { active: 'true' }),
    [kind, all]
  );
  return { categories: apiList(data).items as any[], reload, loading, error };
}
