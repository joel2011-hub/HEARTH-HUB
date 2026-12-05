import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useHomeBase } from '../../context/HomeBaseContext';
import { computeBudgetProgress, computeCategorySpending, formatCurrency } from '../../utils/finance';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';

type DatePreset = 'today' | 'week' | 'month' | 'last_month' | 'year' | 'custom';

export const ReportsView: React.FC = () => {
  const { household, transactions, budgets, savingsGoals, pushToast } = useHomeBase();
  const currency = household?.currency ?? 'NGN';

  const [preset, setPreset] = useState<DatePreset>('month');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [customStart, setCustomStart] = useState(`${todayStr.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const filteredTx = useMemo(() => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const yearPrefix = today.slice(0, 4);

    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthPrefix = lastMonthDate.toISOString().slice(0, 7);

    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    const weekStartStr = weekStart.toISOString().slice(0, 10);

    return transactions.filter((tx) => {
      const d = (tx.date || '').slice(0, 10);
      if (preset === 'today') return d === today;
      if (preset === 'week') return d >= weekStartStr && d <= today;
      if (preset === 'month') return d.startsWith(monthPrefix);
      if (preset === 'last_month') return d.startsWith(lastMonthPrefix);
      if (preset === 'year') return d.startsWith(yearPrefix);
      return d >= customStart && d <= customEnd;
    });
  }, [transactions, preset, customStart, customEnd]);

  const totalIncome = filteredTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = filteredTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const netBalance = totalIncome - totalExpense;
  const catSpending = computeCategorySpending(filteredTx);

  const trendBars = useMemo(() => {
    const byDate = new Map<string, { income: number; expense: number }>();
    for (const tx of filteredTx) {
      const d = tx.date.slice(0, 10);
      const cur = byDate.get(d) || { income: 0, expense: 0 };
      if (tx.type === 'income') cur.income += tx.amount;
      else cur.expense += tx.amount;
      byDate.set(d, cur);
    }
    return Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-8);
  }, [filteredTx]);

  const maxTrendVal = Math.max(
    1,
    ...trendBars.map(([, v]) => Math.max(v.income, v.expense))
  );

  const exportCSV = () => {
    const headers = ['Date', 'Title', 'Type', 'Category', 'Amount', 'Payment Method', 'Recorded By'];
    const rows = filteredTx.map((t) => [
      t.date,
      `"${t.title.replace(/"/g, '""')}"`,
      t.type,
      `"${t.category}"`,
      String(t.amount),
      `"${t.paymentMethod}"`,
      `"${t.recordedByName}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `homebase-financial-report-${preset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('CSV financial report exported.', 'success');
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`${household?.name || 'HomeBase'} — Financial Report`, 14, 20);
    doc.setFontSize(11);
    doc.text(`Range: ${preset.toUpperCase()} · Currency: ${currency}`, 14, 28);
    doc.text(`Total Income: ${formatCurrency(totalIncome, currency)}`, 14, 38);
    doc.text(`Total Expenses: ${formatCurrency(totalExpense, currency)}`, 14, 45);
    doc.text(`Net Balance: ${formatCurrency(netBalance, currency)}`, 14, 52);

    doc.setFontSize(13);
    doc.text('Transactions', 14, 65);
    doc.setFontSize(9);
    let y = 73;
    for (const tx of filteredTx.slice(0, 28)) {
      const line = `${tx.date.slice(0, 10)} | ${tx.type.toUpperCase()} | ${tx.category} | ${tx.title.slice(0, 28)} | ${formatCurrency(tx.amount, currency)}`;
      doc.text(line, 14, y);
      y += 6;
      if (y > 280) break;
    }
    doc.save(`homebase-financial-report-${preset}.pdf`);
    pushToast('PDF financial report exported.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Live Analytics from Stored Transactions
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Financial Reports
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={exportCSV} icon={<FileSpreadsheet className="h-4 w-4" />}>
            Export CSV
          </Button>
          <Button size="sm" onClick={exportPDF} icon={<FileText className="h-4 w-4" />}>
            Export PDF
          </Button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <div className="rounded-[26px] glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          layoutId="reports-period"
          value={preset}
          onChange={setPreset}
          options={[
            { id: 'today', label: 'Today' },
            { id: 'week', label: 'This Week' },
            { id: 'month', label: 'This Month' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'year', label: 'This Year' },
            { id: 'custom', label: 'Custom' },
          ]}
        />

        {preset === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-2xl glass-input px-3 py-1.5 font-mono"
            />
            <span className="text-[#556070] dark:text-[#98A3B3]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-2xl glass-input px-3 py-1.5 font-mono"
            />
          </div>
        )}
      </div>

      {/* Summary Strip */}
      <div className="rounded-[26px] glass-panel p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-5 divide-y sm:divide-y-0 sm:divide-x glass-divider">
        <div className="pt-1 sm:pt-0 sm:pr-5">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Period Income</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--hb-accent)]">
            <AnimatedNumber value={totalIncome} formatter={(v) => formatCurrency(v, currency)} />
          </p>
        </div>
        <div className="pt-4 sm:pt-0 sm:px-5">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Period Expenses</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
            <AnimatedNumber value={totalExpense} formatter={(v) => formatCurrency(v, currency)} />
          </p>
        </div>
        <div className="pt-4 sm:pt-0 sm:pl-5">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Net Period Cashflow</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              netBalance < 0 ? 'text-[#C6382B]' : 'text-[#0E131B] dark:text-[#F4F6FA]'
            }`}
          >
            <AnimatedNumber value={netBalance} formatter={(v) => formatCurrency(v, currency)} />
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-[26px] glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              Income vs Expenses Trend
            </h3>
            <span className="text-xs text-[#556070] dark:text-[#98A3B3]">{filteredTx.length} transactions</span>
          </div>

          {trendBars.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#556070] dark:text-[#98A3B3]">
              No transaction data in this date range yet.
            </p>
          ) : (
            <div className="pt-2">
              <svg
                viewBox="0 0 560 220"
                className="w-full h-52 overflow-visible"
                role="img"
                aria-label="Income versus expense trend chart"
              >
                {trendBars.map(([dateStr, vals], i) => {
                  const xBase = 24 + i * 66;
                  const incH = Math.round((vals.income / maxTrendVal) * 150);
                  const expH = Math.round((vals.expense / maxTrendVal) * 150);
                  return (
                    <g key={dateStr}>
                      <rect
                        x={xBase}
                        y={175 - incH}
                        width="20"
                        height={Math.max(2, incH)}
                        rx="6"
                        fill="var(--hb-accent)"
                      />
                      <rect
                        x={xBase + 24}
                        y={175 - expH}
                        width="20"
                        height={Math.max(2, expH)}
                        rx="6"
                        fill="#D97706"
                      />
                      <text
                        x={xBase + 22}
                        y="196"
                        textAnchor="middle"
                        className="fill-[#556070] dark:fill-[#98A3B3] text-[10px] font-mono"
                      >
                        {dateStr.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="flex items-center gap-6 text-xs text-[#556070] dark:text-[#98A3B3] pt-2">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--hb-accent)' }} /> Income
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Expenses
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Spending by Category */}
        <section className="lg:col-span-5 rounded-[26px] glass-panel p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            Spending by Category
          </h3>
          {catSpending.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#556070] dark:text-[#98A3B3]">
              No expenses in this period.
            </p>
          ) : (
            <div className="space-y-3.5">
              {catSpending.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex justify-between text-xs gap-2">
                    <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{cat.category}</span>
                    <span className="font-mono tabular-nums text-[#556070] dark:text-[#98A3B3] shrink-0">
                      {formatCurrency(cat.amount, currency)} ({cat.share}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-400"
                      style={{ width: `${cat.share}%`, backgroundColor: 'var(--hb-accent)' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Budget & Savings Performance Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-[26px] glass-panel p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            Budget Performance
          </h3>
          {budgets.length === 0 ? (
            <p className="text-xs text-[#556070] dark:text-[#98A3B3]">No budgets created.</p>
          ) : (
            <div className="divide-y glass-divider text-xs">
              {budgets.map((b) => {
                const p = computeBudgetProgress(b, transactions);
                return (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{b.name}</p>
                      <p className="text-[#556070] dark:text-[#98A3B3]">{b.category}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p>
                        {formatCurrency(p.spent, currency)} / {formatCurrency(b.amount, currency)}
                      </p>
                      <p className={p.percentage > 100 ? 'text-[#C6382B]' : 'text-[var(--hb-accent)]'}>
                        {p.percentage}% used
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[26px] glass-panel p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            Savings Progress Summary
          </h3>
          {savingsGoals.length === 0 ? (
            <p className="text-xs text-[#556070] dark:text-[#98A3B3]">No savings goals created.</p>
          ) : (
            <div className="divide-y glass-divider text-xs">
              {savingsGoals.map((g) => {
                const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
                return (
                  <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{g.name}</p>
                      <p className="text-[#556070] dark:text-[#98A3B3]">Target: {g.targetDate}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p>
                        {formatCurrency(g.currentAmount, currency)} / {formatCurrency(g.targetAmount, currency)}
                      </p>
                      <p className="text-[var(--hb-accent)]">{pct}% funded</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
