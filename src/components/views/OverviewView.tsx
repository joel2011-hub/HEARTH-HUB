import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  Camera,
  CheckCircle2,
  Package,
  Receipt,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  buildMonthlyCashflowSeries,
  computeCategorySpending,
  computeFinancialSummary,
  formatCurrency,
  formatDisplayDate,
} from '../../utils/finance';
import { generateSmartInsights } from '../../utils/insights';
import { computeShoppingSummary, INVENTORY_STATUS_META } from '../../utils/inventory';
import { CashflowTrendChart, CategoryDonutChart } from '../charts/FinanceCharts';
import { FinanceScannerModal } from '../modals/FinanceScannerModal';
import { Button } from '../ui/Button';
import { AnimatedNumber, ProgressRing } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

type DashboardWidgetKey =
  | 'smartInsights'
  | 'financialOverview'
  | 'inventoryOverview'
  | 'shoppingOverview'
  | 'recentActivity';

const WIDGET_ORDER_STORAGE_KEY = 'homebase_widget_order_v1';
const DEFAULT_WIDGET_ORDER: DashboardWidgetKey[] = [
  'smartInsights',
  'financialOverview',
  'inventoryOverview',
  'shoppingOverview',
  'recentActivity',
];

const WIDGET_LABELS: Record<DashboardWidgetKey, string> = {
  smartInsights: 'Smart Insights Strip',
  financialOverview: 'Financial & Budget Overview',
  inventoryOverview: 'Kitchen Inventory Overview',
  shoppingOverview: 'Shopping Readiness',
  recentActivity: 'Recent Household Updates',
};

export const OverviewView: React.FC = () => {
  const {
    household,
    currentMember,
    inventory,
    inventoryHistory,
    scans,
    shoppingList,
    transactions,
    budgets,
    savingsGoals,
    recurringPayments,
    activityLogs,
    pendingInvites,
    acceptInvite,
    isStaff,
    can,
    setActiveView,
    widgets,
    updateWidgets,
  } = useHomeBase();

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [financeScannerOpen, setFinanceScannerOpen] = useState(false);
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null);
  const [widgetOrder, setWidgetOrder] = useState<DashboardWidgetKey[]>(() => {
    try {
      const saved = localStorage.getItem(WIDGET_ORDER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        const valid = parsed.filter((k): k is DashboardWidgetKey =>
          DEFAULT_WIDGET_ORDER.includes(k as DashboardWidgetKey)
        );
        for (const k of DEFAULT_WIDGET_ORDER) {
          if (!valid.includes(k)) valid.push(k);
        }
        return valid;
      }
    } catch {
      // ignore
    }
    return DEFAULT_WIDGET_ORDER;
  });

  const moveWidget = (key: DashboardWidgetKey, dir: -1 | 1) => {
    setWidgetOrder((prev) => {
      const idx = prev.indexOf(key);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      try {
        localStorage.setItem(WIDGET_ORDER_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const canRecordFinances = !isStaff && can('recordExpenses');
  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';

  const insights = useMemo(
    () =>
      generateSmartInsights({
        inventory,
        shoppingList,
        budgets,
        transactions,
        recurringPayments,
        savingsGoals,
        currency,
        isStaff,
      }),
    [inventory, shoppingList, budgets, transactions, recurringPayments, savingsGoals, currency, isStaff]
  );

  // Staff Simplified Dashboard (Strictly Zero Financial Data)
  if (isStaff) {
    const awaitingConfirmation = scans.filter((s) => s.status === 'pending_confirmation');
    const recentMissing = shoppingList.filter((s) => s.source === 'scanner' && s.status === 'pending');

    return (
      <div className="space-y-6">
        {pendingInvites.length > 0 && (
          <div className="rounded-[24px] glass-panel p-4 sm:p-5 border border-[var(--hb-accent)]/30 space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--hb-accent)]">
              Pending Family Invitation
            </p>
            {pendingInvites.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                  Join <strong>{inv.householdName}</strong> as {inv.role === 'staff' ? 'Household Staff' : 'Family Member'}
                </p>
                <Button
                  size="sm"
                  loading={acceptingInviteId === inv.id}
                  onClick={async () => {
                    setAcceptingInviteId(inv.id);
                    try {
                      await acceptInvite(inv);
                    } finally {
                      setAcceptingInviteId(null);
                    }
                  }}
                >
                  Accept & Join Family
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="relative overflow-hidden rounded-[28px] glass-panel p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full blur-3xl opacity-60"
            style={{ background: 'var(--hb-accent-soft)' }}
          />
          <div className="relative space-y-2 max-w-xl">
            <p className="text-xs font-mono uppercase tracking-[0.14em] text-[var(--hb-accent)]">
              Kitchen Staff Workspace · {currentMember?.displayName}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA]">
              Check kitchen shelves and report missing items
            </h2>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3] leading-relaxed">
              Take a photograph of any pantry shelf or upload an image. Review detected items and confirm missing supplies to add them directly to the shopping list.
            </p>
          </div>
          <div className="relative flex flex-wrap gap-3 shrink-0">
            <Button size="lg" onClick={() => setActiveView('scanner')} icon={<Camera className="h-4 w-4" />}>
              Scan Kitchen
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => setActiveView('catalogue')}
              icon={<Store className="h-4 w-4" />}
            >
              Market & Supermarket
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-[26px] glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Items Awaiting Confirmation
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#556070] dark:text-[#98A3B3]">
                {awaitingConfirmation.length} scan(s)
              </span>
            </div>
            {awaitingConfirmation.length === 0 ? (
              <p className="text-sm text-[#556070] dark:text-[#98A3B3] py-4">
                No scans waiting for confirmation. Start a new scan whenever you check a shelf.
              </p>
            ) : (
              <div className="divide-y glass-divider">
                {awaitingConfirmation.map((scan) => (
                  <div key={scan.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                        {scan.summary}
                      </p>
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                        {scan.suspectedMissing.length} suspected missing · {formatDisplayDate(scan.createdAt, dateFormat)}
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setActiveView('scanner')}>
                      Review
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[26px] glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Recently Identified Missing Products
              </h3>
              <button
                type="button"
                onClick={() => setActiveView('shopping')}
                className="text-xs font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Open Shopping List
              </button>
            </div>
            {recentMissing.length === 0 ? (
              <p className="text-sm text-[#556070] dark:text-[#98A3B3] py-4">
                No missing items currently queued from scanner reports.
              </p>
            ) : (
              <div className="divide-y glass-divider">
                {recentMissing.slice(0, 6).map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{item.name}</p>
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                        {item.category} · {item.requiredQuantity} {item.unit}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#9A5B13] dark:text-[#FBBF24] shrink-0">
                      Queued
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="rounded-[26px] glass-panel p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            Your Recent Scan Activity
          </h3>
          {scans.length === 0 ? (
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">No completed scans recorded yet.</p>
          ) : (
            <div className="divide-y glass-divider">
              {scans.slice(0, 8).map((s) => (
                <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{s.summary}</p>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                      Mode: {s.mode} · Confirmed missing: {s.confirmedMissing.length} · {formatDisplayDate(s.createdAt, dateFormat)}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[var(--hb-accent)] capitalize">
                    {s.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Admin & Family Member Dashboard
  const totalTracked = inventory.length;
  const availableCount = inventory.filter((i) => i.status === 'available').length;
  const lowCount = inventory.filter((i) => i.status === 'running_low').length;
  const missingCount = inventory.filter((i) => i.status === 'out_of_stock').length;
  const attentionItems = inventory.filter((i) => i.status !== 'available');

  const finSummary = computeFinancialSummary(transactions, budgets);
  const categoryBreakdown = computeCategorySpending(transactions).slice(0, 6);
  const monthlyCashflow = buildMonthlyCashflowSeries(transactions, 6);
  const shoppingSummary = computeShoppingSummary(shoppingList);
  const upcomingRecurring = recurringPayments.filter((r) => r.isActive).slice(0, 3);

  const budgetUsagePct =
    finSummary.totalMonthlyBudget > 0
      ? Math.round((finSummary.monthlyExpenses / finSummary.totalMonthlyBudget) * 100)
      : 0;
  const pantryHealthPct = totalTracked > 0 ? Math.round((availableCount / totalTracked) * 100) : 100;

  return (
    <div className="space-y-6">
      {pendingInvites.length > 0 && (
        <div className="rounded-[24px] glass-panel p-4 sm:p-5 border border-[var(--hb-accent)]/30 space-y-3">
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--hb-accent)]">
            Pending Family Invitation
          </p>
          {pendingInvites.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                Join <strong>{inv.householdName}</strong> as{' '}
                {inv.role === 'staff' ? 'Household Staff' : 'Family Member'}
              </p>
              <Button
                size="sm"
                loading={acceptingInviteId === inv.id}
                onClick={async () => {
                  setAcceptingInviteId(inv.id);
                  try {
                    await acceptInvite(inv);
                  } finally {
                    setAcceptingInviteId(null);
                  }
                }}
              >
                Accept & Join Family
              </Button>
            </div>
          ))}
        </div>
      )}
      {/* Top Spatial Header & Telemetry Gauges */}
      <div className="relative overflow-hidden rounded-[28px] glass-panel p-6 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full blur-3xl opacity-55"
          style={{ background: 'var(--hb-accent-soft)' }}
        />

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#556070] dark:text-[#98A3B3]">
              {household?.name} · {formatDisplayDate(new Date().toISOString().slice(0, 10), dateFormat)}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-1">
              Household Pulse
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canRecordFinances && (
              <Button
                size="sm"
                onClick={() => setFinanceScannerOpen(true)}
                icon={<Receipt className="h-3.5 w-3.5" />}
              >
                Scan Receipt
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setActiveView('catalogue')}
              icon={<Store className="h-3.5 w-3.5" />}
            >
              Market & Supermarket
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCustomizeOpen(true)}
              icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            >
              Customize Widgets
            </Button>
          </div>
        </div>

        {/* Unified Spatial Key Figures Strip */}
        <div className="relative mt-6 pt-5 border-t glass-divider grid grid-cols-1 sm:grid-cols-3 gap-5 items-center">
          <div className="flex items-center gap-4">
            <ProgressRing
              percentage={Math.min(100, budgetUsagePct)}
              size={62}
              strokeWidth={6}
              tone={budgetUsagePct > 100 ? 'danger' : budgetUsagePct >= 80 ? 'warning' : 'accent'}
              label={`${budgetUsagePct}%`}
              sublabel="used"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Remaining Monthly Budget</p>
              <p
                className={`text-xl font-bold tracking-tight mt-0.5 ${
                  finSummary.remainingBudget < 0
                    ? 'text-[#C6382B] dark:text-[#F87171]'
                    : 'text-[#0E131B] dark:text-[#F4F6FA]'
                }`}
              >
                <AnimatedNumber
                  value={finSummary.remainingBudget}
                  formatter={(v) => formatCurrency(v, currency)}
                />
              </p>
              <p className="text-[11px] font-mono text-[#556070] dark:text-[#98A3B3] mt-0.5">
                of {formatCurrency(finSummary.totalMonthlyBudget, currency)} cap
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <ProgressRing
              percentage={pantryHealthPct}
              size={62}
              strokeWidth={6}
              tone={pantryHealthPct < 60 ? 'warning' : 'accent'}
              label={`${pantryHealthPct}%`}
              sublabel="stocked"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Kitchen Pantry Readiness</p>
              <p className="font-mono text-xl font-bold tabular-nums text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
                {availableCount} / {totalTracked}
              </p>
              <p className="text-[11px] text-[#556070] dark:text-[#98A3B3] mt-0.5">
                {lowCount} running low · {missingCount} out
              </p>
            </div>
          </div>

          <div className="sm:border-l glass-divider sm:pl-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Shopping Queue</p>
              <p className="text-xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
                <AnimatedNumber
                  value={shoppingSummary.estimatedTotal}
                  formatter={(v) => formatCurrency(v, currency)}
                />
              </p>
              <p className="text-[11px] text-[#556070] dark:text-[#98A3B3] mt-0.5">
                {shoppingSummary.marketPending} Market · {shoppingSummary.supermarketPending} Supermarket
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setActiveView('shopping')}
              icon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Shop
            </Button>
          </div>
        </div>
      </div>

      {/* Smart Insights Flowing Strip (Top Position when earlier in order) */}
      {widgets.smartInsights &&
        insights.length > 0 &&
        widgetOrder.indexOf('smartInsights') <= 2 && (
          <section aria-label="Smart household insights" className="rounded-[26px] glass-panel p-5">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h3 className="font-display text-sm font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Smart Insights
              </h3>
              <span className="hidden sm:inline text-xs text-[#556070] dark:text-[#98A3B3]">
                Calculated from live household records
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  className="rounded-2xl glass-subtle p-3.5 flex items-start justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {ins.severity === 'critical' ? (
                      <AlertCircle className="h-4 w-4 text-[#C6382B] shrink-0 mt-0.5" />
                    ) : ins.severity === 'warning' ? (
                      <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                    ) : ins.severity === 'positive' ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                    )}
                    <p className="text-xs leading-relaxed text-[#0E131B] dark:text-[#F4F6FA]">{ins.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView(ins.actionView)}
                    className="text-[11px] font-semibold text-[var(--hb-accent)] whitespace-nowrap hover:underline cursor-pointer shrink-0"
                  >
                    {ins.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

      {/* Main Asymmetric Spatial Grid (Honors User Widget Order) */}
      {(() => {
        const leftOrder = widgetOrder.filter(
          (k): k is 'financialOverview' | 'recentActivity' =>
            k === 'financialOverview' || k === 'recentActivity'
        );
        const rightOrder = widgetOrder.filter(
          (k): k is 'inventoryOverview' | 'shoppingOverview' =>
            k === 'inventoryOverview' || k === 'shoppingOverview'
        );
        const firstTwoColKey = widgetOrder.find((k) => k !== 'smartInsights');
        const rightFirst =
          firstTwoColKey === 'inventoryOverview' || firstTwoColKey === 'shoppingOverview';

        const renderFinancialSection = () =>
          widgets.financialOverview ? (
            <section key="financialOverview" className="rounded-[26px] glass-panel p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="h-10 w-10 rounded-2xl flex items-center justify-center text-[var(--hb-accent)]"
                    style={{ background: 'var(--hb-accent-soft)' }}
                  >
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                      Financial Overview
                    </h3>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                      Monthly & weekly cashflow in {currency}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canRecordFinances && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setFinanceScannerOpen(true)}
                      icon={<Receipt className="h-3.5 w-3.5" />}
                    >
                      Scan Slip
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setActiveView('transactions')}
                    icon={<Calendar className="h-3.5 w-3.5" />}
                  >
                    Ledger & Calendar
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setActiveView('budget')}>
                    Manage Budgets
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y glass-divider">
                <div>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Monthly Budget</p>
                  <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums">
                    <AnimatedNumber
                      value={finSummary.totalMonthlyBudget}
                      formatter={(v) => formatCurrency(v, currency)}
                    />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Monthly Spent</p>
                  <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums">
                    <AnimatedNumber
                      value={finSummary.monthlyExpenses}
                      formatter={(v) => formatCurrency(v, currency)}
                    />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Remaining</p>
                  <p
                    className={`mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums ${
                      finSummary.remainingBudget < 0 ? 'text-[#C6382B]' : 'text-[var(--hb-accent)]'
                    }`}
                  >
                    <AnimatedNumber
                      value={finSummary.remainingBudget}
                      formatter={(v) => formatCurrency(v, currency)}
                    />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Weekly Spent</p>
                  <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums">
                    <AnimatedNumber
                      value={finSummary.weeklyExpenses}
                      formatter={(v) => formatCurrency(v, currency)}
                    />
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Spending by Category Donut */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
                      Spending by Category
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveView('reports')}
                      className="text-xs font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
                    >
                      Full Graphs
                    </button>
                  </div>
                  <CategoryDonutChart items={categoryBreakdown} currency={currency} />
                </div>

                {/* Recent Transactions */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
                      Recent Transactions
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveView('transactions')}
                      className="text-xs font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {transactions.length === 0 ? (
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">No transactions logged yet.</p>
                  ) : (
                    <div className="divide-y glass-divider">
                      {transactions.slice(0, 4).map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{tx.title}</p>
                            <p className="text-[#556070] dark:text-[#98A3B3]">
                              {tx.category} · {formatDisplayDate(tx.date, dateFormat)}
                            </p>
                          </div>
                          <span
                            className={`font-mono font-semibold tabular-nums shrink-0 ${
                              tx.type === 'income' ? 'text-[var(--hb-accent)]' : 'text-[#0E131B] dark:text-[#F4F6FA]'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatCurrency(tx.amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-5 border-t glass-divider">
                <CashflowTrendChart
                  points={monthlyCashflow}
                  currency={currency}
                  title="6-Month Income vs Expenses"
                />
              </div>

              {upcomingRecurring.length > 0 && (
                <div className="pt-4 border-t glass-divider">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3] mb-2.5">
                    Upcoming Recurring Payments
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {upcomingRecurring.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-2xl glass-subtle px-3.5 py-2 text-xs flex items-center gap-3"
                      >
                        <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA]">{rec.title}</span>
                        <span className="font-mono text-[#556070] dark:text-[#98A3B3]">
                          {formatCurrency(rec.amount, currency)} · Due {formatDisplayDate(rec.nextDueDate, dateFormat)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : null;

        const renderActivitySection = () =>
          widgets.recentActivity ? (
            <section key="recentActivity" className="rounded-[26px] glass-panel p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                  Recent Household Updates
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveView('family')}
                  className="text-xs font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
                >
                  Full Log
                </button>
              </div>
              {activityLogs.length === 0 && inventoryHistory.length === 0 ? (
                <p className="text-xs text-[#556070] dark:text-[#98A3B3]">No recent activity recorded yet.</p>
              ) : (
                <div className="divide-y glass-divider">
                  {activityLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{log.summary}</p>
                        <p className="text-[#556070] dark:text-[#98A3B3]">
                          {log.actorName} · {log.action}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[#556070] dark:text-[#98A3B3] shrink-0">
                        {formatDisplayDate(log.createdAt, dateFormat)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : null;

        const renderInventorySection = () =>
          widgets.inventoryOverview ? (
            <section key="inventoryOverview" className="rounded-[26px] glass-panel p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="h-10 w-10 rounded-2xl flex items-center justify-center text-[var(--hb-accent)]"
                    style={{ background: 'var(--hb-accent-soft)' }}
                  >
                    <Package className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                      Kitchen Inventory
                    </h3>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Stock & expiry pulse</p>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setActiveView('inventory')}>
                  Open Pantry
                </Button>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center py-3 rounded-2xl glass-subtle">
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums">{totalTracked}</p>
                  <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">Tracked</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-[var(--hb-accent)]">
                    {availableCount}
                  </p>
                  <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">Available</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#D97706]">{lowCount}</p>
                  <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">Low</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#C6382B]">{missingCount}</p>
                  <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">Missing</p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
                  Items Needing Attention
                </h4>
                {attentionItems.length === 0 ? (
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3] py-2">
                    All tracked kitchen items are well-stocked.
                  </p>
                ) : (
                  <div className="divide-y glass-divider">
                    {attentionItems.slice(0, 5).map((item) => {
                      const meta = INVENTORY_STATUS_META[item.status];
                      return (
                        <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{item.name}</p>
                            <p className="text-[#556070] dark:text-[#98A3B3]">
                              {item.quantity} {item.unit} · {item.category}
                            </p>
                          </div>
                          <span className={`font-semibold whitespace-nowrap ${meta.textClass}`}>
                            {meta.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {scans.length > 0 && (
                <div className="pt-3 border-t glass-divider flex items-center justify-between text-xs gap-2">
                  <span className="text-[#556070] dark:text-[#98A3B3] truncate">
                    Last scan by {scans[0].scannedByName} ({scans[0].detectedItems.length} detected)
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveView('scanner')}
                    className="font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer shrink-0"
                  >
                    New Scan
                  </button>
                </div>
              )}
            </section>
          ) : null;

        const renderShoppingSection = () =>
          widgets.shoppingOverview ? (
            <section key="shoppingOverview" className="rounded-[26px] glass-panel p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-amber-500/12 text-[#B45309] dark:text-[#FBBF24] flex items-center justify-center">
                    <ShoppingBag className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                      Shopping Readiness
                    </h3>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                      {shoppingSummary.remainingItems} pending · Est. {formatCurrency(shoppingSummary.estimatedTotal, currency)}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setActiveView('shopping')}
                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  Shop
                </Button>
              </div>

              {shoppingList.filter((i) => i.status === 'pending').length === 0 ? (
                <p className="text-xs text-[#556070] dark:text-[#98A3B3] py-2">Your shopping list is clear.</p>
              ) : (
                <div className="divide-y glass-divider">
                  {shoppingList
                    .filter((i) => i.status === 'pending')
                    .slice(0, 4)
                    .map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">{item.name}</p>
                          <p className="text-[#556070] dark:text-[#98A3B3]">
                            {item.requiredQuantity} {item.unit} · Added by {item.addedByName}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                          {formatCurrency(item.estimatedPrice * item.requiredQuantity, currency)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </section>
          ) : null;

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className={`xl:col-span-7 space-y-6 ${rightFirst ? 'xl:order-2' : 'xl:order-1'}`}>
              {leftOrder.map((k) =>
                k === 'financialOverview' ? renderFinancialSection() : renderActivitySection()
              )}
            </div>
            <div className={`xl:col-span-5 space-y-6 ${rightFirst ? 'xl:order-1' : 'xl:order-2'}`}>
              {rightOrder.map((k) =>
                k === 'inventoryOverview' ? renderInventorySection() : renderShoppingSection()
              )}
            </div>
          </div>
        );
      })()}

      {/* Smart Insights Flowing Strip (Bottom Position when moved down in order) */}
      {widgets.smartInsights &&
        insights.length > 0 &&
        widgetOrder.indexOf('smartInsights') > 2 && (
          <section aria-label="Smart household insights" className="rounded-[26px] glass-panel p-5">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h3 className="font-display text-sm font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Smart Insights
              </h3>
              <span className="hidden sm:inline text-xs text-[#556070] dark:text-[#98A3B3]">
                Calculated from live household records
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  className="rounded-2xl glass-subtle p-3.5 flex items-start justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {ins.severity === 'critical' ? (
                      <AlertCircle className="h-4 w-4 text-[#C6382B] shrink-0 mt-0.5" />
                    ) : ins.severity === 'warning' ? (
                      <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                    ) : ins.severity === 'positive' ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                    )}
                    <p className="text-xs leading-relaxed text-[#0E131B] dark:text-[#F4F6FA]">{ins.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView(ins.actionView)}
                    className="text-[11px] font-semibold text-[var(--hb-accent)] whitespace-nowrap hover:underline cursor-pointer shrink-0"
                  >
                    {ins.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

      {/* Customize Widgets Modal */}
      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize Dashboard Widgets"
        subtitle="Toggle visibility and reorder sections on your Overview screen."
      >
        <div className="space-y-3">
          {widgetOrder.map((key, idx) => (
            <div
              key={key}
              className="flex items-center justify-between gap-3 p-3.5 rounded-2xl glass-subtle"
            >
              <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgets[key]}
                  onChange={(e) => updateWidgets({ ...widgets, [key]: e.target.checked })}
                  className="h-4 w-4 accent-[var(--hb-accent)] shrink-0"
                />
                <span className="text-sm font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                  {WIDGET_LABELS[key]}
                </span>
              </label>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveWidget(key, -1)}
                  aria-label={`Move ${WIDGET_LABELS[key]} up`}
                  className="p-1.5 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === widgetOrder.length - 1}
                  onClick={() => moveWidget(key, 1)}
                  aria-label={`Move ${WIDGET_LABELS[key]} down`}
                  className="p-1.5 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          <div className="pt-2 flex justify-end">
            <Button onClick={() => setCustomizeOpen(false)}>Done</Button>
          </div>
        </div>
      </Modal>

      {canRecordFinances && (
        <FinanceScannerModal open={financeScannerOpen} onClose={() => setFinanceScannerOpen(false)} />
      )}
    </div>
  );
};
