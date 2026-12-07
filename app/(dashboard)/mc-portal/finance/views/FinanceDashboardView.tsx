'use client';
import React, { useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Download,
  History,
  Landmark,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { getFinanceDashboard } from '../../../../helpers/backend';
import {
  Badge,
  Empty,
  ErrorBanner,
  FinanceKpiCard,
  FinancePageHeader,
  FinanceShell,
  Loading,
  AuditLogModal,
  useLoad,
} from '../fin';
import {
  CashflowTrendChart,
  CategoryDonutChart,
  MarginHealthCard,
} from '../FinanceCharts';
import {
  ENTRY_TYPE_META,
  daysAgoStr,
  exportFinanceCsv,
  fmtDate,
  fmtMoney,
  fromMinor,
  lastMonthRange,
  monthStartStr,
  nameOf,
  todayStr,
  yearStartStr,
} from '../financeUtils';

type PresetId = 'today' | '7d' | 'month' | 'last_month' | '90d' | 'ytd' | 'custom';

export const FinanceDashboardView: React.FC<{ onSubTabChange?: (tab: string) => void }> = ({
  onSubTabChange,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const basePrefix = pathname?.startsWith('/dashboard') ? '/dashboard/finance' : '/mc-portal/finance';

  const [preset, setPreset] = useState<PresetId>('month');
  const [from, setFrom] = useState(monthStartStr());
  const [to, setTo] = useState(todayStr());
  const [currency, setCurrency] = useState('');
  const [showAudit, setShowAudit] = useState(false);

  const { data, loading, error, reload } = useLoad(
    () => getFinanceDashboard({ from, to, ...(currency ? { currency } : {}) }),
    [from, to, currency]
  );

  const d: any = data?.data;
  const cur: string = d?.currency || currency || 'USD';
  const trend: any[] = useMemo(() => d?.trend || [], [d?.trend]);
  const accounts: any[] = useMemo(() => d?.accounts || [], [d?.accounts]);
  const recent: any[] = d?.recent || [];

  const goSub = (sub: string) => {
    if (onSubTabChange) onSubTabChange(sub);
    else router.push(`${basePrefix}/${sub}`);
  };

  const applyPreset = (id: PresetId) => {
    setPreset(id);
    const today = todayStr();
    if (id === 'today') {
      setFrom(today);
      setTo(today);
    } else if (id === '7d') {
      setFrom(daysAgoStr(6));
      setTo(today);
    } else if (id === 'month') {
      setFrom(monthStartStr());
      setTo(today);
    } else if (id === 'last_month') {
      const r = lastMonthRange();
      setFrom(r.from);
      setTo(r.to);
    } else if (id === '90d') {
      setFrom(daysAgoStr(89));
      setTo(today);
    } else if (id === 'ytd') {
      setFrom(yearStartStr());
      setTo(today);
    }
  };

  const daysCount = useMemo(() => {
    const a = new Date(from);
    const b = new Date(to);
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return 1;
    return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1);
  }, [from, to]);

  const sparklines = useMemo(() => {
    if (trend.length === 0) {
      return {
        inc: [25, 35, 30, 45, 40, 55, 50],
        exp: [20, 30, 28, 35, 32, 38, 30],
        net: [30, 40, 35, 50, 48, 60, 55],
      };
    }
    const slice = trend.slice(-10);
    const maxI = Math.max(1, ...slice.map((t) => t.income || 0));
    const maxE = Math.max(1, ...slice.map((t) => t.expense || 0));
    const maxN = Math.max(1, ...slice.map((t) => Math.abs((t.income || 0) - (t.expense || 0))));
    return {
      inc: slice.map((t) => Math.max(16, Math.round(((t.income || 0) / maxI) * 100))),
      exp: slice.map((t) => Math.max(16, Math.round(((t.expense || 0) / maxE) * 100))),
      net: slice.map((t) => Math.max(16, Math.round((Math.abs((t.income || 0) - (t.expense || 0)) / maxN) * 100))),
    };
  }, [trend]);

  const marginPct = useMemo(() => {
    if (!d) return 0;
    if (d.income > 0) return Math.round(((d.income - d.expense) / d.income) * 1000) / 10;
    return d.expense > 0 ? -100 : 0;
  }, [d]);

  const burnPct = useMemo(() => {
    if (!d || !d.income) return 0;
    return Math.round((d.expense / d.income) * 1000) / 10;
  }, [d]);

  const currencyAccounts = useMemo(
    () => accounts.filter((a) => (a.currency || 'USD') === cur),
    [accounts, cur]
  );

  const exportSummaryCsv = () => {
    if (!d) return;
    const rows: Array<Array<string | number>> = [
      ['Summary', 'Period', `${from} to ${to}`, cur],
      ['Summary', 'Total Income', fromMinor(d.income, cur), cur],
      ['Summary', 'Total Expenses', fromMinor(d.expense, cur), cur],
      ['Summary', 'Net Cashflow', fromMinor(d.net, cur), cur],
      ['Summary', 'Liquid Balance', fromMinor(d.totalBalance, cur), cur],
      ...trend.map((t) => [
        'Daily Trend',
        t.date,
        `+${fromMinor(t.income, cur)} / -${fromMinor(t.expense, cur)}`,
        cur,
      ]),
      ...(d.incomeByCategory || []).map((c: any) => ['Income Category', c.name, fromMinor(c.amount, cur), cur]),
      ...(d.expenseByCategory || []).map((c: any) => ['Expense Category', c.name, fromMinor(c.amount, cur), cur]),
    ];
    exportFinanceCsv(`ExpenseX_Finance_PnL_${cur}`, ['Section', 'Label', 'Value', 'Currency'], rows);
  };

  return (
    <FinanceShell activeTab="dashboard" onSubTabChange={onSubTabChange}>
      <FinancePageHeader
        title="Finance Dashboard"
        sub="Central double-entry ledger analytics, operating margin, and multi-account liquidity."
        badge="Live Ledger"
        icon={<Wallet size={21} />}
        action={
          <>
            <button type="button" className="mc-btn-secondary" onClick={() => setShowAudit(true)}>
              <History size={14} />
              <span>Audit Log</span>
            </button>
            <button
              type="button"
              className="mc-btn-secondary"
              onClick={exportSummaryCsv}
              disabled={!d}
            >
              <Download size={14} />
              <span>Export P&amp;L</span>
            </button>
            <button type="button" className="mc-btn-secondary" onClick={reload} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin-animate' : ''} />
              <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <button type="button" className="mc-btn-accent" onClick={() => goSub('income')}>
              <Plus size={15} />
              <span>Record Income</span>
            </button>
          </>
        }
      />

      {/* Filter & Currency Command Bar */}
      <div className="fin-toolbar-card">
        <div className="fin-preset-row">
          {(
            [
              ['today', 'Today'],
              ['7d', '7D'],
              ['month', 'This Month'],
              ['last_month', 'Last Month'],
              ['90d', '90D'],
              ['ytd', 'YTD'],
            ] as Array<[PresetId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`fin-preset-btn ${preset === id ? 'on' : ''}`}
              onClick={() => applyPreset(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="fin-toolbar-controls">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <input
              type="date"
              className="fin-input fin-input-compact"
              aria-label="From date"
              value={from}
              onChange={(e) => {
                setPreset('custom');
                setFrom(e.target.value);
              }}
            />
            <span style={{ fontSize: 12, color: '#94A3B8', fontWeight: 600 }}>→</span>
            <input
              type="date"
              className="fin-input fin-input-compact"
              aria-label="To date"
              value={to}
              onChange={(e) => {
                setPreset('custom');
                setTo(e.target.value);
              }}
            />
          </div>

          {(d?.currencies?.length || 0) > 0 && (
            <div className="fin-seg-group" aria-label="Currency selector">
              {d.currencies.map((c: string) => (
                <button
                  key={c}
                  type="button"
                  className={`fin-seg-btn ${cur === c ? 'on' : ''}`}
                  onClick={() => setCurrency(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && !d ? (
        <ErrorBanner message={error} onRetry={reload} />
      ) : loading && !d ? (
        <Loading />
      ) : !d ? (
        <Empty
          text="No finance data available yet"
          sub="Create your first platform account and record an income or expense entry to activate the dashboard."
          action={
            <button type="button" className="mc-btn-accent" onClick={() => goSub('accounts')}>
              <Landmark size={14} />
              <span>Set Up Platform Account</span>
            </button>
          }
        />
      ) : (
        <>
          {/* Top 4 KPI Cards */}
          <div className="mc-overview-kpi-grid" style={{ marginBottom: 0 }}>
            <FinanceKpiCard
              label={`Total Income (${cur})`}
              value={fmtMoney(d.income, cur)}
              sub={`Avg ${fmtMoney(Math.round(d.income / daysCount), cur)} / day`}
              pill={{
                text: `${d.incomeByCategory?.length || 0} active streams`,
                tone: 'green',
              }}
              icon={<TrendingUp size={21} />}
              iconBg="#ECFDF5"
              iconColor="#059669"
              sparkline={sparklines.inc}
              sparkColor="#10B981"
            />
            <FinanceKpiCard
              label={`Total Expenses (${cur})`}
              value={fmtMoney(d.expense, cur)}
              sub={`Avg ${fmtMoney(Math.round(d.expense / daysCount), cur)} / day`}
              pill={
                d.income > 0
                  ? { text: `${burnPct}% of income`, tone: burnPct > 85 ? 'red' : 'amber' }
                  : undefined
              }
              icon={<TrendingDown size={21} />}
              iconBg="#FEF2F2"
              iconColor="#DC2626"
              sparkline={sparklines.exp}
              sparkColor="#EF4444"
            />
            <FinanceKpiCard
              label={`Net Cashflow (${cur})`}
              value={`${d.net > 0 ? '+' : ''}${fmtMoney(d.net, cur)}`}
              sub={d.net >= 0 ? 'Operating surplus for selected window' : 'Operating deficit for selected window'}
              pill={{
                text: `${marginPct > 0 ? '+' : ''}${marginPct}% margin`,
                tone: d.net >= 0 ? 'green' : 'red',
              }}
              icon={<Activity size={21} />}
              iconBg="#F5F3FF"
              iconColor="#6D3DF5"
              sparkline={sparklines.net}
              sparkColor="#6D3DF5"
            />
            <FinanceKpiCard
              label={`Liquid Balance (${cur})`}
              value={fmtMoney(d.totalBalance, cur)}
              sub={`Across ${currencyAccounts.length} active ${cur} ${currencyAccounts.length === 1 ? 'account' : 'accounts'}`}
              pill={{ text: `${accounts.length} total active`, tone: 'purple' }}
              icon={<Landmark size={21} />}
              iconBg="#FFF7ED"
              iconColor="#EA580C"
              sparkline={[45, 52, 60, 68, 72, 85, 92]}
              sparkColor="#F97316"
            />
          </div>

          {/* Main Charts Row: Cashflow Trend (Left) + Margin Health Gauge (Right) */}
          <div className="fin-dash-main-grid">
            <CashflowTrendChart trend={trend} currency={cur} loading={loading} />
            <MarginHealthCard
              income={d.income || 0}
              expense={d.expense || 0}
              net={d.net || 0}
              currency={cur}
              daysCount={daysCount}
            />
          </div>

          {/* Category Attribution Donut Charts */}
          <div className="fin-two-col">
            <CategoryDonutChart
              title="Income by Category"
              subtitle="Posted revenue share by income category"
              rows={d.incomeByCategory || []}
              currency={cur}
              tone="in"
              emptyText="No posted income in this date range"
            />
            <CategoryDonutChart
              title="Expenses by Category"
              subtitle="Operational spend breakdown by expense category"
              rows={d.expenseByCategory || []}
              currency={cur}
              tone="out"
              emptyText="No posted expenses in this date range"
            />
          </div>

          {/* Operational Snapshot Row: Treasury Accounts + Recent Ledger */}
          <div className="fin-dash-bottom-grid">
            {/* Accounts Liquidity Snapshot */}
            <div className="mc-card-table">
              <div className="mc-table-header">
                <div>
                  <h3>Treasury Accounts</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748B' }}>
                    Live balances across active platform accounts
                  </p>
                </div>
                <button
                  type="button"
                  className="fin-link-btn"
                  onClick={() => goSub('accounts')}
                >
                  <span>Manage Accounts</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              {accounts.length === 0 ? (
                <div style={{ padding: 20 }}>
                  <Empty text="No active accounts" />
                </div>
              ) : (
                <div style={{ padding: '12px 18px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {accounts.map((a: any) => {
                    const sameCurTotal = accounts
                      .filter((x) => x.currency === a.currency && x.balance > 0)
                      .reduce((s, x) => s + x.balance, 0);
                    const pct =
                      sameCurTotal > 0 && a.balance > 0
                        ? Math.round((a.balance / sameCurTotal) * 100)
                        : 0;
                    return (
                      <div key={a._id} className="fin-snap-acc">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 9,
                                background: a.isDefault ? '#F5F3FF' : '#F8FAFC',
                                color: a.isDefault ? '#6D3DF5' : '#475569',
                                border: '1px solid var(--mc-border)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <Landmark size={15} />
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: 13.5, color: '#0F172A' }}>{a.name}</strong>
                                {a.isDefault && <Badge tone="purple">Default</Badge>}
                              </div>
                              <span style={{ fontSize: 11.5, color: '#64748B' }}>
                                {a.currency} · {pct}% of {a.currency} pool
                              </span>
                            </div>
                          </div>
                          <strong style={{ fontSize: 14.5, color: '#0F172A', whiteSpace: 'nowrap' }}>
                            {fmtMoney(a.balance, a.currency)}
                          </strong>
                        </div>
                        <div className="fin-bar-track" style={{ marginTop: 8 }}>
                          <i
                            style={{
                              width: `${Math.max(3, pct)}%`,
                              background: a.isDefault
                                ? 'linear-gradient(90deg, #8B5CF6, #6D3DF5)'
                                : '#64748B',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Ledger Activity */}
            <div className="mc-card-table">
              <div className="mc-table-header">
                <div>
                  <h3>Recent Ledger Activity</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748B' }}>
                    Latest posted money movements across all accounts
                  </p>
                </div>
                <button
                  type="button"
                  className="fin-link-btn"
                  onClick={() => goSub('transactions')}
                >
                  <span>Full Ledger</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              {recent.length === 0 ? (
                <div style={{ padding: 20 }}>
                  <Empty text="No transactions yet" />
                </div>
              ) : (
                <>
                  <div className="mc-desktop-only mc-table-wrap">
                    <table className="mc-table">
                      <thead>
                        <tr>
                          <th>Entry</th>
                          <th>Type</th>
                          <th>Account</th>
                          <th style={{ textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recent.map((r: any) => {
                          const meta = ENTRY_TYPE_META[r.entryType] || {
                            label: r.entryType,
                            tone: 'gray' as const,
                          };
                          return (
                            <tr key={r._id}>
                              <td>
                                <div style={{ fontWeight: 650, color: '#0F172A' }}>
                                  {r.description || r.categoryName || r.entryType}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748B' }}>{fmtDate(r.date)}</div>
                              </td>
                              <td>
                                <Badge tone={meta.tone}>{meta.label}</Badge>
                              </td>
                              <td style={{ color: '#475569', fontSize: 12.5 }}>{nameOf(r.account)}</td>
                              <td style={{ textAlign: 'right' }}>
                                <span
                                  style={{
                                    fontWeight: 750,
                                    color: r.direction === 'in' ? '#059669' : '#DC2626',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {r.direction === 'in' ? '+' : '−'}
                                  {fmtMoney(r.amount, r.currency)}
                                </span>
                                <div style={{ fontSize: 11, color: '#94A3B8' }}>
                                  Bal {fmtMoney(r.balanceAfter, r.currency)}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mc-mobile-only">
                    <div className="mc-mobile-card-list">
                      {recent.map((r: any) => {
                        const meta = ENTRY_TYPE_META[r.entryType] || {
                          label: r.entryType,
                          tone: 'gray' as const,
                        };
                        return (
                          <div key={r._id} className="mc-mobile-card">
                            <div className="mc-mobile-card-header">
                              <div style={{ minWidth: 0 }}>
                                <div className="mc-mobile-card-title">
                                  {r.description || r.categoryName || r.entryType}
                                </div>
                                <div className="mc-mobile-card-sub">
                                  {fmtDate(r.date)} · {nameOf(r.account)}
                                </div>
                              </div>
                              <span
                                style={{
                                  fontWeight: 800,
                                  fontSize: 13.5,
                                  color: r.direction === 'in' ? '#059669' : '#DC2626',
                                  flexShrink: 0,
                                }}
                              >
                                {r.direction === 'in' ? '+' : '−'}
                                {fmtMoney(r.amount, r.currency)}
                              </span>
                            </div>
                            <div className="mc-mobile-card-body">
                              <div className="mc-mobile-card-row">
                                <span className="mc-mobile-card-label">Type</span>
                                <Badge tone={meta.tone}>{meta.label}</Badge>
                              </div>
                              <div className="mc-mobile-card-row">
                                <span className="mc-mobile-card-label">Balance After</span>
                                <span className="mc-mobile-card-value">
                                  {fmtMoney(r.balanceAfter, r.currency)}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {showAudit && <AuditLogModal onClose={() => setShowAudit(false)} />}
    </FinanceShell>
  );
};
