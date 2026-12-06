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

export function formatPdfCurrency(amount: number, currency: CurrencyCode = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-${currency} ${absFormatted}` : `${currency} ${absFormatted}`;
}

export function getMonthEndIso(dateOrPrefix: string | Date = new Date()): string {
  let year: number;
  let month1: number;
  if (dateOrPrefix instanceof Date) {
    year = dateOrPrefix.getFullYear();
    month1 = dateOrPrefix.getMonth() + 1;
  } else {
    const clean = dateOrPrefix.trim();
    const match = /^(\d{4})-(\d{2})/.exec(clean);
    if (match) {
      year = Number(match[1]);
      month1 = Number(match[2]);
    } else {
      const now = new Date();
      year = now.getFullYear();
      month1 = now.getMonth() + 1;
    }
  }
  const lastDay = new Date(year, month1, 0).getDate();
  return `${String(year).padStart(4, '0')}-${String(month1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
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
      const txCat = tx.category.toLowerCase();
      if (budget.category === 'All Categories' || budget.category === 'Overall Household') return true;
      if (budget.category === 'Grocery shopping' || budget.category === 'Groceries') {
        return ['groceries', 'food', 'food & dining', 'grocery shopping', 'market shopping', 'supermarket shopping'].includes(txCat);
      }
      if (budget.category === 'Household supplies' || budget.category === 'Kitchen Supplies' || budget.category === 'Household Shopping') {
        return [
          'kitchen supplies',
          'cleaning supplies',
          'cleaning & laundry',
          'household shopping',
          'household supplies',
        ].includes(txCat);
      }
      return txCat === budget.category.toLowerCase();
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

export interface ShoppingPlaceSpendingSummary {
  marketSpend: number;
  supermarketSpend: number;
  otherSpend: number;
  totalExpense: number;
  marketTransactions: number;
  supermarketTransactions: number;
  marketSharePct: number;
  supermarketSharePct: number;
}

export function computeShoppingPlaceAnalytics(
  transactions: Transaction[],
  receipts: Array<{ id: string; shoppingPlace?: 'MARKET' | 'SUPERMARKET'; totalAmount: number; transactionType: 'income' | 'expense' }> = []
): ShoppingPlaceSpendingSummary {
  const receiptById = new Map(receipts.map((r) => [r.id, r]));
  let marketSpend = 0;
  let supermarketSpend = 0;
  let otherSpend = 0;
  let marketTransactions = 0;
  let supermarketTransactions = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const linkedReceipt = tx.receiptId ? receiptById.get(tx.receiptId) : undefined;
    const place = tx.shoppingPlace || linkedReceipt?.shoppingPlace;
    if (place === 'MARKET') {
      marketSpend += tx.amount;
      marketTransactions += 1;
    } else if (place === 'SUPERMARKET') {
      supermarketSpend += tx.amount;
      supermarketTransactions += 1;
    } else {
      otherSpend += tx.amount;
    }
  }

  const totalExpense = marketSpend + supermarketSpend + otherSpend;
  const shopTotal = marketSpend + supermarketSpend;

  return {
    marketSpend,
    supermarketSpend,
    otherSpend,
    totalExpense,
    marketTransactions,
    supermarketTransactions,
    marketSharePct: shopTotal > 0 ? Math.round((marketSpend / shopTotal) * 100) : 0,
    supermarketSharePct: shopTotal > 0 ? Math.round((supermarketSpend / shopTotal) * 100) : 0,
  };
}

export interface ProductCategorySpendingEntry {
  category: string;
  amount: number;
  share: number;
  itemCount: number;
}

/**
 * Computes spending by Product Category (Level 2) with optional Level 1 Shopping Place filter,
 * strictly avoiding double-counting when a Transaction is linked to an itemized ReceiptRecord.
 */
export function computeProductCategoryAnalytics(
  transactions: Transaction[],
  receipts: Array<{
    id: string;
    linkedTransactionId?: string;
    shoppingPlace?: 'MARKET' | 'SUPERMARKET';
    totalAmount: number;
    transactionType: 'income' | 'expense';
    items: Array<{ category: string; totalPrice: number; shoppingPlace?: 'MARKET' | 'SUPERMARKET' }>;
  }>,
  placeFilter: 'ALL' | 'MARKET' | 'SUPERMARKET' = 'ALL'
): ProductCategorySpendingEntry[] {
  const catMap = new Map<string, { amount: number; count: number }>();
  const receiptById = new Map(receipts.map((r) => [r.id, r]));
  const receiptByTxId = new Map(
    receipts.filter((r) => r.linkedTransactionId).map((r) => [r.linkedTransactionId as string, r])
  );

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const linkedReceipt = (tx.receiptId && receiptById.get(tx.receiptId)) || receiptByTxId.get(tx.id);

    if (linkedReceipt && linkedReceipt.items && linkedReceipt.items.length > 0) {
      const matchingItems = linkedReceipt.items.filter((item) => {
        if (placeFilter === 'ALL') return true;
        const itemPlace = item.shoppingPlace || linkedReceipt.shoppingPlace || tx.shoppingPlace;
        return itemPlace === placeFilter;
      });
      if (matchingItems.length === 0) continue;

      const itemsSum = matchingItems.reduce((s, it) => s + (it.totalPrice || 0), 0);
      const scale =
        placeFilter === 'ALL' && itemsSum > 0 && linkedReceipt.totalAmount > 0
          ? tx.amount / Math.max(itemsSum, 1)
          : 1;

      for (const item of matchingItems) {
        const cat = item.category || 'Needs Review';
        const prev = catMap.get(cat) || { amount: 0, count: 0 };
        catMap.set(cat, {
          amount: prev.amount + (item.totalPrice || 0) * scale,
          count: prev.count + 1,
        });
      }
    } else {
      // Plain transaction without itemized receipt
      if (placeFilter !== 'ALL' && tx.shoppingPlace !== placeFilter) continue;
      const cat = tx.category || 'Other';
      const prev = catMap.get(cat) || { amount: 0, count: 0 };
      catMap.set(cat, {
        amount: prev.amount + tx.amount,
        count: prev.count + 1,
      });
    }
  }

  const total = Array.from(catMap.values()).reduce((s, v) => s + v.amount, 0);
  return Array.from(catMap.entries())
    .map(([category, vals]) => ({
      category,
      amount: Math.round(vals.amount),
      share: total > 0 ? Math.round((vals.amount / total) * 100) : 0,
      itemCount: vals.count,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export interface ProductPurchaseInsight {
  productName: string;
  category: string;
  purchaseCount: number;
  totalUnits: number;
  totalSpent: number;
  averageUnitPrice: number;
  lastPurchasedDate: string;
  preferredPlace?: 'MARKET' | 'SUPERMARKET';
}

export function computeProductPurchaseInsights(
  receipts: Array<{
    receiptDate: string;
    shoppingPlace?: 'MARKET' | 'SUPERMARKET';
    items: Array<{
      productName: string;
      category: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      shoppingPlace?: 'MARKET' | 'SUPERMARKET';
    }>;
  }>
): ProductPurchaseInsight[] {
  const map = new Map<
    string,
    {
      productName: string;
      category: string;
      count: number;
      units: number;
      spent: number;
      lastDate: string;
      marketCount: number;
      supermarketCount: number;
    }
  >();

  for (const r of receipts) {
    for (const item of r.items || []) {
      const key = item.productName.trim().toLowerCase();
      if (!key) continue;
      const prev = map.get(key) || {
        productName: item.productName,
        category: item.category,
        count: 0,
        units: 0,
        spent: 0,
        lastDate: r.receiptDate,
        marketCount: 0,
        supermarketCount: 0,
      };
      const place = item.shoppingPlace || r.shoppingPlace;
      map.set(key, {
        ...prev,
        count: prev.count + 1,
        units: prev.units + Math.max(1, item.quantity || 1),
        spent: prev.spent + (item.totalPrice || 0),
        lastDate: r.receiptDate > prev.lastDate ? r.receiptDate : prev.lastDate,
        marketCount: prev.marketCount + (place === 'MARKET' ? 1 : 0),
        supermarketCount: prev.supermarketCount + (place === 'SUPERMARKET' ? 1 : 0),
      });
    }
  }

  return Array.from(map.values())
    .map((v) => ({
      productName: v.productName,
      category: v.category,
      purchaseCount: v.count,
      totalUnits: v.units,
      totalSpent: Math.round(v.spent),
      averageUnitPrice: v.units > 0 ? Math.round(v.spent / v.units) : 0,
      lastPurchasedDate: v.lastDate,
      preferredPlace:
        v.marketCount === 0 && v.supermarketCount === 0
          ? undefined
          : v.marketCount >= v.supermarketCount
            ? ('MARKET' as const)
            : ('SUPERMARKET' as const),
    }))
    .sort((a, b) => b.purchaseCount - a.purchaseCount || b.totalSpent - a.totalSpent);
}

export interface MonthOverMonthComparison {
  currentMonthKey: string;
  previousMonthKey: string;
  currentMonthExpense: number;
  previousMonthExpense: number;
  deltaAmount: number;
  deltaPct: number;
  trend: 'up' | 'down' | 'flat';
}

export function computeMonthOverMonthComparison(
  transactions: Transaction[],
  referenceDate: Date = new Date()
): MonthOverMonthComparison {
  const currYear = referenceDate.getFullYear();
  const currMonth0 = referenceDate.getMonth();
  const prevDate = new Date(currYear, currMonth0 - 1, 1);

  const currentMonthKey = `${currYear}-${String(currMonth0 + 1).padStart(2, '0')}`;
  const previousMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  let currentMonthExpense = 0;
  let previousMonthExpense = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const monthKey = (tx.date || '').slice(0, 7);
    if (monthKey === currentMonthKey) currentMonthExpense += tx.amount;
    else if (monthKey === previousMonthKey) previousMonthExpense += tx.amount;
  }

  const deltaAmount = currentMonthExpense - previousMonthExpense;
  const deltaPct =
    previousMonthExpense > 0
      ? Math.round((deltaAmount / previousMonthExpense) * 100)
      : currentMonthExpense > 0
        ? 100
        : 0;
  const trend: MonthOverMonthComparison['trend'] =
    deltaAmount > 0 ? 'up' : deltaAmount < 0 ? 'down' : 'flat';

  return {
    currentMonthKey,
    previousMonthKey,
    currentMonthExpense,
    previousMonthExpense,
    deltaAmount,
    deltaPct,
    trend,
  };
}
