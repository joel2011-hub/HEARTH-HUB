import type { Budget, CurrencyCode, DateFormatOption, RecurringPayment, SavingsGoal, Transaction } from '../types/homebase';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  NGN: '₦',
  USD: '$',
  GBP: '£',
  EUR: '€',
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const symbol = CURRENCY_SYMBOLS[currency] ?? '₦';
  const absFormatted = Math.abs(safe).toLocaleString('en-NG', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

export function formatDisplayDate(isoDate: string | undefined, format: DateFormatOption = 'DD/MM/YYYY'): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  if (format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (format === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  return `${dd}/${mm}/${yyyy}`;
}

export interface FinancialSummary {
  totalIncome: number;
  totalExpenses: number;
  availableBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  weeklyExpenses: number;
  dailyExpenses: number;
  totalMonthlyBudget: number;
  remainingBudget: number;
}

export function computeFinancialSummary(
  transactions: Transaction[],
  budgets: Budget[],
  referenceDate: Date = new Date()
): FinancialSummary {
  const todayStr = referenceDate.toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);
  const weekAgo = new Date(referenceDate);
  weekAgo.setDate(weekAgo.getDate() - 6);
  const weekAgoStr = weekAgo.toISOString().slice(0, 10);

  let totalIncome = 0;
  let totalExpenses = 0;
  let monthlyIncome = 0;
  let monthlyExpenses = 0;
  let weeklyExpenses = 0;
  let dailyExpenses = 0;

  for (const tx of transactions) {
    const txDate = (tx.date || '').slice(0, 10);
    if (tx.type === 'income') {
      totalIncome += tx.amount;
      if (txDate.startsWith(monthPrefix)) monthlyIncome += tx.amount;
    } else {
      totalExpenses += tx.amount;
      if (txDate.startsWith(monthPrefix)) monthlyExpenses += tx.amount;
      if (txDate >= weekAgoStr && txDate <= todayStr) weeklyExpenses += tx.amount;
      if (txDate === todayStr) dailyExpenses += tx.amount;
    }
  }

  const totalMonthlyBudget = budgets
    .filter((b) => b.period === 'monthly' || b.period === 'custom')
    .reduce((sum, b) => sum + b.amount, 0);

  const remainingBudget = totalMonthlyBudget - monthlyExpenses;

  return {
    totalIncome,
    totalExpenses,
    availableBalance: totalIncome - totalExpenses,
    monthlyIncome,
    monthlyExpenses,
    weeklyExpenses,
    dailyExpenses,
    totalMonthlyBudget,
    remainingBudget,
  };
}

export interface BudgetProgress {
  budget: Budget;
  spent: number;
  remaining: number;
  percentage: number;
  alertLevel: 'ok' | '50' | '75' | '90' | '100' | 'exceeded';
}

export function computeBudgetProgress(
  budget: Budget,
  transactions: Transaction[]
): BudgetProgress {
  const spent = transactions
    .filter((tx) => {
      if (tx.type !== 'expense') return false;
      const txDate = (tx.date || '').slice(0, 10);
      if (budget.startDate && txDate < budget.startDate) return false;
      if (budget.endDate && txDate > budget.endDate) return false;
      if (budget.category === 'All Categories' || budget.category === 'Overall Household') return true;
      if (budget.category === 'Grocery shopping' || budget.category === 'Groceries') {
        return ['Groceries', 'Food', 'Grocery shopping'].includes(tx.category);
      }
      if (budget.category === 'Household supplies') {
        return ['Kitchen supplies', 'Cleaning supplies', 'Household shopping', 'Household supplies'].includes(tx.category);
      }
      return tx.category.toLowerCase() === budget.category.toLowerCase();
    })
    .reduce((sum, tx) => sum + tx.amount, 0);

  const percentage = budget.amount > 0 ? Math.round((spent / budget.amount) * 100) : 0;
  const remaining = budget.amount - spent;

  let alertLevel: BudgetProgress['alertLevel'] = 'ok';
  if (percentage > 100) alertLevel = 'exceeded';
  else if (percentage >= 100) alertLevel = '100';
  else if (percentage >= 90) alertLevel = '90';
  else if (percentage >= 75) alertLevel = '75';
  else if (percentage >= 50) alertLevel = '50';

  return { budget, spent, remaining, percentage, alertLevel };
}

export function computeCategorySpending(transactions: Transaction[]): Array<{ category: string; amount: number; share: number }> {
  const map = new Map<string, number>();
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
    total += tx.amount;
  }
  return Array.from(map.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      share: total > 0 ? Math.round((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function computeNextDueDate(currentDateStr: string, frequency: RecurringPayment['frequency']): string {
  const base = new Date(`${currentDateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(base.getTime())) return currentDateStr;
  if (frequency === 'daily') base.setDate(base.getDate() + 1);
  else if (frequency === 'weekly') base.setDate(base.getDate() + 7);
  else if (frequency === 'monthly') base.setMonth(base.getMonth() + 1);
  else if (frequency === 'yearly') base.setFullYear(base.getFullYear() + 1);
  return base.toISOString().slice(0, 10);
}

export function canLogRecurringForPeriod(recurring: RecurringPayment): boolean {
  const periodKey = recurring.nextDueDate.slice(0, 10);
  return recurring.lastGeneratedPeriod !== periodKey;
}

export function computeSavingsPercentage(goal: SavingsGoal): number {
  if (goal.targetAmount <= 0) return 0;
  return Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
}

export interface CashflowPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  cumulativeNet: number;
}

export function buildDailyCashflowSeries(
  transactions: Transaction[],
  maxPoints = 14
): CashflowPoint[] {
  const map = new Map<string, { income: number; expense: number }>();
  for (const tx of transactions) {
    const d = (tx.date || '').slice(0, 10);
    if (!d) continue;
    const entry = map.get(d) || { income: 0, expense: 0 };
    if (tx.type === 'income') entry.income += tx.amount;
    else entry.expense += tx.amount;
    map.set(d, entry);
  }
  const sorted = Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-maxPoints);

  let running = 0;
  return sorted.map(([dateStr, vals]) => {
    const net = vals.income - vals.expense;
    running += net;
    return {
      key: dateStr,
      label: dateStr.slice(5),
      income: vals.income,
      expense: vals.expense,
      net,
      cumulativeNet: running,
    };
  });
}

export function buildMonthlyCashflowSeries(
  transactions: Transaction[],
  monthsCount = 6,
  referenceDate: Date = new Date()
): CashflowPoint[] {
  const buckets: Array<{ key: string; label: string; income: number; expense: number }> = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    buckets.push({
      key: `${yyyy}-${mm}`,
      label: `${monthNames[d.getMonth()]} ${String(yyyy).slice(2)}`,
      income: 0,
      expense: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const tx of transactions) {
    const monthKey = (tx.date || '').slice(0, 7);
    const target = bucketMap.get(monthKey);
    if (!target) continue;
    if (tx.type === 'income') target.income += tx.amount;
    else target.expense += tx.amount;
  }

  let running = 0;
  return buckets.map((b) => {
    const net = b.income - b.expense;
    running += net;
    return {
      key: b.key,
      label: b.label,
      income: b.income,
      expense: b.expense,
      net,
      cumulativeNet: running,
    };
  });
}

export interface CalendarDayCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  incomeTotal: number;
  expenseTotal: number;
  net: number;
  transactions: Transaction[];
  dueRecurring: RecurringPayment[];
}

export function buildMonthCalendarGrid(
  year: number,
  monthIndex0: number,
  transactions: Transaction[],
  recurringPayments: RecurringPayment[],
  todayStr: string = new Date().toISOString().slice(0, 10)
): CalendarDayCell[] {
  const firstOfMonth = new Date(year, monthIndex0, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sun ... 6 = Sat
  const gridStart = new Date(year, monthIndex0, 1 - startWeekday);

  const txByDate = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const d = (tx.date || '').slice(0, 10);
    if (!d) continue;
    const list = txByDate.get(d) || [];
    list.push(tx);
    txByDate.set(d, list);
  }

  const recByDate = new Map<string, RecurringPayment[]>();
  for (const rec of recurringPayments) {
    if (!rec.isActive) continue;
    const d = (rec.nextDueDate || '').slice(0, 10);
    if (!d) continue;
    const list = recByDate.get(d) || [];
    list.push(rec);
    recByDate.set(d, list);
  }

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const yyyy = cellDate.getFullYear();
    const mm = String(cellDate.getMonth() + 1).padStart(2, '0');
    const dd = String(cellDate.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayTxs = txByDate.get(dateStr) || [];
    const dueRec = recByDate.get(dateStr) || [];
    const incomeTotal = dayTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenseTotal = dayTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    cells.push({
      dateStr,
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex0 && cellDate.getFullYear() === year,
      isToday: dateStr === todayStr,
      incomeTotal,
      expenseTotal,
      net: incomeTotal - expenseTotal,
      transactions: dayTxs,
      dueRecurring: dueRec,
    });
  }

  return cells;
}
