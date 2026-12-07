'use client';
import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Eye,
  FilterX,
  History,
  Layers,
  Plus,
  RefreshCw,
  Pencil,
  Undo2,
  AlertTriangle,
} from 'lucide-react';
import {
  createFinAdjustment,
  createFinTransfer,
  getFinLedger,
  reverseFinLedger,
} from '../../../../helpers/backend';
import { showErrorToast } from '../../../../helpers/notification';
import {
  AuditLogModal,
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
  RowAction,
  SearchBox,
  Sheet,
  SubmitBtn,
  useAccounts,
  useLoad,
} from '../fin';
import { DistributionStrip } from '../FinanceCharts';
import {
  ENTRY_TYPE_META,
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

const ENTRY_TYPES = ['income', 'expense', 'transfer', 'adjustment', 'reversal'] as const;

export const FinanceTransactionsView: React.FC<{ onSubTabChange?: (tab: string) => void }> = ({
  onSubTabChange,
}) => {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState({
    search: '',
    account: '',
    entryType: '',
    direction: '',
    from: '',
    to: '',
  });
  const setFilter = (k: string, v: string) => {
    setPage(1);
    setQ((prev) => ({ ...prev, [k]: v }));
  };
  const resetFilters = () => {
    setPage(1);
    setQ({ search: '', account: '', entryType: '', direction: '', from: '', to: '' });
  };
  const hasFilters = Object.values(q).some(Boolean);

  const { accounts, defaultAccount } = useAccounts();

  const params = useMemo(() => {
    const p: Record<string, any> = { page, limit: 25, sort: 'date' };
    Object.entries(q).forEach(([k, v]) => {
      if (v) p[k] = v;
    });
    return p;
  }, [page, q]);

  const { data, loading, error, reload } = useLoad(
    () => getFinLedger(params),
    [JSON.stringify(params)]
  );
  const { items, meta, summary } = apiList(data);

  const [mode, setMode] = useState<'adj' | 'tr' | null>(null);
  const [rev, setRev] = useState<any>(null);
  const [inspecting, setInspecting] = useState<any>(null);
  const [showAudit, setShowAudit] = useState(false);
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);

  const scopedCur =
    accounts.find((a) => a._id === q.account)?.currency || defaultAccount?.currency || 'USD';

  const openModal = (m: 'adj' | 'tr') => {
    const first = accounts[0];
    const secondSameCur = accounts.find((a) => a._id !== first?._id && a.currency === first?.currency);
    setF({
      account: first?._id || '',
      from: first?._id || '',
      to: secondSameCur?._id || '',
      direction: 'in',
      amount: '',
      date: todayStr(),
      description: '',
    });
    setMode(m);
  };

  const fromAcc = accounts.find((a) => a._id === f.from);
  const toAcc = accounts.find((a) => a._id === f.to);
  const currencyMismatch =
    mode === 'tr' && fromAcc && toAcc && fromAcc.currency !== toAcc.currency;

  const save = async () => {
    setBusy(true);
    let res;
    if (mode === 'adj') {
      const a = accounts.find((x) => x._id === f.account);
      const amount = toMinor(f.amount, a?.currency || 'USD');
      if (!(amount > 0) || (f.description || '').trim().length < 3) {
        setBusy(false);
        return showErrorToast('Amount and a reason (3+ chars) are required');
      }
      res = await act(
        () =>
          createFinAdjustment({
            account: f.account,
            direction: f.direction,
            amount,
            date: f.date,
            description: f.description.trim(),
          }),
        'Adjustment posted'
      );
    } else {
      const a = accounts.find((x) => x._id === f.from);
      const amount = toMinor(f.amount, a?.currency || 'USD');
      if (!(amount > 0) || !f.to || f.to === f.from) {
        setBusy(false);
        return showErrorToast('Choose two different accounts and a valid amount');
      }
      if (currencyMismatch) {
        setBusy(false);
        return showErrorToast('Transfers must be between accounts in the same currency');
      }
      res = await act(
        () =>
          createFinTransfer({
            from: f.from,
            to: f.to,
            amount,
            date: f.date,
            description: f.description || undefined,
          }),
        'Transfer posted'
      );
    }
    setBusy(false);
    if (res) {
      setMode(null);
      reload();
    }
  };

  const exportCsv = () => {
    if (items.length === 0) return;
    const rows = items.map((r) => [
      fmtDate(r.date),
      r.entryType,
      r.direction,
      r.description || r.categoryName || r.entryType,
      nameOf(r.account),
      fromMinor(r.amount, r.currency),
      fromMinor(r.balanceAfter, r.currency),
      r.currency,
      r.reversedBy ? 'Reversed' : r.reversalOf ? 'Reversal' : 'Active',
      r.externalId || '',
    ]);
    exportFinanceCsv(
      'ExpenseX_Central_Ledger',
      ['Date', 'Type', 'Direction', 'Description', 'Account', 'Amount', 'BalanceAfter', 'Currency', 'Status', 'ExternalID'],
      rows
    );
  };

  return (
    <FinanceShell activeTab="transactions" onSubTabChange={onSubTabChange}>
      <FinancePageHeader
        title="Transactions & Central Ledger"
        sub="Immutable append-only record of every money movement with running balance after."
        badge={meta ? `${meta.total} Rows` : undefined}
        icon={<ArrowLeftRight size={21} />}
        action={
          <>
            <button type="button" className="mc-btn-secondary" onClick={() => setShowAudit(true)}>
              <History size={14} />
              <span>Audit Log</span>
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
            <button type="button" className="mc-btn-secondary" onClick={() => openModal('tr')}>
              <ArrowLeftRight size={14} />
              <span>Transfer</span>
            </button>
            <button type="button" className="mc-btn-accent" onClick={() => openModal('adj')}>
              <Plus size={15} />
              <span>Adjustment</span>
            </button>
          </>
        }
      />

      {/* KPI Cards */}
      {summary && (
        <div className="mc-overview-kpi-grid" style={{ marginBottom: 0 }}>
          <FinanceKpiCard
            label="Filtered Inflow"
            value={fmtMoney(summary.inflow, scopedCur)}
            sub="Total incoming ledger volume"
            icon={<ArrowDownLeft size={21} />}
            iconBg="#ECFDF5"
            iconColor="#059669"
          />
          <FinanceKpiCard
            label="Filtered Outflow"
            value={fmtMoney(summary.outflow, scopedCur)}
            sub="Total outgoing ledger volume"
            icon={<ArrowUpRight size={21} />}
            iconBg="#FEF2F2"
            iconColor="#DC2626"
          />
          <FinanceKpiCard
            label="Net Movement"
            value={`${summary.net >= 0 ? '+' : ''}${fmtMoney(summary.net, scopedCur)}`}
            sub="Inflow minus outflow"
            pill={{ text: summary.net >= 0 ? 'Positive' : 'Negative', tone: summary.net >= 0 ? 'green' : 'red' }}
            icon={<Activity size={21} />}
            iconBg="#F5F3FF"
            iconColor="#6D3DF5"
          />
          <FinanceKpiCard
            label="Total Ledger Rows"
            value={(meta?.total ?? items.length).toLocaleString()}
            sub={`Page ${meta?.page ?? 1} of ${meta?.totalPages ?? 1}`}
            icon={<Layers size={21} />}
            iconBg="#EEF2FF"
            iconColor="#4F46E5"
          />
        </div>
      )}

      {/* Flow Split Visual */}
      {summary && (summary.inflow > 0 || summary.outflow > 0) && (
        <DistributionStrip
          title="Inflow vs Outflow Ratio (Filtered)"
          segments={[
            { label: 'Inflow', value: summary.inflow, color: '#10B981', formatted: fmtMoney(summary.inflow, scopedCur) },
            { label: 'Outflow', value: summary.outflow, color: '#EF4444', formatted: fmtMoney(summary.outflow, scopedCur) },
          ]}
        />
      )}

      {/* Quick Entry Type Filter Strip + Controls */}
      <div className="fin-toolbar-card">
        <div className="fin-preset-row">
          <button
            type="button"
            className={`fin-preset-btn ${q.entryType === '' ? 'on' : ''}`}
            onClick={() => setFilter('entryType', '')}
          >
            All Types
          </button>
          {ENTRY_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`fin-preset-btn ${q.entryType === t ? 'on' : ''}`}
              onClick={() => setFilter('entryType', q.entryType === t ? '' : t)}
            >
              {ENTRY_TYPE_META[t]?.label || t}
            </button>
          ))}
        </div>

        <div className="fin-filters-grid">
          <SearchBox
            value={q.search}
            onChange={(v) => setFilter('search', v)}
            placeholder="Search description, category, order ID…"
          />
          <select
            className="fin-input"
            value={q.account}
            onChange={(e) => setFilter('account', e.target.value)}
          >
            <option value="">All Accounts</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
          <select
            className="fin-input"
            value={q.direction}
            onChange={(e) => setFilter('direction', e.target.value)}
          >
            <option value="">In &amp; Out</option>
            <option value="in">Money In</option>
            <option value="out">Money Out</option>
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
          <button type="button" className="mc-btn-secondary" onClick={reload} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin-animate' : ''} />
          </button>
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
          rows={7}
          columns={[
            { width: 95 },
            { width: 90, isBadge: true },
            { width: 230, hasSubtitle: true },
            { width: 120 },
            { width: 100, align: 'right' },
            { width: 100, align: 'right' },
            { width: 75, align: 'right' },
          ]}
        />
      ) : items.length === 0 ? (
        <Empty
          text="No ledger transactions found"
          sub={hasFilters ? 'Try clearing some filters to see earlier entries.' : 'Ledger entries appear automatically when income, expenses, transfers, or adjustments are posted.'}
          action={
            hasFilters ? (
              <button type="button" className="mc-btn-secondary" onClick={resetFilters}>
                Clear Filters
              </button>
            ) : undefined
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
                  <th>Type</th>
                  <th>Description &amp; Category</th>
                  <th>Account</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Balance After</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => {
                  const tMeta = ENTRY_TYPE_META[r.entryType] || {
                    label: r.entryType,
                    tone: 'gray' as const,
                  };
                  const isReversed = Boolean(r.reversedBy);
                  const isReversal = Boolean(r.reversalOf) || r.entryType === 'reversal';
                  return (
                    <tr key={r._id} style={{ opacity: isReversed ? 0.6 : 1 }}>
                      <td style={{ whiteSpace: 'nowrap', color: '#475569', fontSize: 12.5 }}>
                        {fmtDate(r.date)}
                      </td>
                      <td>
                        <Badge tone={tMeta.tone}>{tMeta.label}</Badge>
                      </td>
                      <td>
                        <div
                          style={{
                            fontWeight: 650,
                            color: '#0F172A',
                            textDecoration: isReversed ? 'line-through' : 'none',
                          }}
                        >
                          {r.description || r.categoryName || r.entryType}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748B' }}>
                          {r.categoryName || r.refModel || 'Central Ledger'}
                          {r.externalId ? ` · ${r.externalId}` : ''}
                        </div>
                      </td>
                      <td style={{ fontSize: 12.5, color: '#475569' }}>{nameOf(r.account)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <strong
                          style={{
                            color: r.direction === 'in' ? '#059669' : '#DC2626',
                            fontSize: 13.5,
                          }}
                        >
                          {r.direction === 'in' ? '+' : '−'}
                          {fmtMoney(r.amount, r.currency)}
                        </strong>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600, color: '#334155', fontSize: 12.5 }}>
                        {fmtMoney(r.balanceAfter, r.currency)}
                      </td>
                      <td>
                        {isReversed ? (
                          <Badge tone="gray">Reversed</Badge>
                        ) : isReversal ? (
                          <Badge tone="amber">Reversal</Badge>
                        ) : (
                          <Badge tone="green">Active</Badge>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div className="fin-row-actions">
                          <RowAction icon={<Eye size={14} />} label="Inspect details" onClick={() => setInspecting(r)} />
                          <RowAction
                            icon={<Pencil size={14} />}
                            label="Edit"
                            disabledReason="Ledger entries are immutable and cannot be edited. Reverse the entry and post a new one instead."
                          />
                          <RowAction
                            danger
                            icon={<Undo2 size={14} />}
                            label="Reverse (delete) entry"
                            onClick={() => setRev(r)}
                            disabledReason={
                              isReversed
                                ? 'Already reversed — cannot be reversed again.'
                                : isReversal
                                ? 'This is a reversal entry and cannot be reversed or deleted.'
                                : undefined
                            }
                          />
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
              {items.map((r) => {
                const tMeta = ENTRY_TYPE_META[r.entryType] || {
                  label: r.entryType,
                  tone: 'gray' as const,
                };
                const isReversed = Boolean(r.reversedBy);
                const isReversal = Boolean(r.reversalOf) || r.entryType === 'reversal';
                return (
                  <div key={r._id} className="mc-mobile-card" style={{ opacity: isReversed ? 0.65 : 1 }}>
                    <div className="mc-mobile-card-header">
                      <div style={{ minWidth: 0 }}>
                        <div
                          className="mc-mobile-card-title"
                          style={{ textDecoration: isReversed ? 'line-through' : 'none' }}
                        >
                          {r.description || r.categoryName || r.entryType}
                        </div>
                        <div className="mc-mobile-card-sub">
                          {fmtDate(r.date)} · {nameOf(r.account)}
                        </div>
                      </div>
                      <strong
                        style={{
                          color: r.direction === 'in' ? '#059669' : '#DC2626',
                          fontSize: 14,
                        }}
                      >
                        {r.direction === 'in' ? '+' : '−'}
                        {fmtMoney(r.amount, r.currency)}
                      </strong>
                    </div>
                    <div className="mc-mobile-card-body">
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Type</span>
                        <Badge tone={tMeta.tone}>{tMeta.label}</Badge>
                      </div>
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Balance After</span>
                        <span className="mc-mobile-card-value">{fmtMoney(r.balanceAfter, r.currency)}</span>
                      </div>
                    </div>
                    <div className="mc-mobile-card-actions">
                      <button type="button" className="mc-mobile-card-btn" onClick={() => setInspecting(r)}>
                        <Eye size={13} /> Inspect
                      </button>
                      <button type="button" className="mc-mobile-card-btn" disabled title="Ledger entries are immutable and cannot be edited">
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="mc-mobile-card-btn danger"
                        disabled={isReversed || isReversal}
                        title={isReversed ? 'Already reversed' : isReversal ? 'Reversal entries cannot be reversed' : undefined}
                        onClick={() => setRev(r)}
                      >
                        <Undo2 size={13} /> Reverse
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

      {/* Adjustment / Transfer Modal */}
      {mode && (
        <Sheet
          title={mode === 'adj' ? 'Manual Balance Adjustment' : 'Inter-Account Transfer'}
          subtitle={
            mode === 'adj'
              ? 'Creates an audited adjustment entry in the central ledger'
              : 'Moves funds atomically between two same-currency accounts'
          }
          onClose={() => setMode(null)}
          footer={
            <>
              <button type="button" className="mc-btn-secondary" onClick={() => setMode(null)}>
                Cancel
              </button>
              <SubmitBtn busy={busy} onClick={save}>
                Post Entry
              </SubmitBtn>
            </>
          }
        >
          {mode === 'adj' ? (
            <>
              <Field label="Target Account *">
                <select
                  className="fin-input"
                  value={f.account}
                  onChange={(e) => setF({ ...f, account: e.target.value })}
                >
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} · {a.currency}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="fin-two">
                <Field label="Direction">
                  <select
                    className="fin-input"
                    value={f.direction}
                    onChange={(e) => setF({ ...f, direction: e.target.value })}
                  >
                    <option value="in">Money In (Credit)</option>
                    <option value="out">Money Out (Debit)</option>
                  </select>
                </Field>
                <Field label={`Amount (${accounts.find((a) => a._id === f.account)?.currency || 'USD'}) *`}>
                  <input
                    className="fin-input"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={f.amount}
                    onChange={(e) => setF({ ...f, amount: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Reason *">
                <input
                  className="fin-input"
                  placeholder="Why is this manual adjustment required? (min 3 chars)"
                  value={f.description}
                  onChange={(e) => setF({ ...f, description: e.target.value })}
                />
              </Field>
            </>
          ) : (
            <>
              <div className="fin-two">
                <Field label="From Account *">
                  <select
                    className="fin-input"
                    value={f.from}
                    onChange={(e) => setF({ ...f, from: e.target.value })}
                  >
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name} · {a.currency}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="To Account *">
                  <select
                    className="fin-input"
                    value={f.to}
                    onChange={(e) => setF({ ...f, to: e.target.value })}
                  >
                    <option value="">Select destination</option>
                    {accounts
                      .filter((a) => a._id !== f.from)
                      .map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.name} · {a.currency}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>

              {currencyMismatch && (
                <div className="fin-error-card" style={{ marginBottom: 12, padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#B91C1C' }}>
                    <AlertTriangle size={15} />
                    <span>
                      Cross-currency transfers ({fromAcc?.currency} → {toAcc?.currency}) are not
                      supported directly. Choose two accounts with the same currency.
                    </span>
                  </div>
                </div>
              )}

              <Field label={`Amount (${fromAcc?.currency || 'USD'}) *`}>
                <input
                  className="fin-input"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={f.amount}
                  onChange={(e) => setF({ ...f, amount: e.target.value })}
                />
              </Field>
              <Field label="Transfer Note">
                <input
                  className="fin-input"
                  placeholder="Optional internal memo"
                  value={f.description}
                  onChange={(e) => setF({ ...f, description: e.target.value })}
                />
              </Field>
            </>
          )}
          <Field label="Posting Date">
            <input
              type="date"
              className="fin-input"
              value={f.date}
              onChange={(e) => setF({ ...f, date: e.target.value })}
            />
          </Field>
        </Sheet>
      )}

      {/* Inspect Ledger Entry Detail Modal */}
      {inspecting && (
        <Sheet
          title="Ledger Entry Details"
          subtitle={`Posted ${fmtDateTime(inspecting.createdAt)}`}
          onClose={() => setInspecting(null)}
          footer={
            <button type="button" className="mc-btn-secondary" onClick={() => setInspecting(null)}>
              Close
            </button>
          }
        >
          <div className="fin-detail-grid">
            <div className="fin-detail-item">
              <span>Signed Amount</span>
              <strong style={{ color: inspecting.direction === 'in' ? '#059669' : '#DC2626' }}>
                {inspecting.direction === 'in' ? '+' : '−'}
                {fmtMoney(inspecting.amount, inspecting.currency)}
              </strong>
            </div>
            <div className="fin-detail-item">
              <span>Balance After</span>
              <strong>{fmtMoney(inspecting.balanceAfter, inspecting.currency)}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Entry Type</span>
              <Badge tone={ENTRY_TYPE_META[inspecting.entryType]?.tone || 'gray'}>
                {inspecting.entryType}
              </Badge>
            </div>
            <div className="fin-detail-item">
              <span>Account</span>
              <strong>{nameOf(inspecting.account)}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Date</span>
              <strong>{fmtDate(inspecting.date)}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Category</span>
              <strong>{inspecting.categoryName || '—'}</strong>
            </div>
            {inspecting.externalId && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>External / Dedupe ID</span>
                <strong style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>
                  {inspecting.externalId}
                </strong>
              </div>
            )}
            {inspecting.transferGroup && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>Transfer Group</span>
                <strong style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>
                  {inspecting.transferGroup}
                </strong>
              </div>
            )}
            {inspecting.description && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>Description</span>
                <strong>{inspecting.description}</strong>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {rev && (
        <ReasonSheet
          title="Reverse Ledger Entry"
          onClose={() => setRev(null)}
          onSubmit={async (reason) => {
            if (await act(() => reverseFinLedger(idOf(rev), { reason }), 'Entry reversed')) {
              setRev(null);
              reload();
            }
          }}
        />
      )}

      {showAudit && <AuditLogModal onClose={() => setShowAudit(false)} />}
    </FinanceShell>
  );
};
