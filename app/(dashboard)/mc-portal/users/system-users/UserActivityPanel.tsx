'use client';
import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, Bot, ChevronDown, ChevronLeft, ChevronRight, Code2,
  Cpu, Inbox, MessageSquare, Receipt, Sparkles, User as UserIcon, Zap,
} from 'lucide-react';
import { get } from '../../../../helpers/api';

type Tab = 'transactions' | 'chats' | 'ai-usage';
const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'transactions', label: 'Transactions', icon: <Receipt size={15} /> },
  { key: 'chats', label: 'AI Chats', icon: <MessageSquare size={15} /> },
  { key: 'ai-usage', label: 'AI Usage', icon: <Zap size={15} /> },
];
const LIMIT = 20;
const CHAT_LIMIT = 100;

const C = {
  primary: '#4F46E5', primarySoft: '#EEF2FF', border: '#E5E7EB', muted: '#6B7280', text: '#111827',
  bg: '#F9FAFB', green: '#15803D', greenSoft: '#DCFCE7', red: '#B91C1C', redSoft: '#FEE2E2',
  amber: '#B45309', amberSoft: '#FEF3C7',
};

const fmtDate = (d: any) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const dayKey = (d: any) => (d ? new Date(d).toDateString() : '');
const dayLabel = (d: any) => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

const Pill = ({ children, bg, color }: { children: React.ReactNode; bg: string; color: string }) => (
  <span style={{ background: bg, color, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, textTransform: 'capitalize', whiteSpace: 'nowrap' }}>{children}</span>
);

const Stat = ({ label, value, icon, tint }: { label: string; value: React.ReactNode; icon: React.ReactNode; tint: string }) => (
  <div style={{ flex: 1, minWidth: 120, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
    <div style={{ width: 36, height: 36, borderRadius: 10, background: tint, display: 'grid', placeItems: 'center', color: C.primary }}>{icon}</div>
    <div>
      <div style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>{value}</div>
    </div>
  </div>
);

export default function UserActivityPanel({ userId }: { userId: string }) {
  const [tab, setTab] = useState<Tab>('transactions');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setPage(1); }, [tab, userId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    get(`/users/${userId}/activity/${tab}`, { page, limit: tab === 'chats' ? CHAT_LIMIT : LIMIT })
      .then((res: any) => {
        if (cancelled) return;
        if (res?.success === false) { setError(res?.message || 'Failed to load'); setItems([]); return; }
        setItems(res?.data?.items || []);
        setMeta(res?.data || {});
      })
      .catch(() => !cancelled && setError('Failed to load'))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [userId, tab, page]);

  const totalPages = Math.max(Math.ceil((meta.total || 0) / (tab === 'chats' ? CHAT_LIMIT : LIMIT)), 1);

  const renderTransaction = (t: any) => {
    const expense = t.mode === 'expense';
    const amt = Number(t.totalAmount || t.amount || 0);
    const rows: [string, any][] = [
      ['Category', t.category?.name], ['Source', t.source], ['Status', t.status],
      ['Amount', t.amount], ['Total', t.totalAmount], ['Due', t.dueAmount],
      ['Original', t.originalAmount ? `${t.originalAmount} ${t.originalCurrency || ''} (rate ${t.exchangeRate ?? '-'})` : null],
      ['Customer', [t.customerName, t.customerPhone].filter(Boolean).join(' • ')],
      ['Invoice', t.invoiceNumber], ['Payment method', t.paymentMethod?.name || t.paymentMethod?.title],
      ['Audio (sec)', t.audio_duration || null], ['Created', fmtDate(t.createdAt)], ['ID', t._id],
    ];
    return (
      <details key={t._id} className="ua-card" style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
        <summary style={{ cursor: 'pointer', listStyle: 'none', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}>
          <div style={{ width: 38, height: 38, borderRadius: 12, background: expense ? C.redSoft : C.greenSoft, color: expense ? C.red : C.green, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            {expense ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: C.text, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {t.title || t.category?.name || 'Untitled'}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 3, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: C.muted }}>{fmtDate(t.transactionDate || t.createdAt)}</span>
              {t.category?.name && <Pill bg={C.primarySoft} color={C.primary}>{t.category.name}</Pill>}
              {t.source && <Pill bg="#F3F4F6" color={C.muted}>{t.source}</Pill>}
              {t.status && <Pill bg={t.status === 'paid' || t.status === 'completed' ? C.greenSoft : C.amberSoft} color={t.status === 'paid' || t.status === 'completed' ? C.green : C.amber}>{t.status}</Pill>}
            </div>
          </div>
          <div style={{ fontWeight: 800, fontSize: 15, color: expense ? C.red : C.green }}>
            {expense ? '−' : '+'}{amt.toLocaleString()}
          </div>
          <ChevronDown size={16} color={C.muted} />
        </summary>
        <div style={{ borderTop: `1px dashed ${C.border}`, background: C.bg, padding: '12px 14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))', gap: 10 }}>
          {rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.4, color: C.muted, fontWeight: 600 }}>{k}</div>
              <div style={{ fontSize: 13, color: C.text, wordBreak: 'break-all' }}>{String(v)}</div>
            </div>
          ))}
        </div>
      </details>
    );
  };

  const renderChats = () => {
    // Frontend-only: newest on top. Items arrive oldest-first.
    // Each user input stays paired with its AI output; pairs are listed newest first.
    const pairs: any[][] = [];
    items.forEach((m) => {
      if (m.sender === 'user' || pairs.length === 0) pairs.push([m]);
      else pairs[pairs.length - 1].push(m);
    });
    const visible = pairs.reverse();
    const dayCount: Record<string, number> = {};
    visible.forEach((p) => p.forEach((m) => { const k = dayKey(m.createdAt); dayCount[k] = (dayCount[k] || 0) + 1; }));
    let lastDay = '';
    const ordered = visible.flat().map((m) => {
      const k = dayKey(m.createdAt);
      const divider = k !== lastDay;
      lastDay = k;
      return { m, divider, count: dayCount[k] };
    });
    return ordered.map(({ m, divider, count }) => {
      const mine = m.sender === 'user';
      const intent = !mine && typeof m.metadata?.intent === 'string' ? m.metadata.intent : null;
      return (
        <React.Fragment key={m._id}>
          {divider && (
            <div style={{ textAlign: 'center', margin: '8px 0 2px' }}>
              <span style={{ fontSize: 11, color: C.muted, background: '#F3F4F6', padding: '3px 12px', borderRadius: 999, fontWeight: 600 }}>{dayLabel(m.createdAt)} · {count} msg</span>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: mine ? 'row-reverse' : 'row', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', color: '#fff', background: mine ? 'linear-gradient(135deg,#6366F1,#4F46E5)' : 'linear-gradient(135deg,#10B981,#059669)' }}>
              {mine ? <UserIcon size={16} /> : <Bot size={16} />}
            </div>
            <div style={{ maxWidth: '82%' }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase', color: mine ? C.primary : C.green, textAlign: mine ? 'right' : 'left', marginBottom: 3 }}>
                {mine ? 'User input' : 'AI output'}
                {intent && <span style={{ marginLeft: 8, background: C.amberSoft, color: C.amber, padding: '1px 7px', borderRadius: 999 }}>{intent}</span>}
              </div>
              <div style={{
                whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 13.5, lineHeight: 1.5, padding: '10px 14px',
                borderRadius: mine ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
                background: mine ? 'linear-gradient(135deg,#6366F1,#4F46E5)' : '#fff',
                color: mine ? '#fff' : C.text, border: mine ? 'none' : `1px solid ${C.border}`,
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
              }}>
                {m.message || '—'}
              </div>
              <div style={{ fontSize: 10.5, color: C.muted, marginTop: 3, textAlign: mine ? 'right' : 'left' }}>
                {fmtDate(m.createdAt)}
              </div>
              {!mine && m.metadata && (
                <details style={{ marginTop: 4 }}>
                  <summary style={{ cursor: 'pointer', fontSize: 11.5, color: C.primary, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, listStyle: 'none' }}>
                    <Code2 size={13} /> Full AI response
                  </summary>
                  <pre style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#0F172A', color: '#E2E8F0', padding: 12, borderRadius: 12, fontSize: 11.5, maxHeight: 280, overflow: 'auto' }}>
                    {JSON.stringify(m.metadata, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          </div>
        </React.Fragment>
      );
    });
  };

  const renderUsage = (l: any) => {
    const inT = Number(l.input_tokens || 0);
    const outT = Number(l.output_tokens || 0);
    const total = inT + outT || 1;
    return (
      <div key={l._id} style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: '12px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: C.primarySoft, color: C.primary, display: 'grid', placeItems: 'center' }}><Cpu size={16} /></div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: C.text }}>{l.model || '—'}</div>
              <div style={{ fontSize: 11, color: C.muted }}>{fmtDate(l.createdAt)}</div>
            </div>
          </div>
          <Pill bg={C.amberSoft} color={C.amber}>{Number(l.spend_credit || 0).toFixed(2)} credits</Pill>
        </div>
        <div style={{ display: 'flex', height: 6, borderRadius: 999, overflow: 'hidden', background: '#F3F4F6', margin: '10px 0 6px' }}>
          <div style={{ width: `${(inT / total) * 100}%`, background: '#6366F1' }} />
          <div style={{ width: `${(outT / total) * 100}%`, background: '#10B981' }} />
        </div>
        <div style={{ fontSize: 12.5, color: l.message_preview ? '#1F2937' : C.muted, background: '#F8FAFC', border: `1px dashed ${C.border}`, borderRadius: 8, padding: '6px 10px', fontStyle: l.message_preview ? 'normal' : 'italic', wordBreak: 'break-word' }}>
          {l.message_preview ? <>Input: “{l.message_preview}”</> : 'No preview (older log — chat/transaction may have been deleted separately)'}
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 11.5, color: C.muted, flexWrap: 'wrap' }}>
          <span><span style={{ color: '#6366F1' }}>●</span> In {inT.toLocaleString()}</span>
          <span><span style={{ color: '#10B981' }}>●</span> Out {outT.toLocaleString()}</span>
          {l.processing_time != null && <span>⏱ {l.processing_time} ms</span>}
          {l.audio_duration ? <span>🎙 {l.audio_duration}s</span> : null}
        </div>
      </div>
    );
  };

  const btn = (disabled: boolean): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: 8,
    border: `1px solid ${C.border}`, background: '#fff', color: disabled ? '#D1D5DB' : C.text, cursor: disabled ? 'not-allowed' : 'pointer',
  });

  return (
    <div style={{ marginTop: 22 }}>
      <style>{`.ua-card summary::-webkit-details-marker{display:none}.ua-card[open] summary svg:last-child{transform:rotate(180deg)}.ua-card{transition:box-shadow .15s}.ua-card:hover{box-shadow:0 4px 14px rgba(79,70,229,.10)}`}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Sparkles size={16} color={C.primary} />
        <span style={{ fontWeight: 800, fontSize: 15, color: C.text }}>User Activity</span>
        <span style={{ fontSize: 11, color: C.muted }}>read-only monitor</span>
      </div>

      <div style={{ display: 'inline-flex', gap: 4, padding: 4, background: '#F3F4F6', borderRadius: 12, marginBottom: 14 }}>
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: 'pointer', border: 'none',
              background: tab === t.key ? '#fff' : 'transparent', color: tab === t.key ? C.primary : C.muted,
              boxShadow: tab === t.key ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
            }}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {tab === 'ai-usage' && meta.summary && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <Stat label="Requests" value={Number(meta.summary.requests || 0).toLocaleString()} icon={<MessageSquare size={17} />} tint={C.primarySoft} />
          <Stat label="Tokens" value={Number(meta.summary.tokens || 0).toLocaleString()} icon={<Cpu size={17} />} tint="#ECFDF5" />
          <Stat label="Credits" value={Number(meta.summary.credits || 0).toFixed(2)} icon={<Zap size={17} />} tint={C.amberSoft} />
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2].map((i) => <div key={i} style={{ height: 62, borderRadius: 14, background: 'linear-gradient(90deg,#F3F4F6,#E5E7EB,#F3F4F6)' }} />)}
        </div>
      ) : error ? (
        <div style={{ background: C.redSoft, color: C.red, padding: '10px 14px', borderRadius: 12, fontSize: 13 }}>{error}</div>
      ) : items.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '28px 0', color: C.muted, background: C.bg, borderRadius: 14, border: `1px dashed ${C.border}` }}>
          <Inbox size={26} style={{ margin: '0 auto 6px', display: 'block' }} />
          <div style={{ fontSize: 13, fontWeight: 600 }}>No data yet</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tab === 'chats' ? 12 : 8, ...(tab === 'chats' ? { background: C.bg, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14 } : {}) }}>
          {tab === 'transactions' && items.map(renderTransaction)}
          {tab === 'chats' && renderChats()}
          {tab === 'ai-usage' && items.map(renderUsage)}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
        <span style={{ fontSize: 12, color: C.muted }}>Total <b style={{ color: C.text }}>{meta.total ?? 0}</b></span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: C.muted }}>
          <button style={btn(page <= 1)} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={16} /></button>
          <span>Page <b style={{ color: C.text }}>{page}</b> / {totalPages}</span>
          <button style={btn(page >= totalPages)} disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}
