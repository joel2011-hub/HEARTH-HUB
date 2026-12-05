import type {
  Budget,
  CurrencyCode,
  InventoryItem,
  RecurringPayment,
  ShoppingListItem,
  Transaction,
} from '../types/homebase';
import { computeBudgetProgress, computeFinancialSummary, formatCurrency } from './finance';

export interface SmartInsight {
  id: string;
  severity: 'info' | 'warning' | 'critical' | 'positive';
  text: string;
  actionLabel: string;
  actionView: 'inventory' | 'shopping' | 'budget' | 'transactions' | 'scanner';
}

export function generateSmartInsights(params: {
  inventory: InventoryItem[];
  shoppingList: ShoppingListItem[];
  budgets: Budget[];
  transactions: Transaction[];
  recurringPayments: RecurringPayment[];
  currency: CurrencyCode;
  isStaff: boolean;
}): SmartInsight[] {
  const insights: SmartInsight[] = [];
  const { inventory, shoppingList, budgets, transactions, recurringPayments, currency, isStaff } = params;

  const outOfStock = inventory.filter((i) => i.status === 'out_of_stock');
  const runningLow = inventory.filter((i) => i.status === 'running_low');
  const expiringSoon = inventory.filter((i) => i.status === 'expiring_soon' || i.status === 'expired');

  if (runningLow.length > 0) {
    const names = runningLow.slice(0, 2).map((i) => i.name).join(' and ');
    insights.push({
      id: 'low-stock',
      severity: 'warning',
      text: `${names} ${runningLow.length > 1 ? 'are' : 'is'} running low in your kitchen.`,
      actionLabel: 'Review Inventory',
      actionView: 'inventory',
    });
  }

  if (outOfStock.length > 0) {
    insights.push({
      id: 'missing-items',
      severity: 'critical',
      text: `${outOfStock.length} kitchen ${outOfStock.length === 1 ? 'item is' : 'items are'} currently out of stock.`,
      actionLabel: 'Open Shopping List',
      actionView: 'shopping',
    });
  }

  if (expiringSoon.length > 0) {
    insights.push({
      id: 'expiry-alert',
      severity: 'warning',
      text: `${expiringSoon[0].name}${expiringSoon.length > 1 ? ` and ${expiringSoon.length - 1} more` : ''} need attention before expiry.`,
      actionLabel: 'Check Expiry Dates',
      actionView: 'inventory',
    });
  }

  const pendingShopping = shoppingList.filter((i) => i.status === 'pending');
  if (pendingShopping.length > 0) {
    const estCost = pendingShopping.reduce((s, i) => s + i.estimatedPrice * i.requiredQuantity, 0);
    insights.push({
      id: 'shopping-pending',
      severity: 'info',
      text: isStaff
        ? `${pendingShopping.length} confirmed missing items are queued on the household shopping list.`
        : `${pendingShopping.length} items on your shopping list (est. ${formatCurrency(estCost, currency)}).`,
      actionLabel: 'View Shopping List',
      actionView: 'shopping',
    });
  }

  if (!isStaff) {
    const summary = computeFinancialSummary(transactions, budgets);
    for (const b of budgets) {
      const progress = computeBudgetProgress(b, transactions);
      if (progress.alertLevel === 'exceeded') {
        insights.push({
          id: `budget-exceeded-${b.id}`,
          severity: 'critical',
          text: `Your "${b.name}" budget (${formatCurrency(b.amount, currency)}) has been exceeded by ${formatCurrency(Math.abs(progress.remaining), currency)}.`,
          actionLabel: 'Inspect Budget',
          actionView: 'budget',
        });
      } else if (progress.alertLevel === '90' || progress.alertLevel === '100' || progress.alertLevel === '75') {
        insights.push({
          id: `budget-warn-${b.id}`,
          severity: 'warning',
          text: `Your "${b.name}" budget is ${progress.percentage}% used (${formatCurrency(progress.remaining, currency)} remaining).`,
          actionLabel: 'Manage Budgets',
          actionView: 'budget',
        });
      }
    }

    if (summary.totalMonthlyBudget > 0 && summary.monthlyExpenses <= summary.totalMonthlyBudget * 0.75) {
      insights.push({
        id: 'budget-healthy',
        severity: 'positive',
        text: `You are within your monthly household budget with ${formatCurrency(summary.remainingBudget, currency)} remaining.`,
        actionLabel: 'View Reports',
        actionView: 'budget',
      });
    }

    const activeRecurring = recurringPayments.filter((r) => r.isActive);
    if (activeRecurring.length > 0) {
      const soonest = [...activeRecurring].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))[0];
      insights.push({
        id: 'recurring-upcoming',
        severity: 'info',
        text: `Upcoming recurring payment: ${soonest.title} (${formatCurrency(soonest.amount, currency)}) due ${soonest.nextDueDate}.`,
        actionLabel: 'View Bills',
        actionView: 'transactions',
      });
    }
  }

  return insights.slice(0, 5);
}
