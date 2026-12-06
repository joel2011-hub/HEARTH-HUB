import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, ShoppingBag, Store } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  buildDailyCashflowSeries,
  buildMonthlyCashflowSeries,
  computeBudgetProgress,
  computeProductCategoryAnalytics,
  computeProductPurchaseInsights,
  computeShoppingPlaceAnalytics,
  formatCurrency,
  formatDisplayDate,
  formatPdfCurrency,
} from '../../utils/finance';
import { CashflowTrendChart, CategoryDonutChart } from '../charts/FinanceCharts';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';

type DatePreset = 'today' | 'week' | 'month' | 'last_month' | 'year' | 'custom';

export const ReportsView: React.FC = () => {
  const { household, transactions, receipts, budgets, savingsGoals, pushToast } = useHomeBase();
  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';

  const [preset, setPreset] = useState<DatePreset>('month');
  const [chartWindow, setChartWindow] = useState<'period' | '6m'>('period');
  const [placeAnalyticsFilter, setPlaceAnalyticsFilter] = useState<'ALL' | 'MARKET' | 'SUPERMARKET'>('ALL');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [customStart, setCustomStart] = useState(`${todayStr.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const datePredicate = useMemo(() => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const yearPrefix = today.slice(0, 4);

    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthPrefix = lastMonthDate.toISOString().slice(0, 7);

    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    const weekStartStr = weekStart.toISOString().slice(0, 10);

    return (rawDate: string) => {
      const d = (rawDate || '').slice(0, 10);
      if (preset === 'today') return d === today;
      if (preset === 'week') return d >= weekStartStr && d <= today;
      if (preset === 'month') return d.startsWith(monthPrefix);
      if (preset === 'last_month') return d.startsWith(lastMonthPrefix);
      if (preset === 'year') return d.startsWith(yearPrefix);
      return d >= customStart && d <= customEnd;
    };
  }, [preset, customStart, customEnd]);

  const filteredTx = useMemo(() => transactions.filter((tx) => datePredicate(tx.date)), [transactions, datePredicate]);
  const filteredReceipts = useMemo(
    () => receipts.filter((rec) => datePredicate(rec.receiptDate)),
    [receipts, datePredicate]
  );

  const totalIncome = filteredTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = filteredTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const netBalance = totalIncome - totalExpense;

  const placeAnalytics = useMemo(
    () => computeShoppingPlaceAnalytics(filteredTx, filteredReceipts),
    [filteredTx, filteredReceipts]
  );

  const catSpending = useMemo(
    () => computeProductCategoryAnalytics(filteredTx, filteredReceipts, placeAnalyticsFilter),
    [filteredTx, filteredReceipts, placeAnalyticsFilter]
  );

  const productInsights = useMemo(
    () => computeProductPurchaseInsights(filteredReceipts),
    [filteredReceipts]
  );

  const dailyCashflowPoints = useMemo(() => buildDailyCashflowSeries(filteredTx, 10), [filteredTx]);
  const monthlyCashflowPoints = useMemo(() => buildMonthlyCashflowSeries(transactions, 6), [transactions]);
  const activeCashflowPoints = chartWindow === '6m' ? monthlyCashflowPoints : dailyCashflowPoints;

  const exportCSV = () => {
    const headers = ['Date', 'Title', 'Type', 'Shopping Place', 'Category', 'Amount', 'Payment Method', 'Recorded By'];
    const rows = filteredTx.map((t) => [
      t.date,
      `"${t.title.replace(/"/g, '""')}"`,
      t.type,
      t.shoppingPlace || '',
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
    doc.text(`${household?.name || 'HomeBase'} - Financial Report`, 14, 20);
    doc.setFontSize(11);
    doc.text(`Range: ${preset.toUpperCase()} | Currency: ${currency}`, 14, 28);
    doc.text(`Total Income: ${formatPdfCurrency(totalIncome, currency)}`, 14, 38);
    doc.text(`Total Expenses: ${formatPdfCurrency(totalExpense, currency)}`, 14, 45);
    doc.text(
      `Market Spend: ${formatPdfCurrency(placeAnalytics.marketSpend, currency)} (${placeAnalytics.marketSharePct}%) | Supermarket: ${formatPdfCurrency(placeAnalytics.supermarketSpend, currency)} (${placeAnalytics.supermarketSharePct}%)`,
      14,
      52
    );

    doc.setFontSize(13);
    doc.text('Transactions', 14, 65);
    doc.setFontSize(9);
    let y = 73;
    for (const tx of filteredTx.slice(0, 28)) {
      const line = `${tx.date.slice(0, 10)} | ${tx.type.toUpperCase()} | ${tx.shoppingPlace || tx.category} | ${tx.title.slice(0, 26)} | ${formatPdfCurrency(tx.amount, currency)}`;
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
            Market vs Supermarket · Product Categories · Zero Double-Counting
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Financial & Shopping Analytics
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

      {/* Level 1: Market vs Supermarket Comparison */}
      <section className="rounded-[26px] glass-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] flex items-center gap-2">
              <Store className="h-4 w-4 text-[var(--hb-accent)]" />
              Market vs Supermarket Spending
            </h3>
            <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
              Where household shopping spend goes across traditional markets vs modern supermarkets.
            </p>
          </div>
          <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
            {filteredReceipts.length} scanned receipt(s) in range
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t glass-divider divide-y sm:divide-y-0 sm:divide-x glass-divider">
          <div className="pt-2 sm:pt-0 sm:pr-4 space-y-1">
            <p className="text-xs font-semibold text-[#9A5B13] dark:text-[#FCD34D]">Traditional Market</p>
            <p className="font-mono text-xl font-bold tabular-nums">
              {formatCurrency(placeAnalytics.marketSpend, currency)}
            </p>
            <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">
              {placeAnalytics.marketSharePct}% of shopping spend · {placeAnalytics.marketTransactions} trip(s)
            </p>
          </div>

          <div className="pt-3 sm:pt-0 sm:px-4 space-y-1">
            <p className="text-xs font-semibold text-[#15614B] dark:text-[#6EE7B7]">Supermarket</p>
            <p className="font-mono text-xl font-bold tabular-nums">
              {formatCurrency(placeAnalytics.supermarketSpend, currency)}
            </p>
            <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">
              {placeAnalytics.supermarketSharePct}% of shopping spend · {placeAnalytics.supermarketTransactions} trip(s)
            </p>
          </div>

          <div className="pt-3 sm:pt-0 sm:pl-4 space-y-1">
            <p className="text-xs font-semibold text-[#556070] dark:text-[#98A3B3]">Utilities & Other Bills</p>
            <p className="font-mono text-xl font-bold tabular-nums">
              {formatCurrency(placeAnalytics.otherSpend, currency)}
            </p>
            <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">Non-shopping household expenses</p>
          </div>
        </div>

        {placeAnalytics.marketSpend + placeAnalytics.supermarketSpend > 0 && (
          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-black/[0.06] dark:bg-white/[0.08]">
              <div
                className="h-full bg-[#D97706] transition-[width] duration-400"
                style={{ width: `${placeAnalytics.marketSharePct}%` }}
                title={`Market ${placeAnalytics.marketSharePct}%`}
              />
              <div
                className="h-full bg-[var(--hb-accent)] transition-[width] duration-400"
                style={{ width: `${placeAnalytics.supermarketSharePct}%` }}
                title={`Supermarket ${placeAnalytics.supermarketSharePct}%`}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-[#556070] dark:text-[#98A3B3]">
              <span>Market {placeAnalytics.marketSharePct}%</span>
              <span>Supermarket {placeAnalytics.supermarketSharePct}%</span>
            </div>
          </div>
        )}
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-[26px] glass-panel p-6 space-y-4">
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

        {/* Combined Level 1 Place × Level 2 Product Category Breakdown */}
        <section className="lg:col-span-6 rounded-[26px] glass-panel p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b glass-divider">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Spending by Product Category
              </h3>
              <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">
                Filter categories across Market vs Supermarket receipts
              </p>
            </div>
            <SegmentedControl
              layoutId="reports-place-cat-filter"
              value={placeAnalyticsFilter}
              onChange={setPlaceAnalyticsFilter}
              options={[
                { id: 'ALL', label: 'All' },
                { id: 'MARKET', label: 'Market' },
                { id: 'SUPERMARKET', label: 'Supermarket' },
              ]}
            />
          </div>
          <CategoryDonutChart items={catSpending.slice(0, 8)} currency={currency} />
        </section>
      </div>

      {/* Product Purchase History Insights */}
      <section className="rounded-[26px] glass-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-[var(--hb-accent)]" />
              Most Purchased Household Products (From Itemized Receipts)
            </h3>
            <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
              Tracks purchase frequency, average unit price, and preferred place for scanned receipt items.
            </p>
          </div>
          <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
            {productInsights.length} tracked product(s)
          </span>
        </div>

        {productInsights.length === 0 ? (
          <p className="text-xs text-[#556070] dark:text-[#98A3B3] py-4">
            No itemized receipts in this date range yet. Scan a receipt to build product price & frequency insights.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b glass-divider text-[#556070] dark:text-[#98A3B3]">
                  <th className="py-2.5 px-3 font-medium">Product</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Preferred Place</th>
                  <th className="py-2.5 px-3 font-medium text-right">Trips</th>
                  <th className="py-2.5 px-3 font-medium text-right">Avg Unit Price</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total Spent</th>
                  <th className="py-2.5 px-3 font-medium text-right">Last Bought</th>
                </tr>
              </thead>
              <tbody className="divide-y glass-divider">
                {productInsights.slice(0, 12).map((ins) => (
                  <tr key={ins.productName}>
                    <td className="py-2.5 px-3 font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{ins.productName}</td>
                    <td className="py-2.5 px-3 text-[#556070] dark:text-[#98A3B3]">{ins.category}</td>
                    <td className="py-2.5 px-3">
                      {ins.preferredPlace ? (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            ins.preferredPlace === 'MARKET'
                              ? 'bg-amber-500/15 text-[#9A5B13] dark:text-[#FCD34D]'
                              : 'bg-emerald-500/15 text-[#15614B] dark:text-[#6EE7B7]'
                          }`}
                        >
                          {ins.preferredPlace === 'MARKET' ? 'Market' : 'Supermarket'}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{ins.purchaseCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(ins.averageUnitPrice, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(ins.totalSpent, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#556070] dark:text-[#98A3B3]">
                      {formatDisplayDate(ins.lastPurchasedDate, dateFormat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
