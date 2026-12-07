import { showErrorToast, toast } from '../../../helpers/notification';

export type FinanceSubTab =
  | 'dashboard'
  | 'accounts'
  | 'income'
  | 'income-categories'
  | 'expenses'
  | 'expense-categories'
  | 'transactions';

export const FINANCE_NAV_ITEMS: Array<{ id: FinanceSubTab; label: string; shortLabel: string }> = [
  { id: 'dashboard', label: 'Finance Dashboard', shortLabel: 'Dashboard' },
  { id: 'accounts', label: 'Platform Accounts', shortLabel: 'Accounts' },
  { id: 'income', label: 'Income', shortLabel: 'Income' },
  { id: 'expenses', label: 'Expenses', shortLabel: 'Expenses' },
  { id: 'transactions', label: 'Transactions', shortLabel: 'Ledger' },
  { id: 'income-categories', label: 'Income Categories', shortLabel: 'Income Cats' },
  { id: 'expense-categories', label: 'Expense Categories', shortLabel: 'Expense Cats' },
];

export const INCOME_CHART_PALETTE = [
  '#10B981',
  '#6D3DF5',
  '#0EA5E9',
  '#14B8A6',
  '#8B5CF6',
  '#F59E0B',
  '#64748B',
];

export const EXPENSE_CHART_PALETTE = [
  '#EF4444',
  '#FF5A36',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
  '#64748B',
];

export const minorExp = (cur: string): number => {
  try {
    return (
      new Intl.NumberFormat('en', { style: 'currency', currency: cur || 'USD' }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
};

export const toMinor = (v: string | number, cur: string): number =>
  Math.round(parseFloat(String(v || '0')) * 10 ** minorExp(cur));

export const fromMinor = (n: number, cur: string): number => (n || 0) / 10 ** minorExp(cur);

export const fmtMoney = (n: number | undefined, cur = 'USD'): string => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: cur || 'USD',
      maximumFractionDigits: minorExp(cur),
    }).format(fromMinor(n || 0, cur));
  } catch {
    return `${fromMinor(n || 0, cur).toFixed(2)} ${cur || 'USD'}`;
  }
};

export const getCurrencySymbol = (cur = 'USD'): string => {
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: cur || 'USD',
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || cur;
  } catch {
    return cur || '$';
  }
};

export const fmtCompactNumber = (majorVal: number, cur = 'USD'): string => {
  const sym = getCurrencySymbol(cur);
  const abs = Math.abs(majorVal);
  const sign = majorVal < 0 ? '-' : '';
  if (abs === 0) return `${sym}0`;
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}${sym}${k >= 10 || k % 1 === 0 ? Math.round(k) : k.toFixed(1)}K`;
  }
  return `${sign}${sym}${abs % 1 === 0 ? abs : abs.toFixed(0)}`;
};

export const fmtDate = (d?: string | Date): string =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (d?: string | Date): string =>
  d
    ? new Date(d).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export const fmtShortDateLabel = (isoDate: string): string => {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(d.getTime())) return isoDate.slice(5);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const todayStr = (): string => new Date().toLocaleDateString('en-CA');

export const monthStartStr = (): string => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA');
};

export const daysAgoStr = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toLocaleDateString('en-CA');
};

export const lastMonthRange = (): { from: string; to: string } => {
  const d = new Date();
  const start = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const end = new Date(d.getFullYear(), d.getMonth(), 0);
  return { from: start.toLocaleDateString('en-CA'), to: end.toLocaleDateString('en-CA') };
};

export const yearStartStr = (): string => {
  const d = new Date();
  return new Date(d.getFullYear(), 0, 1).toLocaleDateString('en-CA');
};

export const nameOf = (v: any): string => (v && typeof v === 'object' ? v.name || '—' : v || '—');
export const idOf = (v: any): string => (v && typeof v === 'object' ? v._id : v) || '';

export const apiList = (res: any): { items: any[]; meta?: any; summary?: any } => {
  const d = res?.data;
  if (Array.isArray(d)) return { items: d };
  return { items: d?.data ?? [], meta: d?.meta, summary: d?.summary };
};

export const apiOk = (res: any): boolean => !!res && res.success !== false && (res.statusCode ?? 200) < 400;

export const apiMsg = (res: any, fallback = 'Something went wrong'): string =>
  res?.errorMessage || res?.errorDetails?.issues?.[0]?.message || res?.message || res?.msg || fallback;

export const SOURCE_META: Record<string, { label: string; tone: 'purple' | 'blue' | 'green' | 'amber' | 'gray' }> = {
  google_play: { label: 'Google Play', tone: 'green' },
  credit_pack: { label: 'Credit Pack', tone: 'purple' },
  stripe: { label: 'Stripe', tone: 'blue' },
  manual: { label: 'Manual', tone: 'gray' },
  other: { label: 'Other', tone: 'amber' },
};

export const ENTRY_TYPE_META: Record<string, { label: string; tone: 'green' | 'red' | 'purple' | 'blue' | 'amber' }> = {
  income: { label: 'Income', tone: 'green' },
  expense: { label: 'Expense', tone: 'red' },
  transfer: { label: 'Transfer', tone: 'blue' },
  adjustment: { label: 'Adjustment', tone: 'purple' },
  reversal: { label: 'Reversal', tone: 'amber' },
};

export function exportFinanceCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  if (typeof window === 'undefined') return;
  const escapeCell = (val: string | number) => {
    const s = String(val ?? '');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}_${todayStr()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Execute a finance mutation API call with automatic toast feedback */
export async function act(fn: () => Promise<any>, okMsg: string): Promise<any | null> {
  try {
    const res = await fn();
    if (!apiOk(res)) {
      showErrorToast(apiMsg(res));
      return null;
    }
    toast.success(okMsg);
    return res;
  } catch (e: any) {
    showErrorToast(e?.message || 'Request failed');
    return null;
  }
}
