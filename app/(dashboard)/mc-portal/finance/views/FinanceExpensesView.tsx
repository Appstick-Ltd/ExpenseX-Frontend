'use client';
import React, { useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  Download,
  Eye,
  FilterX,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Tag,
  TrendingDown,
} from 'lucide-react';
import {
  createFinExpense,
  getFinExpenses,
  updateFinExpense,
  voidFinExpense,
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
  EXPENSE_CHART_PALETTE,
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

export const FinanceExpensesView: React.FC<{ onSubTabChange?: (tab: string) => void }> = ({
  onSubTabChange,
}) => {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const hasFilters = Boolean(search || category || status || from || to);
  const resetFilters = () => {
    setPage(1);
    setSearch('');
    setCategory('');
    setStatus('');
    setFrom('');
    setTo('');
  };

  const { categories } = useCategories('expense');
  const { accounts, defaultAccount } = useAccounts();

  const queryParams = useMemo(() => {
    const p: Record<string, any> = { page, limit: 20 };
    if (search) p.search = search;
    if (category) p.category = category;
    if (status) p.status = status;
    if (from) p.from = from;
    if (to) p.to = to;
    return p;
  }, [page, search, category, status, from, to]);

  const { data, loading, error, reload } = useLoad(
    () => getFinExpenses(queryParams),
    [JSON.stringify(queryParams)]
  );
  const listRes = useMemo(() => apiList(data), [data]);
  const items = listRes.items;
  const meta = listRes.meta;
  const summary = listRes.summary;

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [inspecting, setInspecting] = useState<any>(null);
  const [voiding, setVoiding] = useState<any>(null);
  const [f, setF] = useState<any>({});
  const [editForm, setEditForm] = useState<any>({});
  const [busy, setBusy] = useState(false);

  const defaultCur = defaultAccount?.currency || 'USD';

  const postedOnPage = useMemo(() => items.filter((e) => e.status === 'posted'), [items]);
  const avgExpense = useMemo(() => {
    if (postedOnPage.length === 0) return 0;
    const sum = postedOnPage.reduce((s, e) => s + (e.amount || 0), 0);
    return Math.round(sum / postedOnPage.length);
  }, [postedOnPage]);

  const categorySegments = useMemo(() => {
    const map: Record<string, number> = {};
    postedOnPage.forEach((e) => {
      const cName = nameOf(e.category);
      map[cName] = (map[cName] || 0) + (e.amount || 0);
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value], idx) => ({
        label,
        value,
        color: EXPENSE_CHART_PALETTE[idx % EXPENSE_CHART_PALETTE.length],
        formatted: fmtMoney(value, defaultCur),
      }));
  }, [postedOnPage, defaultCur]);

  const topCategory = categorySegments[0]?.label || '—';

  const openNew = () => {
    setF({
      category: '',
      account: '',
      amount: '',
      date: todayStr(),
      vendor: '',
      description: '',
      reference: '',
    });
    setAdding(true);
  };

  const openEdit = (item: any) => {
    setEditing(item);
    setEditForm({
      category: idOf(item.category),
      vendor: item.vendor || '',
      description: item.description || '',
      reference: item.reference || '',
      notes: item.notes || '',
    });
  };

  const acc = accounts.find((a) => a._id === (f.account || defaultAccount?._id));

  const saveNew = async () => {
    if (!f.category) return showErrorToast('Category is required');
    const cur = acc?.currency || 'USD';
    const amount = toMinor(f.amount, cur);
    if (!(amount > 0)) return showErrorToast('Enter a valid amount');
    setBusy(true);
    const body: any = {
      category: f.category,
      amount,
      date: f.date,
      vendor: f.vendor || undefined,
      description: f.description || undefined,
      reference: f.reference || undefined,
    };
    if (f.account) body.account = f.account;
    const res = await act(() => createFinExpense(body), 'Expense recorded');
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
        updateFinExpense(editing._id, {
          category: editForm.category || undefined,
          vendor: editForm.vendor,
          description: editForm.description,
          reference: editForm.reference,
          notes: editForm.notes,
        }),
      'Expense updated'
    );
    setBusy(false);
    if (res) {
      setEditing(null);
      reload();
    }
  };

  const exportCsv = () => {
    if (items.length === 0) return;
    const rows = items.map((e) => [
      fmtDate(e.date),
      e.description || nameOf(e.category),
      e.vendor || '',
      nameOf(e.category),
      nameOf(e.account),
      fromMinor(e.amount, e.currency),
      e.currency,
      e.status,
      e.reference || '',
    ]);
    exportFinanceCsv(
      'ExpenseX_Platform_Expenses',
      ['Date', 'Description', 'Vendor', 'Category', 'Account', 'Amount', 'Currency', 'Status', 'Reference'],
      rows
    );
  };

  return (
    <FinanceShell activeTab="expenses" onSubTabChange={onSubTabChange}>
      <FinancePageHeader
        title="Platform Expenses"
        sub="Operating costs, vendor payouts, cloud & API bills posted to the central ledger."
        badge={meta ? `${meta.total} Entries` : undefined}
        icon={<TrendingDown size={21} />}
        action={
          <>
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
              <span>Record Expense</span>
            </button>
          </>
        }
      />

      {/* KPI Cards */}
      {summary && (
        <div className="mc-overview-kpi-grid" style={{ marginBottom: 0 }}>
          <FinanceKpiCard
            label="Total Posted Expenses"
            value={fmtMoney(summary.total, defaultCur)}
            sub="Sum of posted filtered entries"
            icon={<TrendingDown size={21} />}
            iconBg="#FEF2F2"
            iconColor="#DC2626"
          />
          <FinanceKpiCard
            label="Average Expense (Page)"
            value={fmtMoney(avgExpense, defaultCur)}
            sub={`Across ${postedOnPage.length} posted rows`}
            icon={<Receipt size={21} />}
            iconBg="#FFF7ED"
            iconColor="#EA580C"
          />
          <FinanceKpiCard
            label="Top Spend Category"
            value={topCategory}
            sub="Highest concentration on this page"
            icon={<Tag size={21} />}
            iconBg="#F5F3FF"
            iconColor="#6D3DF5"
          />
          <FinanceKpiCard
            label="Matching Entries"
            value={(meta?.total ?? items.length).toLocaleString()}
            sub={`Page ${meta?.page ?? 1} of ${meta?.totalPages ?? 1}`}
            icon={<Building2 size={21} />}
            iconBg="#EEF2FF"
            iconColor="#4F46E5"
          />
        </div>
      )}

      {/* Visual Spend Breakdown */}
      {categorySegments.length > 0 && (
        <DistributionStrip
          title="Spend by Category (This Page)"
          subtitle="Concentration across top expense categories"
          segments={categorySegments}
        />
      )}

      {/* Filter Toolbar */}
      <div className="fin-toolbar-card">
        <div className="fin-filters-grid">
          <SearchBox
            value={search}
            onChange={(v) => {
              setPage(1);
              setSearch(v);
            }}
            placeholder="Search description, vendor, invoice…"
          />
          <select
            className="fin-input"
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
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
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">Any Status</option>
            <option value="posted">Posted</option>
            <option value="void">Void</option>
          </select>
          <input
            type="date"
            className="fin-input"
            aria-label="From date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
          />
          <input
            type="date"
            className="fin-input"
            aria-label="To date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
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
            { width: 95 },
            { width: 210, hasSubtitle: true },
            { width: 110 },
            { width: 110, isBadge: true },
            { width: 110 },
            { width: 90, align: 'right' },
            { width: 75, align: 'right' },
          ]}
        />
      ) : items.length === 0 ? (
        <Empty
          text="No expenses found"
          sub={hasFilters ? 'Try widening your search or date filter.' : 'Record your first operational expense to begin tracking burn rate.'}
          action={
            hasFilters ? (
              <button type="button" className="mc-btn-secondary" onClick={resetFilters}>
                Clear Filters
              </button>
            ) : (
              <button type="button" className="mc-btn-accent" onClick={openNew}>
                <Plus size={14} />
                <span>Record Expense</span>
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
                  <th>Description</th>
                  <th>Vendor</th>
                  <th>Category</th>
                  <th>Account</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => {
                  const isVoid = e.status === 'void';
                  return (
                    <tr key={e._id} style={{ opacity: isVoid ? 0.6 : 1 }}>
                      <td style={{ whiteSpace: 'nowrap', color: '#475569', fontSize: 12.5 }}>
                        {fmtDate(e.date)}
                      </td>
                      <td>
                        <div
                          style={{
                            fontWeight: 650,
                            color: '#0F172A',
                            textDecoration: isVoid ? 'line-through' : 'none',
                          }}
                        >
                          {e.description || e.vendor || nameOf(e.category)}
                        </div>
                        {e.reference && (
                          <div style={{ fontSize: 11.5, color: '#64748B' }}>Ref {e.reference}</div>
                        )}
                      </td>
                      <td style={{ fontSize: 12.5, color: '#475569' }}>{e.vendor || '—'}</td>
                      <td>
                        <Badge tone="purple">{nameOf(e.category)}</Badge>
                      </td>
                      <td style={{ fontSize: 12.5, color: '#475569' }}>{nameOf(e.account)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <strong style={{ color: isVoid ? '#94A3B8' : '#DC2626', fontSize: 13.5 }}>
                          −{fmtMoney(e.amount, e.currency)}
                        </strong>
                      </td>
                      <td>
                        <Badge tone={isVoid ? 'red' : 'green'}>{isVoid ? 'Void' : 'Posted'}</Badge>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div className="fin-row-actions">
                          <RowAction icon={<Eye size={14} />} label="Inspect details" onClick={() => setInspecting(e)} />
                          <RowAction icon={<Pencil size={14} />} label="Edit" onClick={() => openEdit(e)} disabledReason={isVoid ? 'Voided entries are locked and cannot be edited.' : undefined} />
                          <RowAction danger icon={<Ban size={14} />} label="Delete (void) expense" onClick={() => setVoiding(e)} disabledReason={isVoid ? 'Already voided — cannot be deleted/voided again.' : undefined} />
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
              {items.map((e) => {
                const isVoid = e.status === 'void';
                return (
                  <div key={e._id} className="mc-mobile-card" style={{ opacity: isVoid ? 0.65 : 1 }}>
                    <div className="mc-mobile-card-header">
                      <div style={{ minWidth: 0 }}>
                        <div
                          className="mc-mobile-card-title"
                          style={{ textDecoration: isVoid ? 'line-through' : 'none' }}
                        >
                          {e.description || e.vendor || nameOf(e.category)}
                        </div>
                        <div className="mc-mobile-card-sub">
                          {fmtDate(e.date)} · {nameOf(e.account)}
                        </div>
                      </div>
                      <strong style={{ color: isVoid ? '#94A3B8' : '#DC2626', fontSize: 14 }}>
                        −{fmtMoney(e.amount, e.currency)}
                      </strong>
                    </div>
                    <div className="mc-mobile-card-body">
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Category</span>
                        <Badge tone="purple">{nameOf(e.category)}</Badge>
                      </div>
                      {e.vendor && (
                        <div className="mc-mobile-card-row">
                          <span className="mc-mobile-card-label">Vendor</span>
                          <span className="mc-mobile-card-value">{e.vendor}</span>
                        </div>
                      )}
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Status</span>
                        <Badge tone={isVoid ? 'red' : 'green'}>{isVoid ? 'Void' : 'Posted'}</Badge>
                      </div>
                    </div>
                    <div className="mc-mobile-card-actions">
                      <button type="button" className="mc-mobile-card-btn" onClick={() => setInspecting(e)}>
                        <Eye size={13} /> Details
                      </button>
                      <button type="button" className="mc-mobile-card-btn" disabled={isVoid} title={isVoid ? "Voided entries cannot be edited" : undefined} onClick={() => openEdit(e)}>
                        <Pencil size={13} /> Edit
                      </button>
                      <button type="button" className="mc-mobile-card-btn danger" disabled={isVoid} title={isVoid ? "Already voided — cannot be deleted" : undefined} onClick={() => setVoiding(e)}>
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

      {/* New Expense Modal */}
      {adding && (
        <Sheet
          title="Record Platform Expense"
          subtitle="Debits the selected account and appends to the central ledger"
          onClose={() => setAdding(false)}
          footer={
            <>
              <button type="button" className="mc-btn-secondary" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <SubmitBtn busy={busy} onClick={saveNew}>
                Record Expense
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
            <Field label={`Amount (${acc?.currency || 'USD'}) *`}>
              <input
                className="fin-input"
                inputMode="decimal"
                placeholder="0.00"
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
              />
            </Field>
            <Field label="Date">
              <input
                type="date"
                className="fin-input"
                value={f.date}
                onChange={(e) => setF({ ...f, date: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Vendor / Payee">
            <input
              className="fin-input"
              placeholder="e.g. AWS, OpenAI, Google Cloud"
              value={f.vendor}
              onChange={(e) => setF({ ...f, vendor: e.target.value })}
            />
          </Field>
          <Field label="Description">
            <input
              className="fin-input"
              placeholder="e.g. Monthly server hosting invoice"
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <Field label="Reference / Invoice No.">
            <input
              className="fin-input"
              value={f.reference}
              onChange={(e) => setF({ ...f, reference: e.target.value })}
            />
          </Field>
        </Sheet>
      )}

      {/* Edit Expense Modal */}
      {editing && (
        <Sheet
          title="Edit Expense Metadata"
          subtitle="Amount and account are ledger-locked; category, vendor & notes can be updated"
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
          <Field label="Vendor">
            <input
              className="fin-input"
              value={editForm.vendor}
              onChange={(e) => setEditForm({ ...editForm, vendor: e.target.value })}
            />
          </Field>
          <Field label="Description">
            <input
              className="fin-input"
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            />
          </Field>
          <Field label="Reference / Invoice No.">
            <input
              className="fin-input"
              value={editForm.reference}
              onChange={(e) => setEditForm({ ...editForm, reference: e.target.value })}
            />
          </Field>
          <Field label="Notes">
            <textarea
              className="fin-input"
              style={{ height: 'auto', minHeight: 76, padding: '10px 12px' }}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </Field>
        </Sheet>
      )}

      {/* Inspect Expense Detail Modal */}
      {inspecting && (
        <Sheet
          title="Expense Voucher Details"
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
              <span>Amount</span>
              <strong style={{ color: '#DC2626' }}>
                −{fmtMoney(inspecting.amount, inspecting.currency)}
              </strong>
            </div>
            <div className="fin-detail-item">
              <span>Status</span>
              <Badge tone={inspecting.status === 'void' ? 'red' : 'green'}>
                {inspecting.status}
              </Badge>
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
              <span>Vendor</span>
              <strong>{inspecting.vendor || '—'}</strong>
            </div>
            <div className="fin-detail-item">
              <span>Date</span>
              <strong>{fmtDate(inspecting.date)}</strong>
            </div>
            {inspecting.reference && (
              <div className="fin-detail-item" style={{ gridColumn: '1 / -1' }}>
                <span>Invoice / Reference</span>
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
          title="Void Expense Entry"
          onClose={() => setVoiding(null)}
          onSubmit={async (reason) => {
            if (await act(() => voidFinExpense(idOf(voiding), { reason }), 'Expense voided')) {
              setVoiding(null);
              reload();
            }
          }}
        />
      )}
    </FinanceShell>
  );
};
