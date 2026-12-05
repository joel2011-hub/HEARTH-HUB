import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  buildDailyCashflowSeries,
  buildMonthlyCashflowSeries,
  computeBudgetProgress,
  computeCategorySpending,
  formatCurrency,
} from '../../utils/finance';
import { CashflowTrendChart, CategoryDonutChart } from '../charts/FinanceCharts';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';

type DatePreset = 'today' | 'week' | 'month' | 'last_month' | 'year' | 'custom';

export const ReportsView: React.FC = () => {
  const { household, transactions, budgets, savingsGoals, pushToast } = useHomeBase();
  const currency = household?.currency ?? 'NGN';

  const [preset, setPreset] = useState<DatePreset>('month');
  const [chartWindow, setChartWindow] = useState<'period' | '6m'>('period');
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

  const dailyCashflowPoints = useMemo(() => buildDailyCashflowSeries(filteredTx, 10), [filteredTx]);
  const monthlyCashflowPoints = useMemo(() => buildMonthlyCashflowSeries(transactions, 6), [transactions]);
  const activeCashflowPoints = chartWindow === '6m' ? monthlyCashflowPoints : dailyCashflowPoints;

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
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b glass-divider">
            <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
              {chartWindow === '6m' ? 'Rolling 6-Month Cashflow' : `${filteredTx.length} transactions in range`}
            </span>
            <SegmentedControl
              layoutId="reports-window-mode"
              value={chartWindow}
              onChange={setChartWindow}
              options={[
                { id: 'period', label: 'Period Daily' },
                { id: '6m', label: '6-Month Trend' },
              ]}
            />
          </div>
          <CashflowTrendChart
            points={activeCashflowPoints}
            currency={currency}
            title={chartWindow === '6m' ? '6-Month Income vs Expenses' : 'Income vs Expenses Trend'}
          />
        </section>

        {/* Spending by Category */}
        <section className="lg:col-span-5 rounded-[26px] glass-panel p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              Spending Breakdown
            </h3>
            <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
              {catSpending.length} categor{catSpending.length === 1 ? 'y' : 'ies'}
            </span>
          </div>
          <CategoryDonutChart items={catSpending} currency={currency} />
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
