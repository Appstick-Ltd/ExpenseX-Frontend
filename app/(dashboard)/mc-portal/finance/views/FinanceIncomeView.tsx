'use client';
import React, { useMemo, useState } from 'react';
import {
  Ban,
  Coins,
  Download,
  Eye,
  FilterX,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  createFinIncome,
  getFinIncome,
  getFinPlayPreview,
  runFinPlaySync,
  updateFinIncome,
  voidFinIncome,
} from '../../../../helpers/backend';
import { showErrorToast } from '../../../../helpers/notification';
import {
  Badge,
  Empty,
  ErrorBanner,
  Field,
  FinanceKpiCard,
  FinancePageHeader,
  FinanceShell,
  FinanceTableSkeleton,
  Pager,
  ReasonSheet,
  SearchBox,
  Sheet,
  SubmitBtn,
  useAccounts,
  useCategories,
  useLoad,
  RowAction,
} from '../fin';
import { DistributionStrip } from '../FinanceCharts';
import {
  SOURCE_META,
  act,
  apiList,
  exportFinanceCsv,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  fromMinor,
  idOf,
  nameOf,
  toMinor,
  todayStr,
} from '../financeUtils';

const SOURCES = ['manual', 'google_play', 'stripe', 'credit_pack', 'other'];

function PlaySyncModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [fee, setFee] = useState('15');
  const [rates, setRates] = useState<Record<string, string>>({});
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const { data, loading, reload } = useLoad(
    () => getFinPlayPreview({ feePercent: fee, from, to }),
    [fee, from, to]
  );
  const p: any = data?.data;
  const acct = p?.account;
  const target = acct?.currency || 'USD';

  const totals = useMemo(() => {
    const list = p?.currencies || [];
    return {
      pending: list.reduce((s: number, c: any) => s + (c.pending || 0), 0),
      imported: list.reduce((s: number, c: any) => s + (c.imported || 0), 0),
      voids: list.reduce((s: number, c: any) => s + (c.refundedToVoid || 0), 0),
    };
  }, [p]);

  const run = async () => {
    const r: Record<string, number> = {};
    for (const c of p?.currencies || []) {
      if (c.currency === target) continue;
      const v = parseFloat(rates[c.currency] || '');
      if (c.pending > 0 && !(v > 0)) {
        return showErrorToast(`Enter FX rate for ${c.currency} → ${target}`);
      }
      if (v > 0) r[c.currency] = v;
    }
    setBusy(true);
    const res = await act(
      () =>
        runFinPlaySync({
          feePercent: parseFloat(fee) || 0,
          rates: r,
          from: from || undefined,
          to: to || undefined,
        }),
      'Google Play sync complete'
    );
    setBusy(false);
    if (res) {
      setResult(res.data);
      reload();
      onDone();
    }
  };

  return (
    <Sheet
      title="Google Play Revenue Sync"
      subtitle="Deduped import of in-app subscriptions & credit packs with automatic refund voids"
      onClose={onClose}
      maxWidth={620}
      footer={
        <>
          <button type="button" className="mc-btn-secondary" onClick={onClose}>
            Close
          </button>
          <SubmitBtn busy={busy} onClick={run}>
            Import Pending Orders
          </SubmitBtn>
        </>
      }
    >
      <div className="fin-note" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Smartphone size={15} />
          <strong>Safe Idempotent Import</strong>
        </div>
        Re-running never duplicates entries (deduped by <code>gp:orderId</code>). Store refunds are
        automatically voided via reversal.
        {acct && (
          <div style={{ marginTop: 4 }}>
            Destination Account: <strong>{acct.name}</strong> ({target})
          </div>
        )}
      </div>

      <div className="fin-two3" style={{ marginBottom: 6 }}>
        <Field label="Google Play Fee %">
          <input
            className="fin-input"
            inputMode="decimal"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </Field>
        <Field label="From Date">
          <input
            type="date"
            className="fin-input"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="To Date">
          <input
            type="date"
            className="fin-input"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
      </div>

      {p && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <Badge tone="purple">{totals.pending} Pending Import</Badge>
          <Badge tone="green">{totals.imported} Already Imported</Badge>
          {totals.voids > 0 && <Badge tone="red">{totals.voids} Refunds to Void</Badge>}
        </div>
      )}

      {loading && !p ? (
        <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 13, color: '#64748B' }}>
          Scanning Google Play orders…
        </div>
      ) : !p?.currencies?.length ? (
        <Empty text="No Google Play purchases found in range" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {p.currencies.map((c: any) => {
            const parsedRate = parseFloat(rates[c.currency] || '');
            const grossMajor = fromMinor(c.gross, c.currency);
            const feePctNum = Math.max(0, Math.min(100, parseFloat(fee) || 0));
            const estNetTarget =
              c.currency === target
                ? grossMajor * (1 - feePctNum / 100)
                : parsedRate > 0
                  ? grossMajor * parsedRate * (1 - feePctNum / 100)
                  : null;

            return (
              <div
                key={c.currency}
                style={{
                  border: '1px solid var(--mc-border)',
                  borderRadius: 12,
                  padding: '12px 14px',
                  background: '#FAFBFD',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 14, color: '#0F172A' }}>{c.currency}</strong>
                    <Badge tone={c.pending > 0 ? 'purple' : 'gray'}>{c.pending} pending</Badge>
                    {c.refundedToVoid > 0 && <Badge tone="red">{c.refundedToVoid} void</Badge>}
                  </div>
                  <strong style={{ fontSize: 13.5, color: '#059669' }}>
                    Gross {fmtMoney(c.gross, c.currency)}
                  </strong>
                </div>

                <div style={{ fontSize: 12, color: '#64748B', marginBottom: c.currency !== target ? 10 : 0 }}>
                  {c.count} total orders · {c.imported} imported
                  {c.appStore ? ` · ${c.appStore} App Store skipped` : ''}
                </div>

                {c.currency !== target && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <Field label={`FX Rate: 1 ${c.currency} = ? ${target}`}>
                        <input
                          className="fin-input"
                          inputMode="decimal"
                          placeholder={`e.g. 0.0082`}
                          value={rates[c.currency] || ''}
                          onChange={(e) => setRates({ ...rates, [c.currency]: e.target.value })}
                        />
                      </Field>
                    </div>
                    {estNetTarget !== null && (
                      <div style={{ fontSize: 12, fontWeight: 650, color: '#059669', marginTop: 12 }}>
                        Est. Net ≈ {estNetTarget.toFixed(2)} {target}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {result && (
        <div className="fin-note" style={{ marginTop: 14 }}>
          <strong>Sync Summary:</strong> Imported <b>{result.imported}</b>, voided{' '}
          <b>{result.voided}</b>, skipped <b>{result.skipped?.length || 0}</b>, remaining{' '}
          <b>{result.remaining}</b>.
          {result.skipped?.length > 0 && (
            <ul>
              {result.skipped.slice(0, 5).map((s: any, idx: number) => (
                <li key={idx}>
                  {typeof s === 'string' ? s : `${s.transactionId}: ${s.reason}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}

export const FinanceIncomeView: React.FC<{ onSubTabChange?: (tab: string) => void }> = ({
  onSubTabChange,
}) => {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState({
    search: '',
    category: '',
    source: '',
    status: '',
    from: '',
    to: '',
  });
  const setFilter = (k: string, v: string) => {
    setPage(1);
    setQ((prev) => ({ ...prev, [k]: v }));
  };
  const resetFilters = () => {
    setPage(1);
    setQ({ search: '', category: '', source: '', status: '', from: '', to: '' });
  };
  const hasFilters = Object.values(q).some(Boolean);

  const { categories } = useCategories('income');
  const { accounts, defaultAccount } = useAccounts();

  const queryParams = useMemo(() => {
    const p: Record<string, any> = { page, limit: 20 };
    Object.entries(q).forEach(([k, v]) => {
      if (v) p[k] = v;
    });
    return p;
  }, [page, q]);

  const { data, loading, error, reload } = useLoad(
    () => getFinIncome(queryParams),
    [JSON.stringify(queryParams)]
  );
  const listRes = useMemo(() => apiList(data), [data]);
  const items = listRes.items;
  const meta = listRes.meta;
  const summary = listRes.summary;

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [inspecting, setInspecting] = useState<any>(null);
  const [sync, setSync] = useState(false);
  const [voiding, setVoiding] = useState<any>(null);
  const [f, setF] = useState<any>({});
  const [editForm, setEditForm] = useState<any>({});
  const [busy, setBusy] = useState(false);

  const defaultCur = defaultAccount?.currency || 'USD';
  const grossSummary = summary?.gross ?? 0;
  const feeSummary = summary?.fee ?? 0;
  const netSummary = summary?.net ?? 0;
  const feeRatePct = grossSummary > 0 ? ((feeSummary / grossSummary) * 100).toFixed(1) : '0.0';
  const retentionPct = grossSummary > 0 ? ((netSummary / grossSummary) * 100).toFixed(1) : '100.0';

  const sourceSegments = useMemo(() => {
    const map: Record<string, number> = {};
    items
      .filter((i) => i.status === 'posted')
      .forEach((i) => {
        const s = i.source || 'other';
        map[s] = (map[s] || 0) + (i.amount || 0);
      });
    const colors: Record<string, string> = {
      google_play: '#10B981',
      credit_pack: '#6D3DF5',
      stripe: '#0EA5E9',
      manual: '#64748B',
      other: '#F59E0B',
    };
    return Object.entries(map).map(([k, val]) => ({
      label: SOURCE_META[k]?.label || k,
      value: val,
      color: colors[k] || '#94A3B8',
      formatted: fmtMoney(val, defaultCur),
    }));
  }, [items, defaultCur]);

  const openNew = () => {
    setF({
      category: '',
      account: '',
      gross: '',
      fee: '0',
      date: todayStr(),
      source: 'manual',
      description: '',
      reference: '',
      externalId: '',
      fxOn: false,
      origCur: 'USD',
      origAmt: '',
      fxRate: '',
    });
    setAdding(true);
  };

  const openEdit = (item: any) => {
    setEditing(item);
    setEditForm({
      category: idOf(item.category),
      description: item.description || '',
      reference: item.reference || '',
      notes: item.notes || '',
    });
  };

  const acc = accounts.find((a) => a._id === (f.account || defaultAccount?._id));
  const cur = acc?.currency || 'USD';
  const gross = toMinor(f.gross, cur);
  const fee = toMinor(f.fee, cur);
  const net = gross - fee;

  const saveNew = async () => {
    if (!f.category) return showErrorToast('Category is required');
    if (!(gross > 0) || fee < 0 || net <= 0) return showErrorToast('Gross must exceed fee');
    const body: any = {
      category: f.category,
      grossAmount: gross,
      feeAmount: fee,
      amount: net,
      date: f.date,
      source: f.source,
      description: f.description || undefined,
      reference: f.reference || undefined,
      externalId: f.externalId || undefined,
    };
    if (f.account) body.account = f.account;
    if (f.fxOn) {
      const r = parseFloat(f.fxRate);
      const oa = toMinor(f.origAmt, f.origCur);
      if (!(r > 0) || !(oa > 0)) return showErrorToast('Enter original amount and FX rate');
      Object.assign(body, {
        originalCurrency: f.origCur.toUpperCase(),
        originalAmount: oa,
        fxRate: r,
      });
    }
    setBusy(true);
    const res = await act(() => createFinIncome(body), 'Income recorded');
    setBusy(false);
    if (res) {
      setAdding(false);
      reload();
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    const res = await act(
      () =>
        updateFinIncome(editing._id, {
          category: editForm.category || undefined,
          description: editForm.description,
          reference: editForm.reference,
          notes: editForm.notes,
        }),
      'Income metadata updated'
    );
    setBusy(false);
    if (res) {
      setEditing(null);
      reload();
    }
  };

  const exportCsv = () => {
    if (items.length === 0) return;
    const rows = items.map((i) => [
      fmtDate(i.date),
      i.description || nameOf(i.category),
      nameOf(i.category),
      SOURCE_META[i.source]?.label || i.source,
      nameOf(i.account),
      fromMinor(i.grossAmount ?? i.amount, i.currency),
      fromMinor(i.feeAmount || 0, i.currency),
      fromMinor(i.amount, i.currency),
      i.currency,
      i.status,
      i.externalId || i.reference || '',
    ]);
    exportFinanceCsv(
      'ExpenseX_Platform_Income',
      ['Date', 'Description', 'Category', 'Source', 'Account', 'Gross', 'Fee', 'Net', 'Currency', 'Status', 'Ref/OrderID'],
      rows
    );
  };

  return (
    <FinanceShell activeTab="income" onSubTabChange={onSubTabChange}>
      <FinancePageHeader
        title="Platform Income"
        sub="Track gross collections, store/gateway fees, FX conversions, and net settlements."
        badge={meta ? `${meta.total} Entries` : undefined}
        icon={<TrendingUp size={21} />}
        action={
          <>
            <button type="button" className="mc-btn-secondary" onClick={() => setSync(true)}>
              <Smartphone size={14} />
              <span>Google Play Sync</span>
            </button>
            <button
              type="button"
              className="mc-btn-secondary"
              onClick={exportCsv}
              disabled={items.length === 0}
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
            <button type="button" className="mc-btn-secondary" onClick={reload} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin-animate' : ''} />
              <span>Refresh</span>
            </button>
            <button type="button" className="mc-btn-accent" onClick={openNew}>
              <Plus size={15} />
              <span>Record Income</span>
            </button>
          </>
        }
      />

      {/* KPI Cards */}
      {summary && (
        <div className="mc-overview-kpi-grid" style={{ marginBottom: 0 }}>
          <FinanceKpiCard
            label="Posted Gross Revenue"
            value={fmtMoney(grossSummary, defaultCur)}
            sub="Total before store & gateway fees"
            icon={<Coins size={21} />}
            iconBg="#EEF2FF"
            iconColor="#6D3DF5"
          />
          <FinanceKpiCard
            label="Platform & Gateway Fees"
            value={fmtMoney(feeSummary, defaultCur)}
            sub="Deducted before settlement"
            pill={{ text: `${feeRatePct}% avg fee`, tone: 'amber' }}
            icon={<Percent size={21} />}
            iconBg="#FFFBEB"
            iconColor="#D97706"
          />
          <FinanceKpiCard
            label="Net Credited"
            value={fmtMoney(netSummary, defaultCur)}
            sub="Actual cash settled into accounts"
            pill={{ text: `${retentionPct}% retained`, tone: 'green' }}
            icon={<Wallet size={21} />}
            iconBg="#ECFDF5"
            iconColor="#059669"
          />
          <FinanceKpiCard
            label="Filtered Records"
            value={(meta?.total ?? items.length).toLocaleString()}
            sub={`Page ${meta?.page ?? 1} of ${meta?.totalPages ?? 1}`}
            icon={<TrendingUp size={21} />}
            iconBg="#F5F3FF"
            iconColor="#7C3AED"
          />
        </div>
      )}

      {/* Visual Breakdown Strip */}
      {(grossSummary > 0 || sourceSegments.length > 0) && (
        <div className="fin-two-col">
          {grossSummary > 0 && (
            <DistributionStrip
              title="Gross → Net Retention"
              subtitle={`${retentionPct}% kept`}
              segments={[
                { label: 'Net Settled', value: netSummary, color: '#10B981', formatted: fmtMoney(netSummary, defaultCur) },
                { label: 'Fees', value: feeSummary, color: '#F59E0B', formatted: fmtMoney(feeSummary, defaultCur) },
              ]}
            />
          )}
          {sourceSegments.length > 0 && (
            <DistributionStrip
              title="Source Mix (This Page)"
              segments={sourceSegments}
            />
          )}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="fin-toolbar-card">
        <div className="fin-filters-grid">
          <SearchBox
            value={q.search}
            onChange={(v) => setFilter('search', v)}
            placeholder="Search description, ref, order ID…"
          />
          <select
            className="fin-input"
            value={q.category}
            onChange={(e) => setFilter('category', e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="fin-input"
            value={q.source}
            onChange={(e) => setFilter('source', e.target.value)}
          >
            <option value="">All Sources</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_META[s]?.label || s}
              </option>
            ))}
          </select>
          <select
            className="fin-input"
            value={q.status}
            onChange={(e) => setFilter('status', e.target.value)}
          >
            <option value="">Any Status</option>
            <option value="posted">Posted</option>
            <option value="void">Void</option>
          </select>
          <input
            type="date"
            className="fin-input"
            aria-label="From date"
            value={q.from}
            onChange={(e) => setFilter('from', e.target.value)}
          />
          <input
            type="date"
            className="fin-input"
            aria-label="To date"
            value={q.to}
            onChange={(e) => setFilter('to', e.target.value)}
          />
          {hasFilters && (
            <button type="button" className="mc-btn-secondary" onClick={resetFilters}>
              <FilterX size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Table / Mobile Cards */}
      {error && !data ? (
        <ErrorBanner message={error} onRetry={reload} />
      ) : loading && !data ? (
        <FinanceTableSkeleton
          rows={6}
          columns={[
            { width: 100 },
            { width: 200, hasSubtitle: true },
            { width: 90, isBadge: true },
            { width: 110 },
            { width: 120 },
            { width: 100 },
            { width: 80, align: 'right' },
          ]}
        />
      ) : items.length === 0 ? (
        <Empty
          text="No income entries found"
          sub={hasFilters ? 'Try clearing or widening your search filters.' : 'Record manual income or run Google Play Sync to populate revenue.'}
          action={
            hasFilters ? (
              <button type="button" className="mc-btn-secondary" onClick={resetFilters}>
                Clear Filters
              </button>
            ) : (
              <button type="button" className="mc-btn-accent" onClick={openNew}>
                <Plus size={14} />
                <span>Record Income</span>
              </button>
            )
          }
        />
      ) : (
        <div className="mc-card-table">
          {/* Desktop Table */}
          <div className="mc-desktop-only mc-table-wrap">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description &amp; Category</th>
                  <th>Source</th>
                  <th>Account</th>
                  <th>Gross / Fee</th>
                  <th style={{ textAlign: 'right' }}>Net Credited</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const sMeta = SOURCE_META[i.source] || { label: i.source || 'Manual', tone: 'gray' as const };
                  const isVoid = i.status === 'void';
                  return (
                    <tr key={i._id} style={{ opacity: isVoid ? 0.6 : 1 }}>
                      <td style={{ whiteSpace: 'nowrap', color: '#475569', fontSize: 12.5 }}>
                        {fmtDate(i.date)}
                      </td>
                      <td>
                        <div
                          style={{
                            fontWeight: 650,
                            color: '#0F172A',
                            textDecoration: isVoid ? 'line-through' : 'none',
                          }}
                        >
                          {i.description || nameOf(i.category)}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748B' }}>
                          {nameOf(i.category)}
                          {i.externalId ? ` · ${i.externalId}` : i.reference ? ` · Ref ${i.reference}` : ''}
                        </div>
                      </td>
                      <td>
                        <Badge tone={sMeta.tone}>{sMeta.label}</Badge>
                      </td>
                      <td style={{ fontSize: 12.5, color: '#475569' }}>{nameOf(i.account)}</td>
                      <td style={{ fontSize: 12, color: '#64748B', whiteSpace: 'nowrap' }}>
                        <div>Gross {fmtMoney(i.grossAmount ?? i.amount, i.currency)}</div>
                        {(i.feeAmount > 0 || i.originalCurrency) && (
                          <div style={{ fontSize: 11, color: '#94A3B8' }}>
                            {i.feeAmount > 0 ? `Fee ${fmtMoney(i.feeAmount, i.currency)}` : ''}
                            {i.originalCurrency
                              ? `${i.feeAmount > 0 ? ' · ' : ''}${fmtMoney(i.originalAmount, i.originalCurrency)} @ ${i.fxRate}`
                              : ''}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <strong style={{ color: isVoid ? '#94A3B8' : '#059669', fontSize: 13.5 }}>
                          +{fmtMoney(i.amount, i.currency)}
                        </strong>
                      </td>
                      <td>
                        <Badge tone={isVoid ? 'red' : 'green'}>{isVoid ? 'Void' : 'Posted'}</Badge>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div className="fin-row-actions">
                          <RowAction icon={<Eye size={14} />} label="Inspect details" onClick={() => setInspecting(i)} />
                          <RowAction icon={<Pencil size={14} />} label="Edit" onClick={() => openEdit(i)} disabledReason={isVoid ? 'Voided entries are locked and cannot be edited.' : undefined} />
                          <RowAction danger icon={<Ban size={14} />} label="Delete (void) income" onClick={() => setVoiding(i)} disabledReason={isVoid ? 'Already voided — cannot be deleted/voided again.' : undefined} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="mc-mobile-only">
            <div className="mc-mobile-card-list">
              {items.map((i) => {
                const sMeta = SOURCE_META[i.source] || { label: i.source || 'Manual', tone: 'gray' as const };
                const isVoid = i.status === 'void';
                return (
                  <div key={i._id} className="mc-mobile-card" style={{ opacity: isVoid ? 0.65 : 1 }}>
                    <div className="mc-mobile-card-header">
                      <div style={{ minWidth: 0 }}>
                        <div
                          className="mc-mobile-card-title"
                          style={{ textDecoration: isVoid ? 'line-through' : 'none' }}
                        >
                          {i.description || nameOf(i.category)}
                        </div>
                        <div className="mc-mobile-card-sub">
                          {fmtDate(i.date)} · {nameOf(i.category)}
                        </div>
                      </div>
                      <strong style={{ color: isVoid ? '#94A3B8' : '#059669', fontSize: 14 }}>
                        +{fmtMoney(i.amount, i.currency)}
                      </strong>
                    </div>
                    <div className="mc-mobile-card-body">
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Source</span>
                        <Badge tone={sMeta.tone}>{sMeta.label}</Badge>
                      </div>
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Account</span>
                        <span className="mc-mobile-card-value">{nameOf(i.account)}</span>
                      </div>
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Gross / Fee</span>
                        <span className="mc-mobile-card-value">
                          {fmtMoney(i.grossAmount ?? i.amount, i.currency)} / {fmtMoney(i.feeAmount || 0, i.currency)}
                        </span>
                      </div>
                    </div>
                    <div className="mc-mobile-card-actions">
                      <button type="button" className="mc-mobile-card-btn" onClick={() => setInspecting(i)}>
                        <Eye size={13} /> Details
                      </button>
                      <button type="button" className="mc-mobile-card-btn" disabled={isVoid} title={isVoid ? "Voided entries cannot be edited" : undefined} onClick={() => openEdit(i)}>
                        <Pencil size={13} /> Edit
                      </button>
                      <button type="button" className="mc-mobile-card-btn danger" disabled={isVoid} title={isVoid ? "Already voided — cannot be deleted" : undefined} onClick={() => setVoiding(i)}>
                        <Ban size={13} /> Void
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <Pager meta={meta} onPage={setPage} />
        </div>
      )}

      {sync && <PlaySyncModal onClose={() => setSync(false)} onDone={reload} />}

      {/* Record New Income Modal */}
      {adding && (
        <Sheet
          title="Record Platform Income"
          subtitle="Posts net credit directly to the selected account and central ledger"
          onClose={() => setAdding(false)}
          footer={
            <>
              <button type="button" className="mc-btn-secondary" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <SubmitBtn busy={busy} onClick={saveNew}>
                Record Income
              </SubmitBtn>
            </>
          }
        >
          <div className="fin-two">
            <Field label="Category *">
              <select
                className="fin-input"
                value={f.category}
                onChange={(e) => setF({ ...f, category: e.target.value })}
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Account">
              <select
                className="fin-input"
                value={f.account}
                onChange={(e) => setF({ ...f, account: e.target.value })}
              >
                <option value="">Default{defaultAccount ? ` (${defaultAccount.name})` : ''}</option>
                {accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name} · {a.currency}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="fin-two">
            <Field label={`Gross (${cur}) *`}>
              <input
                className="fin-input"
                inputMode="decimal"
                placeholder="0.00"
                value={f.gross}
                onChange={(e) => setF({ ...f, gross: e.target.value })}
              />
            </Field>
            <Field label={`Fee (${cur})`}>
              <input
                className="fin-input"
                inputMode="decimal"
                value={f.fee}
                onChange={(e) => setF({ ...f, fee: e.target.value })}
              />
            </Field>
          </div>

          <div className="fin-note">
            Net credited to account: <strong>{fmtMoney(Math.max(net, 0), cur)}</strong>
          </div>

          <div className="fin-two">
            <Field label="Date">
              <input
                type="date"
                className="fin-input"
                value={f.date}
                onChange={(e) => setF({ ...f, date: e.target.value })}
              />
            </Field>
            <Field label="Source">
              <select
                className="fin-input"
                value={f.source}
                onChange={(e) => setF({ ...f, source: e.target.value })}
              >
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_META[s]?.label || s}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Description">
            <input
              className="fin-input"
              placeholder="e.g. Stripe May payout, Pro yearly batch"
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>

          <div className="fin-two">
            <Field label="Reference">
              <input
                className="fin-input"
                placeholder="Invoice / payout ref"
                value={f.reference}
                onChange={(e) => setF({ ...f, reference: e.target.value })}
              />
            </Field>
            <Field label="External / Order ID" hint="Optional dedupe key">
              <input
                className="fin-input"
                value={f.externalId}
                onChange={(e) => setF({ ...f, externalId: e.target.value })}
              />
            </Field>
          </div>

          <label className="fin-check">
            <input
              type="checkbox"
              checked={f.fxOn}
              onChange={(e) => setF({ ...f, fxOn: e.target.checked })}
            />
            <span>Received in another currency (FX conversion metadata)</span>
          </label>

          {f.fxOn && (
            <div className="fin-two3">
              <Field label="Orig. Currency">
                <input
                  className="fin-input"
                  maxLength={3}
                  value={f.origCur}
                  onChange={(e) => setF({ ...f, origCur: e.target.value.toUpperCase() })}
                />
              </Field>
              <Field label="Orig. Amount">
                <input
                  className="fin-input"
                  inputMode="decimal"
                  value={f.origAmt}
                  onChange={(e) => setF({ ...f, origAmt: e.target.value })}
                />
              </Field>
              <Field label="FX Rate">
                <input
                  className="fin-input"
                  inputMode="decimal"
                  value={f.fxRate}
                  onChange={(e) => setF({ ...f, fxRate: e.target.value })}
                />
              </Field>
            </div>
          )}
        </Sheet>
      )}

      {/* Edit Income Metadata Modal */}
      {editing && (
        <Sheet
          title="Edit Income Metadata"
          subtitle="Amount and account are ledger-locked; category & notes can be updated safely"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="mc-btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <SubmitBtn busy={busy} onClick={saveEdit}>
                Save Changes
              </SubmitBtn>
            </>
          }
        >
          <Field label="Category">
            <select
              className="fin-input"
              value={editForm.category}
              onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Description">
            <input
              className="fin-input"
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            />
          </Field>
          <Field label="Reference">
            <input
              className="fin-input"
              value={editForm.reference}
              onChange={(e) => setEditForm({ ...editForm, reference: e.target.value })}
            />
          </Field>
          <Field label="Internal Notes">
            <textarea
              className="fin-input"
              style={{ height: 'auto', minHeight: 76, padding: '10px 12px' }}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </Field>
        </Sheet>
      )}

      {/* Inspect Income Detail Modal */}
      {inspecting && (
        <Sheet
          title="Income Settlement Details"
          subtitle={`Recorded ${fmtDateTime(inspecting.createdAt)}`}
          onClose={() => setInspecting(null)}
          footer={
            <button type="button" className="mc-btn-secondary" onClick={() => setInspecting(null)}>
              Close
            </button>
          }
        >
          <div className="fin-detail-grid">
            <div className="fin-detail-item">
              <span>Net Credited</span>
              <strong style={{ color: '#059669' }}>
                +{fmtMoney(inspecting.amount, inspecting.currency)}
              </strong>
            </div>
            <div className="fin-detail-item">
              <span>Gross / Fee</span>
              <strong>
                {fmtMoney(inspecting.grossAmount ?? inspecting.amount, inspecting.currency)} /{' '}
                {fmtMoney(inspecting.feeAmount || 0, inspecting.currency)}
              </strong>
            </div>
            <div className="fin-detail-item">
              <span>Category</span>
              <strong>{nameOf(inspecting.category)}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Account</span>
              <strong>{nameOf(inspecting.account)}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Source</span>
              <strong>{SOURCE_META[inspecting.source]?.label || inspecting.source}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Status</span>
              <Badge tone={inspecting.status === 'void' ? 'red' : 'green'}>
                {inspecting.status}
              </Badge>
            </div>
            {inspecting.originalCurrency && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>FX Conversion</span>
                <strong>
                  {fmtMoney(inspecting.originalAmount, inspecting.originalCurrency)} @{' '}
                  {inspecting.fxRate} → {inspecting.currency}
                </strong>
              </div>
            )}
            {inspecting.externalId && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>External Order ID</span>
                <strong style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>
                  {inspecting.externalId}
                </strong>
              </div>
            )}
            {inspecting.reference && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>Reference</span>
                <strong>{inspecting.reference}</strong>
              </div>
            )}
            {inspecting.description && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>Description</span>
                <strong>{inspecting.description}</strong>
              </div>
            )}
            {inspecting.notes && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>Notes</span>
                <strong>{inspecting.notes}</strong>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {voiding && (
        <ReasonSheet
          title="Void Income Entry"
          onClose={() => setVoiding(null)}
          onSubmit={async (reason) => {
            if (await act(() => voidFinIncome(idOf(voiding), { reason }), 'Income voided')) {
              setVoiding(null);
              reload();
            }
          }}
        />
      )}
    </FinanceShell>
  );
};
