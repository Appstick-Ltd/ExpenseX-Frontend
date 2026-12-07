'use client';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Lock,
  Pencil,
  Trash2,
  Plus,
  RefreshCw,
  Shield,
  Tags,
} from 'lucide-react';
import {
  createFinCategory,
  getFinanceDashboard,
  updateFinCategory,
  deleteFinCategory,
} from '../../../helpers/backend';
import { showConfirmDialog } from '../../../helpers/notification';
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
  SearchBox,
  Sheet,
  SubmitBtn,
  useCategories,
  useLoad,
  RowAction,
} from './fin';
import { CategoryDonutChart } from './FinanceCharts';
import { act, fmtMoney, todayStr } from './financeUtils';

export default function CategoriesView({
  kind,
  onSubTabChange,
}: {
  kind: 'income' | 'expense';
  onSubTabChange?: (tab: string) => void;
}) {
  const { categories, reload, loading, error } = useCategories(kind, true);
  // Fetch all-time ledger attribution by category so each category shows real usage & chart
  const { data: dashRes, reload: reloadDash } = useLoad(
    () => getFinanceDashboard({ from: '2020-01-01', to: todayStr() }),
    [kind]
  );

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive' | 'system'>('all');
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  const dash = (dashRes as any)?.data;
  const cur = dash?.currency || 'USD';
  const volumeRows: Array<{ name: string; amount: number }> = useMemo(
    () => (kind === 'income' ? dash?.incomeByCategory : dash?.expenseByCategory) || [],
    [dash, kind]
  );

  const volumeMap = useMemo(() => {
    const m = new Map<string, number>();
    volumeRows.forEach((r) => m.set((r.name || '').toLowerCase(), r.amount));
    return m;
  }, [volumeRows]);

  const activeCount = useMemo(() => categories.filter((c) => c.isActive).length, [categories]);
  const systemCount = useMemo(() => categories.filter((c) => c.isSystem).length, [categories]);
  const customCount = useMemo(() => categories.filter((c) => !c.isSystem).length, [categories]);

  const filtered = useMemo(() => {
    let list = categories;
    if (filter === 'active') list = list.filter((c) => c.isActive);
    else if (filter === 'inactive') list = list.filter((c) => !c.isActive);
    else if (filter === 'system') list = list.filter((c) => c.isSystem);

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [categories, filter, search]);

  const open = (c: any | 'new') => {
    setEdit(c);
    setName(c === 'new' ? '' : c.name);
    setDesc(c === 'new' ? '' : c.description || '');
  };

  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    const body = { name: name.trim(), description: desc.trim() || undefined };
    const res = await act(
      () =>
        edit === 'new'
          ? createFinCategory(kind, body)
          : updateFinCategory(kind, edit._id, body),
      edit === 'new' ? 'Category created' : 'Category updated'
    );
    setBusy(false);
    if (res) {
      setEdit(null);
      reload();
      reloadDash();
    }
  };

  const toggle = async (c: any) => {
    if (
      await act(
        () => updateFinCategory(kind, c._id, { isActive: !c.isActive }),
        c.isActive ? 'Category deactivated' : 'Category activated'
      )
    ) {
      reload();
    }
  };

  const remove = async (c: any) => {
    const ok = await showConfirmDialog({
      title: `Delete "${c.name}"?`,
      text: 'This will permanently delete the category. This cannot be undone.',
      confirmButtonText: 'Yes, delete it',
    });
    if (!ok) return;
    if (await act(() => deleteFinCategory(kind, c._id), 'Category deleted')) {
      reload();
    }
  };

  const title = `${kind === 'income' ? 'Income' : 'Expense'} Categories`;
  const activeTab = kind === 'income' ? 'income-categories' : 'expense-categories';

  return (
    <FinanceShell activeTab={activeTab} onSubTabChange={onSubTabChange}>
      <FinancePageHeader
        title={title}
        sub="Classify ledger postings cleanly. Categories used by entries cannot be deleted — deactivate them instead."
        icon={<Tags size={21} />}
        badge={`${activeCount} Active`}
        action={
          <>
            <button type="button" className="mc-btn-secondary" onClick={() => setShowAudit(true)}>
              <History size={14} />
              <span>Audit Log</span>
            </button>
            <button
              type="button"
              className="mc-btn-secondary"
              onClick={() => {
                reload();
                reloadDash();
              }}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin-animate' : ''} />
              <span>Refresh</span>
            </button>
            <button type="button" className="mc-btn-accent" onClick={() => open('new')}>
              <Plus size={15} />
              <span>New Category</span>
            </button>
          </>
        }
      />

      {error && categories.length === 0 && <ErrorBanner message={error} onRetry={reload} />}

      {/* KPI Cards */}
      <div className="mc-overview-kpi-grid" style={{ marginBottom: 0 }}>
        <FinanceKpiCard
          label="Total Categories"
          value={String(categories.length)}
          sub={`Configured for ${kind}`}
          icon={<Tags size={21} />}
          iconBg="#EEF2FF"
          iconColor="#6D3DF5"
        />
        <FinanceKpiCard
          label="Active Categories"
          value={String(activeCount)}
          sub={`${categories.length - activeCount} deactivated`}
          icon={<CheckCircle2 size={21} />}
          iconBg="#ECFDF5"
          iconColor="#059669"
        />
        <FinanceKpiCard
          label="System Seeded"
          value={String(systemCount)}
          sub="Built-in platform classifications"
          icon={<Shield size={21} />}
          iconBg="#F5F3FF"
          iconColor="#7C3AED"
        />
        <FinanceKpiCard
          label="Custom Created"
          value={String(customCount)}
          sub="Admin-defined categories"
          icon={<Plus size={21} />}
          iconBg="#FFF7ED"
          iconColor="#EA580C"
        />
      </div>

      {/* Category Volume Chart (when ledger activity exists) */}
      {volumeRows.length > 0 && (
        <CategoryDonutChart
          title={`All-Time ${kind === 'income' ? 'Income' : 'Expense'} Attribution (${cur})`}
          subtitle="Posted ledger volume grouped by category name"
          rows={volumeRows}
          currency={cur}
          tone={kind === 'income' ? 'in' : 'out'}
        />
      )}

      {/* Filter & Search Toolbar */}
      <div className="fin-toolbar-card">
        <div className="fin-preset-row">
          {(
            [
              ['all', `All (${categories.length})`],
              ['active', `Active (${activeCount})`],
              ['inactive', `Inactive (${categories.length - activeCount})`],
              ['system', `System (${systemCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`fin-preset-btn ${filter === id ? 'on' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="fin-toolbar-controls">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search category name or description…"
          />
        </div>
      </div>

      {/* Category Directory Table / Mobile Cards */}
      {loading && categories.length === 0 ? (
        <FinanceTableSkeleton
          rows={6}
          columns={[
            { width: 180, hasSubtitle: true },
            { width: 95, isBadge: true },
            { width: 110, align: 'right' },
            { width: 90, isBadge: true },
            { width: 70, align: 'right' },
          ]}
        />
      ) : filtered.length === 0 ? (
        <Empty
          text="No categories match your filter"
          sub="Create a category or clear your search filter to view all classifications."
          action={
            <button type="button" className="mc-btn-accent" onClick={() => open('new')}>
              <Plus size={14} />
              <span>Add Category</span>
            </button>
          }
        />
      ) : (
        <div className="mc-card-table">
          <div className="mc-desktop-only mc-table-wrap">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Origin</th>
                  <th style={{ textAlign: 'right' }}>Ledger Volume ({cur})</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const vol = volumeMap.get((c.name || '').toLowerCase()) || 0;
                  return (
                    <tr key={c._id} style={{ opacity: c.isActive ? 1 : 0.65 }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 8,
                              background: kind === 'income' ? '#ECFDF5' : '#FEF2F2',
                              color: kind === 'income' ? '#059669' : '#DC2626',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Tags size={14} />
                          </div>
                          <strong style={{ fontSize: 13.5, color: '#0F172A' }}>{c.name}</strong>
                        </div>
                      </td>
                      <td style={{ color: '#64748B', fontSize: 12.5 }}>
                        {c.description || '—'}
                      </td>
                      <td>
                        {c.isSystem ? (
                          <Badge tone="purple">
                            <Lock size={10} style={{ marginRight: 4 }} />
                            System
                          </Badge>
                        ) : (
                          <Badge tone="gray">Custom</Badge>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                        {vol > 0 ? fmtMoney(vol, cur) : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <button
                            type="button"
                            className={`fin-switch ${c.isActive ? 'on' : ''}`}
                            onClick={() => toggle(c)}
                            aria-label={`Toggle ${c.name} active state`}
                          >
                            <i />
                          </button>
                          <span style={{ fontSize: 12, fontWeight: 600, color: c.isActive ? '#059669' : '#64748B' }}>
                            {c.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="fin-row-actions">
                          <RowAction icon={<Pencil size={14} />} label={`Edit ${c.name}`} onClick={() => open(c)} />
                          <RowAction
                            danger
                            icon={<Trash2 size={14} />}
                            label={`Delete ${c.name}`}
                            onClick={() => remove(c)}
                            disabledReason={
                              c.isSystem ? 'System categories cannot be deleted.' : undefined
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

          <div className="mc-mobile-only">
            <div className="mc-mobile-card-list">
              {filtered.map((c) => {
                const vol = volumeMap.get((c.name || '').toLowerCase()) || 0;
                return (
                  <div key={c._id} className="mc-mobile-card" style={{ opacity: c.isActive ? 1 : 0.68 }}>
                    <div className="mc-mobile-card-header">
                      <div>
                        <div className="mc-mobile-card-title">{c.name}</div>
                        {c.description && <div className="mc-mobile-card-sub">{c.description}</div>}
                      </div>
                      <button
                        type="button"
                        className={`fin-switch ${c.isActive ? 'on' : ''}`}
                        onClick={() => toggle(c)}
                        aria-label="Toggle active"
                      >
                        <i />
                      </button>
                    </div>
                    <div className="mc-mobile-card-body">
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Origin</span>
                        {c.isSystem ? <Badge tone="purple">System</Badge> : <Badge tone="gray">Custom</Badge>}
                      </div>
                      <div className="mc-mobile-card-row">
                        <span className="mc-mobile-card-label">Ledger Volume</span>
                        <span className="mc-mobile-card-value">
                          {vol > 0 ? fmtMoney(vol, cur) : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="mc-mobile-card-actions">
                      <button type="button" className="mc-mobile-card-btn" onClick={() => open(c)}>
                        <Pencil size={13} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="mc-mobile-card-btn danger"
                        disabled={c.isSystem}
                        title={c.isSystem ? 'System categories cannot be deleted' : undefined}
                        onClick={() => remove(c)}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {edit && (
        <Sheet
          title={edit === 'new' ? `New ${kind === 'income' ? 'Income' : 'Expense'} Category` : `Edit ${edit.name}`}
          subtitle="Categories classify income and expenses across all ledger analytics"
          onClose={() => setEdit(null)}
          footer={
            <>
              <button type="button" className="mc-btn-secondary" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <SubmitBtn busy={busy} onClick={save}>
                {edit === 'new' ? 'Create Category' : 'Save Changes'}
              </SubmitBtn>
            </>
          }
        >
          <Field label="Category Name *">
            <input
              className="fin-input"
              placeholder={kind === 'income' ? 'e.g. Enterprise Licenses' : 'e.g. Cloud Infrastructure'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Description">
            <input
              className="fin-input"
              placeholder="Optional description of what belongs in this category"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </Field>
        </Sheet>
      )}

      {showAudit && (
        <AuditLogModal
          initialEntity={`${kind}_category`}
          onClose={() => setShowAudit(false)}
        />
      )}
    </FinanceShell>
  );
}
