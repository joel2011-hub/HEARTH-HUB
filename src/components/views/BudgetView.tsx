import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Budget,
} from '../../types/homebase';
import {
  computeBudgetProgress,
  computeFinancialSummary,
  computeSavingsPercentage,
  formatCurrency,
  formatDisplayDate,
  getMonthEndIso,
} from '../../utils/finance';
import { Button } from '../ui/Button';
import { AnimatedNumber, ProgressRing } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const BudgetView: React.FC = () => {
  const {
    household,
    budgets,
    transactions,
    savingsGoals,
    isAdmin,
    can,
    saveBudget,
    removeBudget,
    saveTransaction,
    setActiveView,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canRecord = can('recordExpenses');

  const summary = useMemo(() => computeFinancialSummary(transactions, budgets), [transactions, budgets]);
  const totalSaved = savingsGoals.reduce((s, g) => s + g.currentAmount, 0);
  const totalSavingsTarget = savingsGoals.reduce((s, g) => s + g.targetAmount, 0);
  const overallSavingsPct = totalSavingsTarget > 0 ? Math.round((totalSaved / totalSavingsTarget) * 100) : 0;

  // Budget Modal
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [bName, setBName] = useState('');
  const [bAmount, setBAmount] = useState('100000');
  const [bPeriod, setBPeriod] = useState<Budget['period']>('monthly');
  const [bCategory, setBCategory] = useState('Groceries');
  const [customBudgetCat, setCustomBudgetCat] = useState('');
  const [bStart, setBStart] = useState(`${new Date().toISOString().slice(0, 7)}-01`);
  const [bEnd, setBEnd] = useState(getMonthEndIso(new Date()));
  const [bThresholds, setBThresholds] = useState('50, 75, 90, 100');

  // Quick Income / Expense Modal
  const [txModalType, setTxModalType] = useState<'income' | 'expense' | null>(null);
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Groceries');
  const [customTxCategory, setCustomTxCategory] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txMethod, setTxMethod] = useState('Bank Transfer');
  const [txDesc, setTxDesc] = useState('');

  const openCreateBudget = () => {
    setEditingBudget(null);
    setBName('');
    setBAmount('100000');
    setBPeriod('monthly');
    setBCategory('Groceries');
    setCustomBudgetCat('');
    setBStart(`${new Date().toISOString().slice(0, 7)}-01`);
    setBEnd(getMonthEndIso(new Date()));
    setBThresholds((household?.budgetAlertThresholds || [50, 75, 90, 100]).join(', '));
    setBudgetModalOpen(true);
  };

  const openEditBudget = (b: Budget) => {
    setEditingBudget(b);
    setBName(b.name);
    setBAmount(String(b.amount));
    setBPeriod(b.period);
    setBCategory(b.category);
    setCustomBudgetCat('');
    setBStart(b.startDate);
    setBEnd(b.endDate);
    setBThresholds((b.alertThresholds || [50, 75, 90, 100]).join(', '));
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(bAmount);
    if (!bName.trim() || !Number.isFinite(amountNum) || amountNum <= 0) return;
    const thresholds = bThresholds
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 200);
    const finalCat = bCategory === '__custom__' ? customBudgetCat.trim() || 'Other' : bCategory;
    await saveBudget({
      id: editingBudget?.id,
      name: bName.trim(),
      amount: amountNum,
      period: bPeriod,
      category: finalCat,
      startDate: bStart,
      endDate: bEnd,
      alertThresholds: thresholds.length > 0 ? thresholds : [50, 75, 90, 100],
    });
    setBudgetModalOpen(false);
  };

  const openTxModal = (type: 'income' | 'expense') => {
    setTxModalType(type);
    setTxTitle('');
    setTxAmount('');
    setTxCategory(type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
    setCustomTxCategory('');
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxMethod('Bank Transfer');
    setTxDesc('');
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModalType) return;
    const amt = Number(txAmount);
    if (!txTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const cat = txCategory === '__custom__' ? customTxCategory.trim() || 'Other' : txCategory;
    await saveTransaction({
      title: txTitle.trim(),
      amount: amt,
      type: txModalType,
      category: cat,
      date: txDate,
      paymentMethod: txMethod,
      description: txDesc.trim() || undefined,
    });
    setTxModalType(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            PocketBudget Household Finance · {currency}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Household Budget & Cashflow
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canRecord && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openTxModal('income')}
                icon={<ArrowDownLeft className="h-4 w-4 text-[var(--hb-accent)]" />}
              >
                Record Income
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => openTxModal('expense')}
                icon={<ArrowUpRight className="h-4 w-4 text-[#C6382B]" />}
              >
                Record Expense
              </Button>
            </>
          )}
          {isAdmin && (
            <Button size="sm" onClick={openCreateBudget} icon={<Plus className="h-4 w-4" />}>
              Create Budget
            </Button>
          )}
        </div>
      </div>

      {/* Unified Liquid Glass Financial Command Strip */}
      <div className="rounded-[28px] glass-panel p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 divide-y sm:divide-y-0 sm:divide-x glass-divider">
        <div className="pt-1 sm:pt-0 sm:pr-4">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Total Household Income</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[var(--hb-accent)]">
            <AnimatedNumber value={summary.totalIncome} formatter={(v) => formatCurrency(v, currency)} />
          </p>
          <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3]">
            This month: {formatCurrency(summary.monthlyIncome, currency)}
          </p>
        </div>

        <div className="pt-4 sm:pt-0 sm:px-4">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Total Household Expenses</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
            <AnimatedNumber value={summary.totalExpenses} formatter={(v) => formatCurrency(v, currency)} />
          </p>
          <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3]">
            Today: {formatCurrency(summary.dailyExpenses, currency)} · Week: {formatCurrency(summary.weeklyExpenses, currency)}
          </p>
        </div>

        <div className="pt-4 sm:pt-0 sm:px-4">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Available Balance</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              summary.availableBalance < 0 ? 'text-[#C6382B]' : 'text-[#0E131B] dark:text-[#F4F6FA]'
            }`}
          >
            <AnimatedNumber value={summary.availableBalance} formatter={(v) => formatCurrency(v, currency)} />
          </p>
          <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3]">
            Monthly remaining: {formatCurrency(summary.remainingBudget, currency)}
          </p>
        </div>

        <div className="pt-4 sm:pt-0 sm:pl-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Savings Progress</p>
              <button
                type="button"
                onClick={() => setActiveView('savings')}
                className="text-xs font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
              >
                Goals
              </button>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
              <AnimatedNumber value={totalSaved} formatter={(v) => formatCurrency(v, currency)} />
            </p>
            <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3] truncate">
              of {formatCurrency(totalSavingsTarget, currency)} target
            </p>
          </div>
          <ProgressRing
            percentage={overallSavingsPct}
            size={56}
            strokeWidth={5}
            label={`${overallSavingsPct}%`}
          />
        </div>
      </div>

      {/* Category & Period Budgets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            Active Budgets & Threshold Alerts
          </h3>
          <span className="text-xs text-[#556070] dark:text-[#98A3B3]">
            Warnings trigger at 50%, 75%, 90%, 100%, and overspend
          </span>
        </div>

        {budgets.length === 0 ? (
          <div className="rounded-[26px] glass-panel p-12 text-center space-y-3">
            <Wallet className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
            <p className="font-display text-lg font-semibold">No budgets configured yet</p>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
              Create a monthly grocery budget or household utility cap to track spending progress automatically.
            </p>
            {isAdmin && (
              <div className="pt-2">
                <Button onClick={openCreateBudget} icon={<Plus className="h-4 w-4" />}>
                  Create First Budget
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {budgets.map((b) => {
              const prog = computeBudgetProgress(b, transactions);
              const tone: 'accent' | 'warning' | 'danger' =
                prog.alertLevel === 'exceeded' || prog.alertLevel === '100'
                  ? 'danger'
                  : prog.alertLevel === '90' || prog.alertLevel === '75'
                    ? 'warning'
                    : 'accent';

              const barFill =
                tone === 'danger' ? '#C6382B' : tone === 'warning' ? '#D97706' : 'var(--hb-accent)';

              const alertCopy =
                prog.alertLevel === 'exceeded'
                  ? 'Budget Exceeded'
                  : prog.alertLevel === '100'
                    ? '100% Limit Reached'
                    : prog.alertLevel === '90'
                      ? '90% Approaching Limit'
                      : prog.alertLevel === '75'
                        ? '75% Used Warning'
                        : prog.alertLevel === '50'
                          ? '50% Used'
                          : 'On Track';

              return (
                <article
                  key={b.id}
                  className="rounded-[26px] glass-panel p-5 space-y-4 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ProgressRing
                        percentage={Math.min(100, prog.percentage)}
                        size={52}
                        strokeWidth={5}
                        tone={tone}
                        label={`${prog.percentage}%`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-[#556070] dark:text-[#98A3B3] truncate">
                          {b.category} · {b.period}
                        </p>
                        <h4 className="font-display text-base font-semibold leading-snug text-[#0E131B] dark:text-[#F4F6FA] line-clamp-2 mt-0.5">
                          {b.name}
                        </h4>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditBudget(b)}
                          aria-label={`Edit ${b.name}`}
                          className="p-2 rounded-full text-[#556070] dark:text-[#98A3B3] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBudget(b.id)}
                          aria-label={`Delete ${b.name}`}
                          className="p-2 rounded-full text-[#C6382B] dark:text-[#F87171] hover:bg-red-500/12 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-mono text-lg font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
                        {formatCurrency(prog.spent, currency)}
                      </span>
                      <span className="font-mono text-[#556070] dark:text-[#98A3B3]">
                        of {formatCurrency(b.amount, currency)}
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-400"
                        style={{
                          width: `${Math.min(100, prog.percentage)}%`,
                          backgroundColor: barFill,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs gap-2">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          tone === 'danger'
                            ? 'text-[#C6382B] dark:text-[#F87171]'
                            : tone === 'warning'
                              ? 'text-[#D97706] dark:text-[#FBBF24]'
                              : 'text-[var(--hb-accent)]'
                        }`}
                      >
                        {(prog.alertLevel === '75' ||
                          prog.alertLevel === '90' ||
                          prog.alertLevel === '100' ||
                          prog.alertLevel === 'exceeded') && <AlertTriangle className="h-3.5 w-3.5" />}
                        {alertCopy}
                      </span>
                      <span className="font-mono tabular-nums text-[#556070] dark:text-[#98A3B3]">
                        {prog.remaining >= 0
                          ? `${formatCurrency(prog.remaining, currency)} left`
                          : `${formatCurrency(Math.abs(prog.remaining), currency)} over`}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#556070] dark:text-[#98A3B3] pt-2.5 border-t glass-divider">
                    {formatDisplayDate(b.startDate, dateFormat)} – {formatDisplayDate(b.endDate, dateFormat)}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Savings Snapshot */}
      {savingsGoals.length > 0 && (
        <section className="rounded-[26px] glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              Family Savings Goals
            </h3>
            <Button size="sm" variant="secondary" onClick={() => setActiveView('savings')}>
              Manage Savings
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-2 border-t glass-divider">
            {savingsGoals.slice(0, 4).map((g) => {
              const pct = computeSavingsPercentage(g);
              return (
                <div key={g.id} className="py-2 space-y-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-[#0E131B] dark:text-[#F4F6FA]">{g.name}</span>
                    <span className="font-mono tabular-nums text-[var(--hb-accent)]">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-400"
                      style={{ width: `${pct}%`, backgroundColor: 'var(--hb-accent)' }}
                    />
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#556070] dark:text-[#98A3B3]">
                    {formatCurrency(g.currentAmount, currency)} / {formatCurrency(g.targetAmount, currency)}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Create / Edit Budget Modal */}
      <Modal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        title={editingBudget ? `Edit ${editingBudget.name}` : 'Create Household Budget'}
        subtitle="Set spending limits and alert thresholds for groceries or household categories."
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="bud-name" className="block text-xs font-medium mb-1">
                Budget Name
              </label>
              <input
                id="bud-name"
                type="text"
                required
                value={bName}
                onChange={(e) => setBName(e.target.value)}
                placeholder="e.g., Monthly Grocery Budget"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="bud-amt" className="block text-xs font-medium mb-1">
                Spending Limit ({currency})
              </label>
              <input
                id="bud-amt"
                type="number"
                min="1"
                required
                value={bAmount}
                onChange={(e) => setBAmount(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="bud-period" className="block text-xs font-medium mb-1">
                Period
              </label>
              <select
                id="bud-period"
                value={bPeriod}
                onChange={(e) => setBPeriod(e.target.value as Budget['period'])}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="bud-cat" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="bud-cat"
                value={bCategory}
                onChange={(e) => setBCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="Overall Household">Overall Household</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">+ Custom Category...</option>
              </select>
            </div>

            {bCategory === '__custom__' && (
              <div className="sm:col-span-2">
                <input
                  type="text"
                  required
                  value={customBudgetCat}
                  onChange={(e) => setCustomBudgetCat(e.target.value)}
                  placeholder="Enter custom category name"
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="bud-start" className="block text-xs font-medium mb-1">
                Start Date
              </label>
              <input
                id="bud-start"
                type="date"
                value={bStart}
                onChange={(e) => setBStart(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="bud-end" className="block text-xs font-medium mb-1">
                End Date
              </label>
              <input
                id="bud-end"
                type="date"
                value={bEnd}
                onChange={(e) => setBEnd(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="bud-thresh" className="block text-xs font-medium mb-1">
                Alert Thresholds (%)
              </label>
              <input
                id="bud-thresh"
                type="text"
                value={bThresholds}
                onChange={(e) => setBThresholds(e.target.value)}
                placeholder="50, 75, 90, 100"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setBudgetModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Budget</Button>
          </div>
        </form>
      </Modal>

      {/* Quick Income / Expense Modal */}
      <Modal
        open={Boolean(txModalType)}
        onClose={() => setTxModalType(null)}
        title={txModalType === 'income' ? 'Record Household Income' : 'Record Household Expense'}
        subtitle="Updates your available balance, category spending, and budget progress immediately."
      >
        {txModalType && (
          <form onSubmit={handleSaveTx} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="qtx-title" className="block text-xs font-medium mb-1">
                  Title
                </label>
                <input
                  id="qtx-title"
                  type="text"
                  required
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  placeholder={txModalType === 'income' ? 'e.g., Monthly Salary' : 'e.g., Weekly Market Run'}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="qtx-amt" className="block text-xs font-medium mb-1">
                  Amount ({currency})
                </label>
                <input
                  id="qtx-amt"
                  type="number"
                  min="1"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="qtx-date" className="block text-xs font-medium mb-1">
                  Date
                </label>
                <input
                  id="qtx-date"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="qtx-cat" className="block text-xs font-medium mb-1">
                  Category
                </label>
                <select
                  id="qtx-cat"
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  {(txModalType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Custom Category...</option>
                </select>
              </div>
              <div>
                <label htmlFor="qtx-method" className="block text-xs font-medium mb-1">
                  Payment Method
                </label>
                <select
                  id="qtx-method"
                  value={txMethod}
                  onChange={(e) => setTxMethod(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Cash">Cash</option>
                  <option value="Mobile Wallet">Mobile Wallet</option>
                </select>
              </div>
              {txCategory === '__custom__' && (
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    required
                    value={customTxCategory}
                    onChange={(e) => setCustomTxCategory(e.target.value)}
                    placeholder="Enter custom category"
                    className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor="qtx-desc" className="block text-xs font-medium mb-1">
                  Notes / Receipt Reference (Optional)
                </label>
                <input
                  id="qtx-desc"
                  type="text"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="Receipt # or description"
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setTxModalType(null)}>
                Cancel
              </Button>
              <Button type="submit">Save {txModalType === 'income' ? 'Income' : 'Expense'}</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
