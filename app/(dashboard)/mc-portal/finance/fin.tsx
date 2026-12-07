'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Search,
  AlertCircle,
  RefreshCw,
  History,
  ShieldCheck,
  Inbox,
} from 'lucide-react';
import { showErrorToast, showConfirmDialog } from '../../../helpers/notification';
import { getFinAccounts, getFinCategories, getFinanceAudit } from '../../../helpers/backend';
import {
  Shimmer,
  ShimmerMetricGrid,
  ShimmerMobileCardList,
  ShimmerTableRows,
  type ColumnDef,
} from '../../../components/common/Shimmer';
import { FINANCE_NAV_ITEMS, apiList, apiMsg, apiOk, fmtDateTime } from './financeUtils';

/* ==========================================================================
   Data Loader Hooks
   ========================================================================== */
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

/* ==========================================================================
   Finance Shell & Header Primitives
   ========================================================================== */
export const FinanceShell: React.FC<{
  activeTab: string;
  onSubTabChange?: (tab: string) => void;
  children: React.ReactNode;
}> = ({ activeTab, onSubTabChange, children }) => {
  const router = useRouter();
  const pathname = usePathname();
  const basePrefix = pathname?.startsWith('/dashboard') ? '/dashboard/finance' : '/mc-portal/finance';

  const handleNav = (id: string) => {
    if (onSubTabChange) {
      onSubTabChange(id);
    } else {
      router.push(`${basePrefix}/${id}`);
    }
  };

  return (
    <div className="fin-root">
      {/* Mobile Quick Sub-Navigation Strip (< 769px) */}
      <div className="fin-tabs" role="tablist" aria-label="Platform Finance Sections">
        {FINANCE_NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`fin-tab ${activeTab === item.id ? 'on' : ''}`}
            onClick={() => handleNav(item.id)}
          >
            {item.shortLabel}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
};

export const FinancePageHeader: React.FC<{
  title: string;
  sub?: string;
  icon?: React.ReactNode;
  badge?: string;
  action?: React.ReactNode;
}> = ({ title, sub, icon, badge, action }) => (
  <div className="fin-header-card">
    <div className="fin-header-left">
      {icon && <div className="fin-header-icon">{icon}</div>}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="fin-title">{title}</h1>
          {badge && (
            <span className="fin-live-pill">
              <span className="fin-live-dot" />
              {badge}
            </span>
          )}
        </div>
        {sub && <p className="fin-sub">{sub}</p>}
      </div>
    </div>
    {action && <div className="fin-head-actions">{action}</div>}
  </div>
);

export const MiniSparkline: React.FC<{ heights?: number[]; color: string }> = ({
  heights = [30, 48, 42, 65, 58, 82, 95],
  color,
}) => {
  const safe = heights.length > 0 ? heights : [35, 50, 65, 80];
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 32, flexShrink: 0 }} aria-hidden="true">
      {safe.map((h, i) => (
        <div
          key={i}
          style={{
            width: 4,
            height: `${Math.max(16, Math.min(100, h))}%`,
            backgroundColor: color,
            borderRadius: 2,
            opacity: 0.35 + (i / Math.max(1, safe.length)) * 0.65,
            transition: 'height 0.3s ease',
          }}
        />
      ))}
    </div>
  );
};

export const FinanceKpiCard: React.FC<{
  label: string;
  value: string;
  sub?: string;
  pill?: { text: string; tone: 'green' | 'red' | 'purple' | 'amber' | 'gray' };
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  sparkline?: number[];
  sparkColor?: string;
}> = ({ label, value, sub, pill, icon, iconBg, iconColor, sparkline, sparkColor }) => (
  <div className="fin-kpi-card">
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0, flex: 1 }}>
      <div className="fin-kpi-icon" style={{ background: iconBg, color: iconColor }}>
        {icon}
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 3 }}>
          <span className="fin-kpi-label">{label}</span>
          {pill && <Badge tone={pill.tone}>{pill.text}</Badge>}
        </div>
        <div className="fin-kpi-value" title={value}>
          {value}
        </div>
        {sub && <div className="fin-kpi-sub">{sub}</div>}
      </div>
    </div>
    {sparkline && sparkline.length > 0 && (
      <MiniSparkline heights={sparkline} color={sparkColor || iconColor} />
    )}
  </div>
);

/* ==========================================================================
   Badges, Search, Pagination, Skeletons & Empty/Error States
   ========================================================================== */
export const Badge: React.FC<{
  tone?: 'green' | 'red' | 'gray' | 'purple' | 'amber' | 'blue';
  children: React.ReactNode;
}> = ({ tone = 'gray', children }) => <span className={`fin-badge ${tone}`}>{children}</span>;

export const SearchBox: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder }) => (
  <label className="fin-search">
    <Search size={16} />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder || 'Search…'}
    />
  </label>
);

export const RowAction: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  danger?: boolean;
  /** when set, the button is rendered disabled and this text is shown on hover */
  disabledReason?: string;
}> = ({ icon, label, onClick, danger, disabledReason }) => (
  <span className="fin-tip" data-tip={disabledReason || undefined}>
    <button
      type="button"
      className={`fin-icon-btn ${danger ? 'danger' : ''} ${disabledReason ? 'is-disabled' : ''}`}
      title={disabledReason ? undefined : label}
      aria-label={label}
      aria-disabled={Boolean(disabledReason)}
      onClick={disabledReason ? undefined : onClick}
    >
      {icon}
    </button>
  </span>
);

export const Pager: React.FC<{ meta?: any; onPage: (p: number) => void }> = ({ meta, onPage }) => {
  if (!meta) return null;
  const page = meta.page || 1;
  const totalPages = meta.totalPages || 1;
  const total = meta.total ?? 0;
  const limit = meta.limit || 20;
  if (totalPages <= 1 && total <= limit) return null;

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  return (
    <div className="mc-pagination" style={{ borderRadius: '0 0 14px 14px', borderTop: '1px solid var(--mc-border)' }}>
      <span>
        Showing <strong>{start}</strong>–<strong>{end}</strong> of <strong>{total}</strong>
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          className="mc-page-btn"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
          <span>Prev</span>
        </button>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#0F172A', padding: '0 4px' }}>
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="mc-page-btn"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
};

export const Empty: React.FC<{
  text: string;
  sub?: string;
  action?: React.ReactNode;
}> = ({ text, sub, action }) => (
  <div className="fin-empty">
    <div className="fin-empty-icon">
      <Inbox size={22} />
    </div>
    <div style={{ fontWeight: 700, fontSize: 14.5, color: '#0F172A' }}>{text}</div>
    {sub && <div style={{ fontSize: 12.5, color: '#64748B', maxWidth: 360 }}>{sub}</div>}
    {action && <div style={{ marginTop: 6 }}>{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="fin-error-card">
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <AlertCircle size={18} color="#DC2626" style={{ flexShrink: 0 }} />
      <div>
        <strong style={{ fontSize: 13.5, color: '#991B1B', display: 'block' }}>Could not load finance data</strong>
        <span style={{ fontSize: 12.5, color: '#B91C1C' }}>{message}</span>
      </div>
    </div>
    {onRetry && (
      <button type="button" className="mc-btn-secondary" onClick={onRetry}>
        <RefreshCw size={13} />
        <span>Retry</span>
      </button>
    )}
  </div>
);

export const Loading: React.FC = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
    <ShimmerMetricGrid count={4} />
    <div className="mc-card" style={{ padding: 20 }}>
      <Shimmer width="35%" height={18} style={{ marginBottom: 14 }} />
      <Shimmer width="100%" height={200} borderRadius={12} />
    </div>
  </div>
);

export const FinanceTableSkeleton: React.FC<{
  rows?: number;
  columns?: (string | number | ColumnDef)[];
}> = ({ rows = 6, columns }) => (
  <div className="mc-card-table">
    <div className="mc-desktop-only mc-table-wrap">
      <table className="mc-table">
        <tbody>
          <ShimmerTableRows rows={rows} columns={columns} />
        </tbody>
      </table>
    </div>
    <div className="mc-mobile-only">
      <ShimmerMobileCardList count={4} rowsCount={3} hasTags={false} />
    </div>
  </div>
);

/* ==========================================================================
   Modal / Bottom Sheet + Form Primitives
   ========================================================================== */
export const Sheet: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: number;
}> = ({ title, subtitle, onClose, children, footer, maxWidth = 540 }) => {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="mc-modal-overlay" onClick={onClose}>
      <div
        className="mc-modal-card"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <div className="mc-modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 750, color: '#0F172A' }}>{title}</h3>
            {subtitle && (
              <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748B' }}>{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="fin-icon-btn"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mc-modal-body">{children}</div>
        {footer && <div className="mc-modal-footer">{footer}</div>}
      </div>
    </div>
  );
};

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({
  label,
  hint,
  children,
}) => (
  <label className="fin-field">
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

export const SubmitBtn: React.FC<{
  busy?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
}> = ({ busy, onClick, children, danger }) => (
  <button
    type="button"
    className={`fin-btn ${danger ? 'danger' : 'primary'}`}
    disabled={busy}
    onClick={onClick}
  >
    {busy ? 'Saving…' : children}
  </button>
);

export function ReasonSheet({
  title,
  onSubmit,
  onClose,
}: {
  title: string;
  onSubmit: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <Sheet
      title={title}
      subtitle="Immutable audit & double-entry reversal protection"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="mc-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitBtn
            danger
            busy={busy}
            onClick={async () => {
              if (reason.trim().length < 3) return showErrorToast('Reason (3+ characters) is required');
              const ok = await showConfirmDialog({
                title: 'Are you sure?',
                text: 'This will reverse the entry and cannot be undone.',
                confirmButtonText: 'Yes, delete it',
              });
              if (!ok) return;
              setBusy(true);
              await onSubmit(reason.trim());
              setBusy(false);
            }}
          >
            Confirm Reversal
          </SubmitBtn>
        </>
      }
    >
      <div className="fin-note" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Posted ledger entries are never deleted. Confirming creates an offsetting reversal entry and records this reason in the finance audit log.
          </span>
        </div>
      </div>
      <Field label="Reason *">
        <textarea
          className="fin-input"
          style={{ height: 'auto', minHeight: 88, padding: '10px 12px', resize: 'vertical' }}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why this entry is being voided or reversed…"
        />
      </Field>
    </Sheet>
  );
}

/* ==========================================================================
   Immutable Finance Audit Log Modal
   ========================================================================== */
const AUDIT_ENTITIES = [
  { value: '', label: 'All Entities' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
  { value: 'ledger', label: 'Ledger' },
  { value: 'account', label: 'Account' },
  { value: 'income_category', label: 'Income Category' },
  { value: 'expense_category', label: 'Expense Category' },
];

export const AuditLogModal: React.FC<{
  initialEntity?: string;
  onClose: () => void;
}> = ({ initialEntity = '', onClose }) => {
  const [entity, setEntity] = useState(initialEntity);
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { data, loading, reload } = useLoad(
    () => getFinanceAudit({ page, limit: 15, ...(entity ? { entity } : {}) }),
    [page, entity]
  );
  const { items, meta } = apiList(data);

  const actionTone = (action: string): 'green' | 'red' | 'purple' | 'amber' | 'blue' => {
    const a = (action || '').toLowerCase();
    if (a.includes('create')) return 'green';
    if (a.includes('void') || a.includes('reverse')) return 'red';
    if (a.includes('transfer')) return 'blue';
    if (a.includes('adjust')) return 'amber';
    return 'purple';
  };

  return (
    <Sheet
      title="Finance Audit Trail"
      subtitle="Chronological immutable log of every balance-affecting and configuration action"
      onClose={onClose}
      maxWidth={740}
      footer={
        <button type="button" className="mc-btn-secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <select
          className="fin-input"
          style={{ width: 'auto', minWidth: 180 }}
          value={entity}
          onChange={(e) => {
            setPage(1);
            setEntity(e.target.value);
          }}
        >
          {AUDIT_ENTITIES.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <button type="button" className="mc-btn-secondary" onClick={reload} disabled={loading}>
          <RefreshCw size={13} className={loading ? 'spin-animate' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {loading && items.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Shimmer key={i} width="100%" height={54} borderRadius={10} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty text="No audit records found" sub="Actions taken in Platform Finance will appear here automatically." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map((log: any) => {
            const isOpen = expandedId === log._id;
            return (
              <div
                key={log._id}
                style={{
                  border: '1px solid var(--mc-border)',
                  borderRadius: 12,
                  padding: '11px 14px',
                  background: '#FFFFFF',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <History size={14} color="#6D3DF5" />
                    <Badge tone={actionTone(log.action)}>{log.action}</Badge>
                    <Badge tone="gray">{log.entity}</Badge>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: '#0F172A' }}>
                      {log.actorName || 'System / Admin'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: '#64748B' }}>{fmtDateTime(log.createdAt)}</span>
                    <button
                      type="button"
                      className="mc-page-btn"
                      onClick={() => setExpandedId(isOpen ? null : log._id)}
                    >
                      {isOpen ? 'Hide Diff' : 'Payload'}
                    </button>
                  </div>
                </div>
                {isOpen && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 8,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      fontSize: 11,
                      fontFamily: 'var(--font-mono, monospace)',
                      overflowX: 'auto',
                      maxHeight: 220,
                    }}
                  >
                    {log.before && (
                      <div style={{ marginBottom: 6 }}>
                        <strong style={{ color: '#DC2626' }}>BEFORE:</strong>
                        <pre style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>
                          {JSON.stringify(log.before, null, 2)}
                        </pre>
                      </div>
                    )}
                    {log.after && (
                      <div>
                        <strong style={{ color: '#059669' }}>AFTER:</strong>
                        <pre style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>
                          {JSON.stringify(log.after, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <div style={{ marginTop: 12 }}>
          <Pager meta={meta} onPage={setPage} />
        </div>
      )}
    </Sheet>
  );
};
