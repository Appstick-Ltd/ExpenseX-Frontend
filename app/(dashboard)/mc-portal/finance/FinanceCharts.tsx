'use client';
import React, { useMemo, useState } from 'react';
import { BarChart3, TrendingUp, Activity, Layers } from 'lucide-react';
import {
  EXPENSE_CHART_PALETTE,
  INCOME_CHART_PALETTE,
  fmtCompactNumber,
  fmtMoney,
  fmtShortDateLabel,
  fromMinor,
} from './financeUtils';

export interface TrendPoint {
  date: string;
  income: number;
  expense: number;
}

export interface CategoryRow {
  name: string;
  amount: number;
}

function getNiceCeiling(val: number): number {
  if (val <= 0) return 100;
  if (val <= 10) return 10;
  if (val <= 25) return 25;
  if (val <= 50) return 50;
  if (val <= 100) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(val));
  const norm = val / magnitude;
  if (norm <= 1.5) return 1.5 * magnitude;
  if (norm <= 2) return 2 * magnitude;
  if (norm <= 2.5) return 2.5 * magnitude;
  if (norm <= 5) return 5 * magnitude;
  if (norm <= 7.5) return 7.5 * magnitude;
  return 10 * magnitude;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  return pts.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cpX1 = prev.x + (pt.x - prev.x) / 2;
    const cpY1 = prev.y;
    const cpX2 = prev.x + (pt.x - prev.x) / 2;
    const cpY2 = pt.y;
    return `${acc} C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${pt.x} ${pt.y}`;
  }, '');
}

/* ==========================================================================
   1. Cashflow Trend Chart (Area Flow / Grouped Bars / Cumulative Net)
   ========================================================================== */
export const CashflowTrendChart: React.FC<{
  trend: TrendPoint[];
  currency: string;
  loading?: boolean;
}> = ({ trend, currency, loading }) => {
  const [mode, setMode] = useState<'area' | 'bars' | 'net'>('area');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showIncome, setShowIncome] = useState(true);
  const [showExpense, setShowExpense] = useState(true);
  const [showNet, setShowNet] = useState(true);

  const series = useMemo(() => {
    let runningNet = 0;
    return (trend || []).map((t) => {
      const incMajor = fromMinor(t.income || 0, currency);
      const expMajor = fromMinor(t.expense || 0, currency);
      const netMinor = (t.income || 0) - (t.expense || 0);
      const netMajor = fromMinor(netMinor, currency);
      runningNet += netMajor;
      return {
        date: t.date,
        label: fmtShortDateLabel(t.date),
        incomeMinor: t.income || 0,
        expenseMinor: t.expense || 0,
        netMinor,
        incMajor,
        expMajor,
        netMajor,
        runningNet,
      };
    });
  }, [trend, currency]);

  const svgW = 680;
  const svgH = 250;
  const padL = 62;
  const padR = 22;
  const padT = 22;
  const padB = 34;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const scale = useMemo(() => {
    if (mode === 'net') {
      const vals = series.map((s) => s.runningNet);
      const maxRaw = Math.max(0, ...vals);
      const minRaw = Math.min(0, ...vals);
      const spanMax = getNiceCeiling(Math.max(Math.abs(maxRaw), Math.abs(minRaw), 10) * 1.15);
      const hasNeg = minRaw < 0;
      const yMin = hasNeg ? -spanMax : 0;
      const yMax = maxRaw > 0 || !hasNeg ? spanMax : 0;
      const totalSpan = Math.max(1, yMax - yMin);
      const ticks = hasNeg
        ? [yMax, yMax / 2, 0, yMin / 2, yMin]
        : [yMax, yMax * 0.75, yMax * 0.5, yMax * 0.25, 0];
      return { yMin, yMax, totalSpan, ticks };
    }

    const candidates: number[] = [];
    series.forEach((s) => {
      if (showIncome) candidates.push(s.incMajor);
      if (showExpense) candidates.push(s.expMajor);
      if (mode === 'area' && showNet) candidates.push(Math.max(0, s.netMajor));
    });
    const rawMax = Math.max(10, ...candidates);
    const yMax = getNiceCeiling(rawMax * 1.16);
    const ticks = [yMax, yMax * 0.75, yMax * 0.5, yMax * 0.25, 0];
    return { yMin: 0, yMax, totalSpan: yMax, ticks };
  }, [series, mode, showIncome, showExpense, showNet]);

  const mapY = (val: number) => {
    const ratio = (val - scale.yMin) / scale.totalSpan;
    return padT + chartH - ratio * chartH;
  };

  const zeroY = mapY(0);

  const coords = useMemo(() => {
    const n = series.length;
    return series.map((s, idx) => {
      const x =
        n <= 1
          ? padL + chartW / 2
          : mode === 'bars'
            ? padL + ((idx + 0.5) / n) * chartW
            : padL + (idx / (n - 1)) * chartW;
      return {
        ...s,
        x,
        yInc: mapY(s.incMajor),
        yExp: mapY(s.expMajor),
        yNet: mapY(Math.max(scale.yMin, s.netMajor)),
        yRun: mapY(s.runningNet),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, mode, scale]);

  const incPath = buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yInc })));
  const expPath = buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yExp })));
  const netPath = buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yNet })));
  const runPath = buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yRun })));

  const incArea =
    coords.length > 1
      ? `${incPath} L ${coords[coords.length - 1].x} ${zeroY} L ${coords[0].x} ${zeroY} Z`
      : '';
  const expArea =
    coords.length > 1
      ? `${expPath} L ${coords[coords.length - 1].x} ${zeroY} L ${coords[0].x} ${zeroY} Z`
      : '';
  const runArea =
    coords.length > 1
      ? `${runPath} L ${coords[coords.length - 1].x} ${zeroY} L ${coords[0].x} ${zeroY} Z`
      : '';

  const labelStep = Math.max(1, Math.ceil(coords.length / 7));
  const activeIdx =
    hoveredIdx !== null && hoveredIdx < coords.length
      ? hoveredIdx
      : coords.length > 0
        ? coords.length - 1
        : null;
  const activePt = activeIdx !== null ? coords[activeIdx] : null;
  const tooltipLeftPct = activePt ? Math.max(14, Math.min(86, (activePt.x / svgW) * 100)) : 50;

  return (
    <div className="fin-chart-card">
      <div className="fin-chart-head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750, color: '#0F172A' }}>
              Cashflow &amp; Margin Trajectory
            </h3>
            <span className="fin-pill-tag">{currency}</span>
          </div>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748B' }}>
            {mode === 'area'
              ? 'Daily posted income vs expenses with net cashflow curve'
              : mode === 'bars'
                ? 'Side-by-side daily revenue and expense comparison'
                : 'Cumulative net cashflow accumulation across selected dates'}
          </p>
        </div>

        <div className="fin-seg-group" role="tablist" aria-label="Chart view mode">
          <button
            type="button"
            className={`fin-seg-btn ${mode === 'area' ? 'on' : ''}`}
            onClick={() => setMode('area')}
          >
            <TrendingUp size={13} />
            <span>Area</span>
          </button>
          <button
            type="button"
            className={`fin-seg-btn ${mode === 'bars' ? 'on' : ''}`}
            onClick={() => setMode('bars')}
          >
            <BarChart3 size={13} />
            <span>Bars</span>
          </button>
          <button
            type="button"
            className={`fin-seg-btn ${mode === 'net' ? 'on' : ''}`}
            onClick={() => setMode('net')}
          >
            <Activity size={13} />
            <span>Net</span>
          </button>
        </div>
      </div>

      {loading && series.length === 0 ? (
        <div className="mc-shimmer" style={{ width: '100%', height: 240, borderRadius: 12 }} />
      ) : series.length === 0 ? (
        <div className="fin-chart-empty">
          <BarChart3 size={28} color="#94A3B8" />
          <div>
            <strong>No ledger activity in this date range</strong>
            <p>Adjust the filter window or record an income/expense entry to visualize cashflow.</p>
          </div>
        </div>
      ) : (
        <>
          <div style={{ position: 'relative', width: '100%', overflow: 'visible' }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
              <defs>
                <linearGradient id="finIncGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="finExpGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#EF4444" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="finRunGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6D3DF5" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#6D3DF5" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Y-Axis Gridlines & Labels */}
              {scale.ticks.map((val, i) => {
                const y = mapY(val);
                const isZero = Math.abs(val) < 0.0001;
                return (
                  <g key={i}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke={isZero ? '#CBD5E1' : '#F1F5F9'}
                      strokeWidth={isZero ? 1.2 : 1}
                      strokeDasharray={isZero && mode === 'net' ? '4 3' : undefined}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="10.5"
                      fill="#94A3B8"
                      fontWeight="500"
                    >
                      {fmtCompactNumber(val, currency)}
                    </text>
                  </g>
                );
              })}

              {/* Hover vertical crosshair */}
              {activePt && (
                <line
                  x1={activePt.x}
                  y1={padT}
                  x2={activePt.x}
                  y2={padT + chartH}
                  stroke="#CBD5E1"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {/* Mode: AREA */}
              {mode === 'area' && (
                <>
                  {showIncome && incArea && <path d={incArea} fill="url(#finIncGrad)" />}
                  {showExpense && expArea && <path d={expArea} fill="url(#finExpGrad)" />}
                  {showIncome && incPath && (
                    <path d={incPath} fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
                  )}
                  {showExpense && expPath && (
                    <path d={expPath} fill="none" stroke="#EF4444" strokeWidth="2.25" strokeLinecap="round" />
                  )}
                  {showNet && netPath && (
                    <path
                      d={netPath}
                      fill="none"
                      stroke="#6D3DF5"
                      strokeWidth="1.8"
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}

              {/* Mode: BARS */}
              {mode === 'bars' &&
                coords.map((pt, idx) => {
                  const slotW = chartW / Math.max(1, coords.length);
                  const barW = Math.max(4, Math.min(18, slotW * 0.34));
                  const gap = Math.max(2, Math.min(5, slotW * 0.08));
                  const incH = Math.max(2, zeroY - pt.yInc);
                  const expH = Math.max(2, zeroY - pt.yExp);
                  const isActive = idx === activeIdx;

                  return (
                    <g key={pt.date}>
                      {isActive && (
                        <rect
                          x={pt.x - slotW * 0.42}
                          y={padT}
                          width={slotW * 0.84}
                          height={chartH}
                          rx={6}
                          fill="rgba(109, 61, 245, 0.05)"
                        />
                      )}
                      {showIncome && (
                        <rect
                          x={showExpense ? pt.x - barW - gap / 2 : pt.x - barW / 2}
                          y={pt.incMajor > 0 ? pt.yInc : zeroY - 2}
                          width={barW}
                          height={pt.incMajor > 0 ? incH : 2}
                          rx={3}
                          fill={isActive ? '#059669' : '#10B981'}
                          opacity={isActive ? 1 : 0.88}
                        />
                      )}
                      {showExpense && (
                        <rect
                          x={showIncome ? pt.x + gap / 2 : pt.x - barW / 2}
                          y={pt.expMajor > 0 ? pt.yExp : zeroY - 2}
                          width={barW}
                          height={pt.expMajor > 0 ? expH : 2}
                          rx={3}
                          fill={isActive ? '#DC2626' : '#EF4444'}
                          opacity={isActive ? 1 : 0.86}
                        />
                      )}
                    </g>
                  );
                })}

              {/* Mode: CUMULATIVE NET */}
              {mode === 'net' && (
                <>
                  {runArea && <path d={runArea} fill="url(#finRunGrad)" />}
                  {runPath && (
                    <path d={runPath} fill="none" stroke="#6D3DF5" strokeWidth="2.75" strokeLinecap="round" />
                  )}
                </>
              )}

              {/* Points, X labels, and wide interactive hit zones */}
              {coords.map((pt, idx) => {
                const isActive = idx === activeIdx;
                const showLabel = idx % labelStep === 0 || idx === coords.length - 1;
                const hitW = Math.max(16, chartW / Math.max(1, coords.length));

                return (
                  <g key={pt.date}>
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={svgH - 10}
                        textAnchor="middle"
                        fontSize="10.5"
                        fill={isActive ? '#0F172A' : '#64748B'}
                        fontWeight={isActive ? '700' : '500'}
                      >
                        {pt.label}
                      </text>
                    )}

                    {mode === 'area' && showIncome && (
                      <circle
                        cx={pt.x}
                        cy={pt.yInc}
                        r={isActive ? 5 : coords.length <= 15 ? 3 : 0}
                        fill="#FFFFFF"
                        stroke="#10B981"
                        strokeWidth={isActive ? 2.5 : 2}
                      />
                    )}
                    {mode === 'area' && showExpense && (
                      <circle
                        cx={pt.x}
                        cy={pt.yExp}
                        r={isActive ? 5 : coords.length <= 15 ? 3 : 0}
                        fill="#FFFFFF"
                        stroke="#EF4444"
                        strokeWidth={isActive ? 2.5 : 2}
                      />
                    )}
                    {mode === 'net' && (
                      <circle
                        cx={pt.x}
                        cy={pt.yRun}
                        r={isActive ? 5.5 : coords.length <= 15 ? 3.5 : 0}
                        fill="#FFFFFF"
                        stroke="#6D3DF5"
                        strokeWidth={isActive ? 3 : 2}
                      />
                    )}

                    <rect
                      x={pt.x - hitW / 2}
                      y={padT}
                      width={hitW}
                      height={chartH + 20}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(idx === hoveredIdx ? null : idx)}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Interactive Floating Tooltip */}
            {activePt && (
              <div
                style={{
                  position: 'absolute',
                  left: `${tooltipLeftPct}%`,
                  top: 6,
                  transform: 'translateX(-50%)',
                  background: '#0F172A',
                  color: '#FFFFFF',
                  padding: '8px 12px',
                  borderRadius: 10,
                  fontSize: 11.5,
                  boxShadow: '0 10px 24px -4px rgba(15, 23, 42, 0.35)',
                  pointerEvents: 'none',
                  zIndex: 12,
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <span style={{ color: '#94A3B8', fontWeight: 600 }}>{activePt.label}</span>
                {mode === 'net' ? (
                  <span style={{ fontWeight: 700, color: activePt.runningNet >= 0 ? '#34D399' : '#FCA5A5' }}>
                    Cumulative: {activePt.runningNet >= 0 ? '+' : ''}
                    {fmtMoney(Math.round(activePt.runningNet * 100), currency)}
                  </span>
                ) : (
                  <>
                    <span style={{ color: '#34D399', fontWeight: 700 }}>
                      +{fmtMoney(activePt.incomeMinor, currency)}
                    </span>
                    <span style={{ color: '#FCA5A5', fontWeight: 700 }}>
                      −{fmtMoney(activePt.expenseMinor, currency)}
                    </span>
                    <span style={{ color: '#C4B5FD', fontWeight: 700 }}>
                      Net {activePt.netMinor >= 0 ? '+' : ''}
                      {fmtMoney(activePt.netMinor, currency)}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Interactive Series Legend */}
          <div className="fin-chart-legend">
            {mode !== 'net' ? (
              <>
                <button
                  type="button"
                  className={`fin-legend-pill ${showIncome ? 'on' : 'off'}`}
                  onClick={() => setShowIncome((v) => !v)}
                >
                  <span className="fin-dot" style={{ background: '#10B981' }} />
                  <span>Income</span>
                </button>
                <button
                  type="button"
                  className={`fin-legend-pill ${showExpense ? 'on' : 'off'}`}
                  onClick={() => setShowExpense((v) => !v)}
                >
                  <span className="fin-dot" style={{ background: '#EF4444' }} />
                  <span>Expenses</span>
                </button>
                {mode === 'area' && (
                  <button
                    type="button"
                    className={`fin-legend-pill ${showNet ? 'on' : 'off'}`}
                    onClick={() => setShowNet((v) => !v)}
                  >
                    <span className="fin-dot dashed" style={{ borderColor: '#6D3DF5' }} />
                    <span>Daily Net</span>
                  </button>
                )}
              </>
            ) : (
              <span className="fin-legend-pill on" style={{ cursor: 'default' }}>
                <span className="fin-dot" style={{ background: '#6D3DF5' }} />
                <span>Cumulative Net Balance Change</span>
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
};

/* ==========================================================================
   2. Margin Health & Cashflow Ratio Gauge Card
   ========================================================================== */
export const MarginHealthCard: React.FC<{
  income: number;
  expense: number;
  net: number;
  currency: string;
  daysCount: number;
}> = ({ income, expense, net, currency, daysCount }) => {
  const totalVolume = Math.max(1, income + expense);
  const incomePct = income + expense > 0 ? Math.round((income / totalVolume) * 100) : 0;
  const expensePct = income + expense > 0 ? 100 - incomePct : 0;

  const marginPct = income > 0 ? Math.round(((income - expense) / income) * 1000) / 10 : expense > 0 ? -100 : 0;
  const burnRatio = income > 0 ? Math.round((expense / income) * 1000) / 10 : expense > 0 ? 100 : 0;
  const clampedGauge = Math.max(0, Math.min(100, income > 0 ? Math.max(0, marginPct) : 0));

  const radius = 52;
  const halfCirc = Math.PI * radius;
  const dashLen = (clampedGauge / 100) * halfCirc;

  const healthStatus =
    income === 0 && expense === 0
      ? { label: 'No Activity', bg: '#F1F5F9', color: '#475569' }
      : net > 0 && marginPct >= 25
        ? { label: 'Healthy Surplus', bg: '#ECFDF5', color: '#059669' }
        : net >= 0
          ? { label: 'Tight Margin', bg: '#FFFBEB', color: '#B45309' }
          : { label: 'Net Deficit', bg: '#FEF2F2', color: '#DC2626' };

  const safeDays = Math.max(1, daysCount);
  const dailyAvgIn = Math.round(income / safeDays);
  const dailyAvgOut = Math.round(expense / safeDays);

  return (
    <div className="fin-chart-card" style={{ justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750, color: '#0F172A' }}>
            Cashflow Health
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748B' }}>
            Operating margin &amp; burn efficiency
          </p>
        </div>
        <span
          style={{
            padding: '4px 10px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            background: healthStatus.bg,
            color: healthStatus.color,
          }}
        >
          {healthStatus.label}
        </span>
      </div>

      {/* Semi-Circular Margin Gauge */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 0 2px' }}>
        <div style={{ position: 'relative', width: 176, height: 102 }}>
          <svg viewBox="0 0 140 82" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
            <defs>
              <linearGradient id="finMarginGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={net >= 0 ? '#10B981' : '#EF4444'} />
                <stop offset="100%" stopColor={net >= 0 ? '#6D3DF5' : '#FF5A36'} />
              </linearGradient>
            </defs>
            <path
              d="M 18 70 A 52 52 0 0 1 122 70"
              fill="none"
              stroke="#EEF2F7"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 18 70 A 52 52 0 0 1 122 70"
              fill="none"
              stroke="url(#finMarginGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${dashLen.toFixed(1)} ${halfCirc.toFixed(1)}`}
              style={{ transition: 'stroke-dasharray 0.5s ease' }}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 6,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: '-0.03em',
                color: net >= 0 ? '#0F172A' : '#DC2626',
              }}
            >
              {marginPct > 0 ? `+${marginPct}%` : `${marginPct}%`}
            </div>
            <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Net Operating Margin</div>
          </div>
        </div>
      </div>

      {/* Income vs Expense Volume Split Bar */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11.5,
            fontWeight: 650,
            marginBottom: 6,
          }}
        >
          <span style={{ color: '#059669' }}>Inflow {incomePct}%</span>
          <span style={{ color: '#DC2626' }}>Outflow {expensePct}%</span>
        </div>
        <div
          style={{
            height: 8,
            borderRadius: 999,
            background: '#F1F5F9',
            overflow: 'hidden',
            display: 'flex',
            gap: income > 0 && expense > 0 ? 2 : 0,
          }}
        >
          {income > 0 && (
            <div
              style={{
                width: `${incomePct}%`,
                background: 'linear-gradient(90deg, #34D399, #059669)',
                borderRadius: 999,
              }}
            />
          )}
          {expense > 0 && (
            <div
              style={{
                width: `${expensePct}%`,
                background: 'linear-gradient(90deg, #F87171, #DC2626)',
                borderRadius: 999,
              }}
            />
          )}
        </div>
      </div>

      {/* Unit Metrics */}
      <div className="fin-health-grid">
        <div className="fin-health-cell">
          <span>Daily Avg In</span>
          <strong style={{ color: '#059669' }}>{fmtMoney(dailyAvgIn, currency)}</strong>
        </div>
        <div className="fin-health-cell">
          <span>Daily Avg Burn</span>
          <strong style={{ color: '#DC2626' }}>{fmtMoney(dailyAvgOut, currency)}</strong>
        </div>
        <div className="fin-health-cell">
          <span>Expense / Income</span>
          <strong>{burnRatio}%</strong>
        </div>
        <div className="fin-health-cell">
          <span>Window</span>
          <strong>{safeDays} {safeDays === 1 ? 'day' : 'days'}</strong>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   3. Interactive Category Donut Chart + Ranked Share Bars
   ========================================================================== */
export const CategoryDonutChart: React.FC<{
  title: string;
  subtitle: string;
  rows: CategoryRow[];
  currency: string;
  tone: 'in' | 'out';
  emptyText?: string;
}> = ({ title, subtitle, rows, currency, tone, emptyText = 'No posted entries in range' }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const palette = tone === 'in' ? INCOME_CHART_PALETTE : EXPENSE_CHART_PALETTE;

  const { slices, total } = useMemo(() => {
    const clean = (rows || []).filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount);
    const sum = clean.reduce((acc, r) => acc + r.amount, 0);
    if (clean.length <= 6) {
      return {
        total: sum,
        slices: clean.map((r, i) => ({
          ...r,
          color: palette[i % palette.length],
          pct: sum > 0 ? (r.amount / sum) * 100 : 0,
        })),
      };
    }
    const top = clean.slice(0, 5);
    const restSum = clean.slice(5).reduce((acc, r) => acc + r.amount, 0);
    const combined = [...top, { name: `Other (${clean.length - 5})`, amount: restSum }];
    return {
      total: sum,
      slices: combined.map((r, i) => ({
        ...r,
        color: palette[i % palette.length],
        pct: sum > 0 ? (r.amount / sum) * 100 : 0,
      })),
    };
  }, [rows, palette]);

  const r = 42;
  const circ = 2 * Math.PI * r;
  const segments = useMemo(() => {
    return slices.reduce<{
      items: Array<(typeof slices)[number] & { dashArray: string; dashOffset: string }>;
      acc: number;
    }>(
      (state, s) => {
        const len = (s.pct / 100) * circ;
        const offset = -state.acc;
        return {
          items: [
            ...state.items,
            {
              ...s,
              dashArray: `${Math.max(0, len - (slices.length > 1 ? 1.2 : 0)).toFixed(2)} ${circ.toFixed(2)}`,
              dashOffset: offset.toFixed(2),
            },
          ],
          acc: state.acc + len,
        };
      },
      { items: [], acc: 0 }
    ).items;
  }, [slices, circ]);

  const activeSlice = hoverIdx !== null && segments[hoverIdx] ? segments[hoverIdx] : null;

  return (
    <div className="fin-chart-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750, color: '#0F172A' }}>{title}</h3>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748B' }}>{subtitle}</p>
        </div>
        {total > 0 && (
          <span className={`fin-badge ${tone === 'in' ? 'green' : 'red'}`}>
            {rows.length} {rows.length === 1 ? 'category' : 'categories'}
          </span>
        )}
      </div>

      {slices.length === 0 ? (
        <div className="fin-chart-empty" style={{ minHeight: 170 }}>
          <Layers size={24} color="#94A3B8" />
          <div>
            <strong>{emptyText}</strong>
          </div>
        </div>
      ) : (
        <div className="fin-donut-layout">
          {/* Interactive SVG Ring */}
          <div style={{ position: 'relative', width: 156, height: 156, flexShrink: 0 }}>
            <svg viewBox="0 0 112 112" style={{ transform: 'rotate(-90deg)', width: '100%', height: '100%' }}>
              <circle cx="56" cy="56" r={r} fill="transparent" stroke="#F1F5F9" strokeWidth="14" />
              {segments.map((seg, idx) => {
                const isHover = hoverIdx === idx;
                return (
                  <circle
                    key={seg.name}
                    cx="56"
                    cy="56"
                    r={r}
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth={isHover ? 17 : 14}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    opacity={hoverIdx !== null && !isHover ? 0.45 : 1}
                    style={{ cursor: 'pointer', transition: 'all 0.18s ease' }}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                  />
                );
              })}
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                padding: 18,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', lineHeight: 1.15 }}>
                {activeSlice
                  ? `${activeSlice.pct.toFixed(1)}%`
                  : fmtCompactNumber(fromMinor(total, currency), currency)}
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: '#64748B',
                  marginTop: 2,
                  maxWidth: 88,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeSlice ? activeSlice.name : 'Total'}
              </div>
            </div>
          </div>

          {/* Ranked Category Breakdown */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
            {segments.map((seg, idx) => {
              const isHover = hoverIdx === idx;
              return (
                <div
                  key={seg.name}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: 8,
                    background: isHover ? '#F8FAFC' : 'transparent',
                    transition: 'background 0.15s ease',
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 12.5,
                      marginBottom: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: seg.color,
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontWeight: 600,
                          color: '#0F172A',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {seg.name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <strong style={{ fontSize: 12.5, color: '#0F172A' }}>
                        {fmtMoney(seg.amount, currency)}
                      </strong>
                      <span style={{ fontSize: 11, fontWeight: 650, color: '#64748B', minWidth: 34, textAlign: 'right' }}>
                        {seg.pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                  <div className="fin-bar-track">
                    <i
                      style={{
                        width: `${Math.max(3, seg.pct)}%`,
                        background: seg.color,
                        transition: 'width 0.35s ease',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   4. Platform Accounts Balance & Inflow/Outflow Comparison Chart
   ========================================================================== */
export const AccountsFlowChart: React.FC<{ accounts: any[] }> = ({ accounts }) => {
  const activeAccounts = useMemo(() => (accounts || []).filter((a) => a.status !== 'archived'), [accounts]);
  const currencies = useMemo(
    () => Array.from(new Set(activeAccounts.map((a) => a.currency || 'USD'))),
    [activeAccounts]
  );
  const [selectedCur, setSelectedCur] = useState<string>('');
  const activeCur = selectedCur && currencies.includes(selectedCur) ? selectedCur : currencies[0] || 'USD';

  const scoped = useMemo(
    () => activeAccounts.filter((a) => (a.currency || 'USD') === activeCur),
    [activeAccounts, activeCur]
  );

  const maxFlow = useMemo(
    () => Math.max(1, ...scoped.map((a) => Math.max(Math.abs(a.balance || 0), a.inflow || 0, a.outflow || 0))),
    [scoped]
  );
  const totalBalance = useMemo(() => scoped.reduce((s, a) => s + (a.balance || 0), 0), [scoped]);

  if (activeAccounts.length === 0) return null;

  return (
    <div className="fin-chart-card">
      <div className="fin-chart-head">
        <div>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 750, color: '#0F172A' }}>
            Treasury Balance &amp; Flow Distribution
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748B' }}>
            Current liquid balance vs lifetime inflow &amp; outflow per account ({activeCur})
          </p>
        </div>

        {currencies.length > 1 && (
          <div className="fin-seg-group">
            {currencies.map((c) => (
              <button
                key={c}
                type="button"
                className={`fin-seg-btn ${activeCur === c ? 'on' : ''}`}
                onClick={() => setSelectedCur(c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {scoped.map((acc) => {
          const share = totalBalance > 0 ? Math.max(0, Math.round(((acc.balance || 0) / totalBalance) * 100)) : 0;
          const balPct = Math.max(2, (Math.max(0, acc.balance || 0) / maxFlow) * 100);
          const inPct = Math.max(acc.inflow > 0 ? 2 : 0, ((acc.inflow || 0) / maxFlow) * 100);
          const outPct = Math.max(acc.outflow > 0 ? 2 : 0, ((acc.outflow || 0) / maxFlow) * 100);

          return (
            <div key={acc._id} className="fin-acc-flow-row">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <strong style={{ fontSize: 13.5, color: '#0F172A' }}>{acc.name}</strong>
                  <span className="fin-badge gray">{acc.type}</span>
                  {acc.isDefault && <span className="fin-badge purple">Default</span>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <span style={{ fontSize: 11.5, color: '#64748B' }}>{share}% share</span>
                  <strong style={{ fontSize: 14, color: '#0F172A' }}>{fmtMoney(acc.balance, acc.currency)}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 52, fontSize: 11, fontWeight: 600, color: '#6D3DF5' }}>Balance</span>
                  <div className="fin-bar-track" style={{ flex: 1 }}>
                    <i style={{ width: `${balPct}%`, background: 'linear-gradient(90deg, #8B5CF6, #6D3DF5)' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 52, fontSize: 11, fontWeight: 600, color: '#059669' }}>Inflow</span>
                  <div className="fin-bar-track" style={{ flex: 1 }}>
                    <i style={{ width: `${inPct}%`, background: '#10B981' }} />
                  </div>
                  <span style={{ minWidth: 84, textAlign: 'right', fontSize: 11, color: '#059669', fontWeight: 650 }}>
                    +{fmtMoney(acc.inflow, acc.currency)}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 52, fontSize: 11, fontWeight: 600, color: '#DC2626' }}>Outflow</span>
                  <div className="fin-bar-track" style={{ flex: 1 }}>
                    <i style={{ width: `${outPct}%`, background: '#EF4444' }} />
                  </div>
                  <span style={{ minWidth: 84, textAlign: 'right', fontSize: 11, color: '#DC2626', fontWeight: 650 }}>
                    −{fmtMoney(acc.outflow, acc.currency)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ==========================================================================
   5. Compact Segmented Distribution Bar (Sources / Categories / Types)
   ========================================================================== */
export const DistributionStrip: React.FC<{
  title: string;
  subtitle?: string;
  segments: Array<{ label: string; value: number; color: string; formatted?: string }>;
}> = ({ title, subtitle, segments }) => {
  const valid = segments.filter((s) => s.value > 0);
  const total = valid.reduce((acc, s) => acc + s.value, 0);
  if (valid.length === 0 || total <= 0) return null;

  return (
    <div className="fin-chart-card" style={{ padding: '14px 18px', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>{title}</strong>
          {subtitle && <span style={{ fontSize: 11.5, color: '#64748B' }}>{subtitle}</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {valid.map((s) => {
            const pct = ((s.value / total) * 100).toFixed(1);
            return (
              <div key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} />
                <span style={{ color: '#475569', fontWeight: 550 }}>{s.label}</span>
                <strong style={{ color: '#0F172A' }}>{s.formatted || `${pct}%`}</strong>
              </div>
            );
          })}
        </div>
      </div>
      <div
        style={{
          height: 9,
          borderRadius: 999,
          background: '#F1F5F9',
          overflow: 'hidden',
          display: 'flex',
          gap: valid.length > 1 ? 2 : 0,
        }}
      >
        {valid.map((s) => (
          <div
            key={s.label}
            title={`${s.label}: ${((s.value / total) * 100).toFixed(1)}%`}
            style={{
              width: `${(s.value / total) * 100}%`,
              background: s.color,
              borderRadius: 999,
              transition: 'width 0.35s ease',
            }}
          />
        ))}
      </div>
    </div>
  );
};
