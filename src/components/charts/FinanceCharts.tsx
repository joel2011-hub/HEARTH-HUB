import React, { useState } from 'react';
import type { CurrencyCode } from '../../types/homebase';
import { formatCurrency, type CashflowPoint } from '../../utils/finance';
import { SegmentedControl } from '../ui/GlassPrimitives';

const CATEGORY_PALETTE = ['#16654A', '#D97706', '#2C5282', '#6B46C1', '#C6382B', '#0D9488'];

interface CashflowTrendChartProps {
  points: CashflowPoint[];
  currency: CurrencyCode;
  title?: string;
}

export const CashflowTrendChart: React.FC<CashflowTrendChartProps> = ({
  points,
  currency,
  title = 'Income vs Expenses Graph',
}) => {
  const [chartType, setChartType] = useState<'bars' | 'area'>('bars');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.income, p.expense))
  );

  const activePoint =
    activeIndex !== null && points[activeIndex]
      ? points[activeIndex]
      : points[points.length - 1] ?? null;

  const width = 620;
  const height = 220;
  const padLeft = 18;
  const padRight = 18;
  const plotBottom = 178;
  const plotTop = 20;
  const plotHeight = plotBottom - plotTop;
  const plotWidth = width - padLeft - padRight;

  const getX = (idx: number) => {
    if (points.length <= 1) return padLeft + plotWidth / 2;
    return padLeft + (idx / (points.length - 1)) * plotWidth;
  };

  const getY = (val: number) => {
    return plotBottom - (val / maxVal) * plotHeight;
  };

  const buildLinePath = (key: 'income' | 'expense') =>
    points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(p[key]).toFixed(1)}`)
      .join(' ');

  const buildAreaPath = (key: 'income' | 'expense') => {
    if (points.length === 0) return '';
    const line = buildLinePath(key);
    const lastX = getX(points.length - 1).toFixed(1);
    const firstX = getX(0).toFixed(1);
    return `${line} L ${lastX} ${plotBottom} L ${firstX} ${plotBottom} Z`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            {title}
          </h3>
          {activePoint && (
            <p className="text-xs font-mono tabular-nums text-[#556070] dark:text-[#98A3B3] mt-0.5">
              {activePoint.label}: +{formatCurrency(activePoint.income, currency)} in · -
              {formatCurrency(activePoint.expense, currency)} out
            </p>
          )}
        </div>

        <SegmentedControl
          layoutId="reports-chart-mode"
          value={chartType}
          onChange={setChartType}
          options={[
            { id: 'bars', label: 'Bars' },
            { id: 'area', label: 'Area Trend' },
          ]}
        />
      </div>

      {points.length === 0 ? (
        <p className="py-12 text-center text-sm text-[#556070] dark:text-[#98A3B3]">
          No transaction data in this range yet.
        </p>
      ) : (
        <div>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-56 overflow-visible"
            role="img"
            aria-label="Interactive income and expense cashflow graph"
          >
            <defs>
              <linearGradient id="hbIncomeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--hb-accent)" stopOpacity="0.34" />
                <stop offset="100%" stopColor="var(--hb-accent)" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="hbExpenseFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D97706" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#D97706" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Baseline & Subtle Gridlines */}
            {[0, 0.5, 1].map((frac) => {
              const y = plotBottom - frac * plotHeight;
              return (
                <line
                  key={frac}
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeDasharray="3 4"
                  className="text-black/[0.08] dark:text-white/[0.10]"
                />
              );
            })}

            {chartType === 'bars' ? (
              points.map((p, idx) => {
                const slotW = plotWidth / Math.max(1, points.length);
                const centerX = padLeft + slotW * idx + slotW / 2;
                const barW = Math.min(20, Math.max(8, slotW * 0.28));
                const incH = Math.round((p.income / maxVal) * plotHeight);
                const expH = Math.round((p.expense / maxVal) * plotHeight);
                const isSelected = activeIndex === idx;
                return (
                  <g
                    key={p.key}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onFocus={() => setActiveIndex(idx)}
                    tabIndex={0}
                    className="cursor-pointer focus:outline-none"
                  >
                    {isSelected && (
                      <rect
                        x={centerX - barW - 8}
                        y={plotTop - 4}
                        width={barW * 2 + 18}
                        height={plotHeight + 8}
                        rx="10"
                        fill="currentColor"
                        className="text-black/[0.04] dark:text-white/[0.06]"
                      />
                    )}
                    <rect
                      x={centerX - barW - 2}
                      y={plotBottom - Math.max(2, incH)}
                      width={barW}
                      height={Math.max(2, incH)}
                      rx="5"
                      fill="var(--hb-accent)"
                    />
                    <rect
                      x={centerX + 2}
                      y={plotBottom - Math.max(2, expH)}
                      width={barW}
                      height={Math.max(2, expH)}
                      rx="5"
                      fill="#D97706"
                    />
                    <text
                      x={centerX}
                      y="202"
                      textAnchor="middle"
                      className="fill-[#556070] dark:fill-[#98A3B3] text-[10px] font-mono"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })
            ) : (
              <>
                <path d={buildAreaPath('income')} fill="url(#hbIncomeFill)" />
                <path d={buildAreaPath('expense')} fill="url(#hbExpenseFill)" />
                <path
                  d={buildLinePath('income')}
                  fill="none"
                  stroke="var(--hb-accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={buildLinePath('expense')}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points.map((p, idx) => {
                  const cx = getX(idx);
                  return (
                    <g
                      key={p.key}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onFocus={() => setActiveIndex(idx)}
                      tabIndex={0}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle cx={cx} cy={getY(p.income)} r="4" fill="var(--hb-accent)" />
                      <circle cx={cx} cy={getY(p.expense)} r="4" fill="#D97706" />
                      <text
                        x={cx}
                        y="202"
                        textAnchor="middle"
                        className="fill-[#556070] dark:fill-[#98A3B3] text-[10px] font-mono"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
              </>
            )}
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#556070] dark:text-[#98A3B3] pt-2">
            <div className="flex items-center gap-6">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--hb-accent)' }} /> Income
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Expenses
              </span>
            </div>
            {activePoint && (
              <span className="font-mono tabular-nums">
                Net: {activePoint.net >= 0 ? '+' : ''}
                {formatCurrency(activePoint.net, currency)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface CategoryDonutChartProps {
  items: Array<{ category: string; amount: number; share: number }>;
  currency: CurrencyCode;
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({ items, currency }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const topItems = items.slice(0, 6);
  const total = topItems.reduce((s, i) => s + i.amount, 0);

  const size = 152;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const segments = topItems.map((item, idx) => {
    const ratio = total > 0 ? item.amount / total : 0;
    const segLength = ratio * circumference;
    const dashArray = `${segLength} ${circumference - segLength}`;
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += segLength;
    return {
      ...item,
      color: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
      dashArray,
      dashOffset,
    };
  });

  const focused = hoveredIdx !== null && segments[hoveredIdx] ? segments[hoveredIdx] : null;

  if (topItems.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-[#556070] dark:text-[#98A3B3]">
        No expenses in this period.
      </p>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label="Spending distribution donut chart">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-black/[0.06] dark:text-white/[0.08]"
          />
          {segments.map((seg, idx) => (
            <circle
              key={seg.category}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={hoveredIdx === idx ? strokeWidth + 3 : strokeWidth}
              strokeDasharray={seg.dashArray}
              strokeDashoffset={seg.dashOffset}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="transition-all duration-150 cursor-pointer"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="text-[10px] text-[#556070] dark:text-[#98A3B3] truncate max-w-full">
            {focused ? focused.category : 'Total Spend'}
          </span>
          <span className="font-mono text-xs font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            {formatCurrency(focused ? focused.amount : total, currency)}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg, idx) => (
          <div
            key={seg.category}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="flex items-center justify-between gap-2 text-xs cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                {seg.category}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[#556070] dark:text-[#98A3B3] shrink-0">
              {formatCurrency(seg.amount, currency)} · {seg.share}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
