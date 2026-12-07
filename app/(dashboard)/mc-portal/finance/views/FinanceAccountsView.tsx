'use client';
import React, { useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Archive,
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  History,
  Landmark,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Wallet,
} from 'lucide-react';
import {
  createFinAccount,
  getFinAccounts,
  setFinDefaultAccount,
  updateFinAccount,
} from '../../../../helpers/backend';
import { showConfirmDialog } from '../../../../helpers/notification';
import {
  AuditLogModal,
  Badge,
  Empty,
  ErrorBanner,
  Field,
  FinanceKpiCard,
  FinancePageHeader,
  FinanceShell,
  Loading,
  SearchBox,
  Sheet,
  SubmitBtn,
  useLoad,
} from '../fin';
import { AccountsFlowChart } from '../FinanceCharts';
import { act, apiList, fmtMoney, fromMinor, toMinor } from '../financeUtils';

const ACCOUNT_TYPES = ['bank', 'wallet', 'gateway', 'cash', 'other'] as const;

const accountTypeIcon = (type: string) => {
  if (type === 'bank') return <Landmark size={19} />;
  if (type === 'wallet') return <Wallet size={19} />;
  if (type === 'gateway') return <CreditCard size={19} />;
  if (type === 'cash') return <Banknote size={19} />;
  return <Layers size={19} />;
};

export const FinanceAccountsView: React.FC<{ onSubTabChange?: (tab: string) => void }> = ({
  onSubTabChange,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const basePrefix = pathname?.startsWith('/dashboard') ? '/dashboard/finance' : '/mc-portal/finance';

  const { data, loading, error, reload } = useLoad(() => getFinAccounts(), []);
  const accounts = useMemo(() => apiList(data).items, [data]);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  const activeAccounts = useMemo(() => accounts.filter((a) => a.status !== 'archived'), [accounts]);
  const archivedAccounts = useMemo(() => accounts.filter((a) => a.status === 'archived'), [accounts]);
  const defaultAccount = useMemo(
    () => activeAccounts.find((a) => a.isDefault) || activeAccounts[0],
    [activeAccounts]
  );
  const totalEntries = useMemo(
    () => accounts.reduce((sum, a) => sum + (a.entries || 0), 0),
    [accounts]
  );

  const filtered = useMemo(() => {
    let list = accounts;
    if (statusFilter === 'active') list = activeAccounts;
    else if (statusFilter === 'archived') list = archivedAccounts;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          (a.name || '').toLowerCase().includes(q) ||
          (a.currency || '').toLowerCase().includes(q) ||
          (a.type || '').toLowerCase().includes(q) ||
          (a.notes || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [accounts, activeAccounts, archivedAccounts, statusFilter, search]);

  const open = (a: any | 'new') => {
    setEdit(a);
    setF(
      a === 'new'
        ? { name: '', type: 'bank', currency: 'USD', opening: '0', isDefault: false, notes: '' }
        : {
            name: a.name,
            type: a.type,
            currency: a.currency,
            opening: String(fromMinor(a.openingBalance, a.currency)),
            notes: a.notes || '',
          }
    );
  };

  const hasHistory = edit && edit !== 'new' && (edit.entries || 0) > 0;

  const save = async () => {
    if (!f.name.trim()) return;
    setBusy(true);
    const body: any = { name: f.name.trim(), type: f.type, notes: f.notes };
    if (!hasHistory) {
      body.currency = f.currency.toUpperCase();
      body.openingBalance = toMinor(f.opening, f.currency);
    }
    if (edit === 'new') body.isDefault = !!f.isDefault;
    const res = await act(
      () => (edit === 'new' ? createFinAccount(body) : updateFinAccount(edit._id, body)),
      edit === 'new' ? 'Platform account created' : 'Platform account updated'
    );
    setBusy(false);
    if (res) {
      setEdit(null);
      reload();
    }
  };

  const goLedger = () => {
    if (onSubTabChange) onSubTabChange('transactions');
    else router.push(`${basePrefix}/transactions`);
  };

  return (
    <FinanceShell activeTab="accounts" onSubTabChange={onSubTabChange}>
      <FinancePageHeader
        title="Platform Accounts"
        sub="Treasury accounts where platform revenue lands and expenses are paid from."
        badge={`${activeAccounts.length} Active`}
        icon={<Landmark size={21} />}
        action={
          <>
            <button type="button" className="mc-btn-secondary" onClick={() => setShowAudit(true)}>
              <History size={14} />
              <span>Audit Log</span>
            </button>
            <button type="button" className="mc-btn-secondary" onClick={reload} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin-animate' : ''} />
              <span>Refresh</span>
            </button>
            <button type="button" className="mc-btn-accent" onClick={() => open('new')}>
              <Plus size={15} />
              <span>New Account</span>
            </button>
          </>
        }
      />

      {error && accounts.length === 0 ? (
        <ErrorBanner message={error} onRetry={reload} />
      ) : loading && accounts.length === 0 ? (
        <Loading />
      ) : (
        <>
          {/* KPI Summary Row */}
          <div className="mc-overview-kpi-grid" style={{ marginBottom: 0 }}>
            <FinanceKpiCard
              label="Total Accounts"
              value={String(accounts.length)}
              sub={`${activeAccounts.length} active · ${archivedAccounts.length} archived`}
              icon={<Landmark size={21} />}
              iconBg="#EEF2FF"
              iconColor="#6D3DF5"
            />
            <FinanceKpiCard
              label="Primary Account"
              value={defaultAccount ? fmtMoney(defaultAccount.balance, defaultAccount.currency) : '—'}
              sub={defaultAccount ? `${defaultAccount.name} (${defaultAccount.currency})` : 'No default set'}
              pill={defaultAccount ? { text: 'Default', tone: 'purple' } : undefined}
              icon={<Star size={21} />}
              iconBg="#F5F3FF"
              iconColor="#7C3AED"
            />
            <FinanceKpiCard
              label="Active Currencies"
              value={String(new Set(activeAccounts.map((a) => a.currency)).size)}
              sub={Array.from(new Set(activeAccounts.map((a) => a.currency))).join(', ') || 'None'}
              icon={<CheckCircle2 size={21} />}
              iconBg="#ECFDF5"
              iconColor="#059669"
            />
            <FinanceKpiCard
              label="Ledger Postings"
              value={totalEntries.toLocaleString()}
              sub="Total movements across all accounts"
              icon={<ArrowLeftRight size={21} />}
              iconBg="#FFF7ED"
              iconColor="#EA580C"
            />
          </div>

          {/* Account Balance & Flow Distribution Chart */}
          <AccountsFlowChart accounts={accounts} />

          {/* Filter & Search Bar */}
          <div className="fin-toolbar-card">
            <div className="fin-preset-row">
              {(
                [
                  ['all', `All (${accounts.length})`],
                  ['active', `Active (${activeAccounts.length})`],
                  ['archived', `Archived (${archivedAccounts.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`fin-preset-btn ${statusFilter === id ? 'on' : ''}`}
                  onClick={() => setStatusFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="fin-toolbar-controls">
              <SearchBox
                value={search}
                onChange={setSearch}
                placeholder="Search account name, currency, type…"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <Empty
              text={accounts.length === 0 ? 'No platform accounts yet' : 'No accounts match your filter'}
              sub="Create your primary bank, gateway, or wallet account to start tracking platform finances."
              action={
                accounts.length === 0 ? (
                  <button type="button" className="mc-btn-accent" onClick={() => open('new')}>
                    <Plus size={14} />
                    <span>Add First Account</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="fin-accounts-grid">
              {filtered.map((a: any) => {
                const flowTotal = Math.max(1, (a.inflow || 0) + (a.outflow || 0));
                const inShare = (a.inflow || 0) + (a.outflow || 0) > 0 ? ((a.inflow || 0) / flowTotal) * 100 : 50;
                const isArchived = a.status === 'archived';
                return (
                  <div
                    key={a._id}
                    className={`fin-account-card ${a.isDefault ? 'is-default' : ''} ${isArchived ? 'is-archived' : ''}`}
                  >
                    <div className="fin-account-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                        <div
                          className="fin-account-icon"
                          style={{
                            background: a.isDefault
                              ? 'linear-gradient(135deg, #8B5CF6 0%, #6D3DF5 100%)'
                              : '#F1F5F9',
                            color: a.isDefault ? '#FFFFFF' : '#334155',
                          }}
                        >
                          {accountTypeIcon(a.type)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 750, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {a.name}
                          </div>
                          <div style={{ fontSize: 12, color: '#64748B', textTransform: 'capitalize' }}>
                            {a.type} · {a.currency} · {a.entries || 0} entries
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {a.isDefault && <Badge tone="purple">Default</Badge>}
                        {isArchived ? <Badge tone="gray">Archived</Badge> : <Badge tone="green">Active</Badge>}
                      </div>
                    </div>

                    <div style={{ padding: '4px 0' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94A3B8' }}>
                        Current Balance
                      </div>
                      <div className="fin-card-amt" style={{ color: a.balance < 0 ? '#DC2626' : '#0F172A', marginTop: 2 }}>
                        {fmtMoney(a.balance, a.currency)}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                        Opening balance: {fmtMoney(a.openingBalance, a.currency)}
                      </div>
                    </div>

                    {/* Visual Inflow vs Outflow Ratio */}
                    <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '10px 12px', border: '1px solid #F1F5F9' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 650, marginBottom: 6 }}>
                        <span style={{ color: '#059669' }}>In +{fmtMoney(a.inflow, a.currency)}</span>
                        <span style={{ color: '#DC2626' }}>Out −{fmtMoney(a.outflow, a.currency)}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: '#E2E8F0', overflow: 'hidden', display: 'flex' }}>
                        <div style={{ width: `${inShare}%`, background: '#10B981' }} />
                        <div style={{ width: `${100 - inShare}%`, background: '#EF4444' }} />
                      </div>
                    </div>

                    {a.notes && (
                      <p style={{ margin: 0, fontSize: 12, color: '#64748B', lineHeight: 1.4 }}>{a.notes}</p>
                    )}

                    <div className="fin-account-actions">
                      <button type="button" className="mc-btn-secondary" style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => open(a)}>
                        <Pencil size={13} />
                        <span>Edit</span>
                      </button>
                      <span className="fin-tip" data-tip={a.isDefault ? 'Already the default account.' : isArchived ? 'Archived accounts cannot be set as default. Restore it first.' : undefined}>
                        <button
                          type="button"
                          className="mc-btn-secondary"
                          style={{ padding: '6px 11px', fontSize: 12 }}
                          disabled={a.isDefault || isArchived}
                          onClick={async () => {
                            if (await act(() => setFinDefaultAccount(a._id), 'Default account updated')) reload();
                          }}
                        >
                          <Star size={13} />
                          <span>Make Default</span>
                        </button>
                      </span>
                      <span className="fin-tip" data-tip={a.isDefault ? 'The default account cannot be deleted/archived. Make another account default first.' : undefined}>
                        <button
                          type="button"
                          className="mc-btn-secondary"
                          style={{ padding: '6px 11px', fontSize: 12 }}
                          disabled={a.isDefault}
                          onClick={async () => {
                            if (
                              !isArchived &&
                              !(await showConfirmDialog({
                                title: `Delete "${a.name}"?`,
                                text: 'The account will be archived. Its ledger history is kept.',
                                confirmButtonText: 'Yes, delete it',
                              }))
                            )
                              return;
                            if (
                              await act(
                                () => updateFinAccount(a._id, { status: isArchived ? 'active' : 'archived' }),
                                isArchived ? 'Account restored' : 'Account archived'
                              )
                            )
                              reload();
                          }}
                        >
                          <Archive size={13} />
                          <span>{isArchived ? 'Restore' : 'Delete (Archive)'}</span>
                        </button>
                      </span>
                      <button
                        type="button"
                        className="fin-link-btn"
                        style={{ marginLeft: 'auto', fontSize: 12 }}
                        onClick={goLedger}
                      >
                        <span>Ledger →</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {edit && (
        <Sheet
          title={edit === 'new' ? 'New Platform Account' : `Edit ${edit.name}`}
          subtitle="Configure currency, account classification, and opening treasury balance"
          onClose={() => setEdit(null)}
          footer={
            <>
              <button type="button" className="mc-btn-secondary" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <SubmitBtn busy={busy} onClick={save}>
                {edit === 'new' ? 'Create Account' : 'Save Changes'}
              </SubmitBtn>
            </>
          }
        >
          {hasHistory && (
            <div className="fin-note" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <Lock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Currency and opening balance are locked because this account already has{' '}
                  <strong>{edit.entries}</strong> ledger entries.
                </span>
              </div>
            </div>
          )}

          <Field label="Account Name *">
            <input
              className="fin-input"
              placeholder="e.g. Mercury USD Operating, Google Play Payouts"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </Field>

          <div className="fin-two">
            <Field label="Account Type">
              <select
                className="fin-input"
                value={f.type}
                onChange={(e) => setF({ ...f, type: e.target.value })}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Currency (ISO-3)">
              <input
                className="fin-input"
                maxLength={3}
                disabled={!!hasHistory}
                value={f.currency}
                onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })}
              />
            </Field>
          </div>

          <Field
            label={`Opening Balance (${f.currency || 'USD'})`}
            hint={
              hasHistory
                ? 'Locked once ledger history exists.'
                : 'Initial balance before any recorded transactions.'
            }
          >
            <input
              className="fin-input"
              inputMode="decimal"
              disabled={!!hasHistory}
              value={f.opening}
              onChange={(e) => setF({ ...f, opening: e.target.value })}
            />
          </Field>

          {edit === 'new' && (
            <label className="fin-check">
              <input
                type="checkbox"
                checked={!!f.isDefault}
                onChange={(e) => setF({ ...f, isDefault: e.target.checked })}
              />
              <span>Set as default platform account</span>
            </label>
          )}

          <Field label="Notes">
            <input
              className="fin-input"
              placeholder="Optional bank details, payout schedule, or notes"
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
            />
          </Field>
        </Sheet>
      )}

      {showAudit && <AuditLogModal initialEntity="account" onClose={() => setShowAudit(false)} />}
    </FinanceShell>
  );
};
