import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canLogRecurringForPeriod,
  computeBudgetProgress,
  computeFinancialSummary,
  computeNextDueDate,
  formatCurrency,
} from './finance';
import {
  computeInventoryStatus,
  computeShoppingSummary,
  findDuplicateShoppingItem,
} from './inventory';
import { generateSmartInsights } from './insights';
import type { Budget, InventoryItem, RecurringPayment, ShoppingListItem, Transaction } from '../types/homebase';

test('formatCurrency defaults to NGN with ₦ symbol', () => {
  assert.equal(formatCurrency(25500), '₦25,500');
  assert.equal(formatCurrency(100000, 'NGN'), '₦100,000');
  assert.equal(formatCurrency(-5000, 'NGN'), '-₦5,000');
});

test('computeInventoryStatus transitions accurately based on stock and expiry', () => {
  const ref = new Date('2026-12-05T12:00:00Z');
  assert.equal(computeInventoryStatus({ quantity: 0, minStockLevel: 1 }, ref), 'out_of_stock');
  assert.equal(computeInventoryStatus({ quantity: 1, minStockLevel: 2 }, ref), 'running_low');
  assert.equal(computeInventoryStatus({ quantity: 5, minStockLevel: 2 }, ref), 'available');
  assert.equal(
    computeInventoryStatus({ quantity: 3, minStockLevel: 1, expiryDate: '2026-12-08' }, ref),
    'expiring_soon'
  );
  assert.equal(
    computeInventoryStatus({ quantity: 3, minStockLevel: 1, expiryDate: '2026-12-01' }, ref),
    'expired'
  );
});

test('computeBudgetProgress calculates spending, remaining balance, and threshold alerts', () => {
  const budget: Budget = {
    id: 'b1',
    name: 'Monthly Groceries',
    amount: 100000,
    period: 'monthly',
    category: 'Groceries',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    alertThresholds: [50, 75, 90, 100],
    createdBy: 'u1',
  };

  const txs: Transaction[] = [
    {
      id: 't1',
      title: 'Mile 12 Rice & Oil',
      amount: 80000,
      type: 'expense',
      category: 'Groceries',
      date: '2026-12-03',
      paymentMethod: 'Bank Transfer',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
    {
      id: 't2',
      title: 'Monthly Salary',
      amount: 450000,
      type: 'income',
      category: 'Salary & Wages',
      date: '2026-12-01',
      paymentMethod: 'Bank Transfer',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
  ];

  const progress = computeBudgetProgress(budget, txs);
  assert.equal(progress.spent, 80000);
  assert.equal(progress.remaining, 20000);
  assert.equal(progress.percentage, 80);
  assert.equal(progress.alertLevel, '75');

  const summary = computeFinancialSummary(txs, [budget], new Date('2026-12-05T12:00:00Z'));
  assert.equal(summary.totalIncome, 450000);
  assert.equal(summary.totalExpenses, 80000);
  assert.equal(summary.availableBalance, 370000);
  assert.equal(summary.remainingBudget, 20000);
});

test('recurring payment deduplication and date progression work cleanly', () => {
  const bill: RecurringPayment = {
    id: 'r1',
    title: 'EKEDC Electricity',
    amount: 35000,
    type: 'expense',
    category: 'Utilities',
    frequency: 'monthly',
    nextDueDate: '2026-12-05',
    lastGeneratedPeriod: '2026-12-05',
    isActive: true,
    createdBy: 'u1',
  };
  assert.equal(canLogRecurringForPeriod(bill), false);
  assert.equal(computeNextDueDate('2026-12-05', 'monthly'), '2027-01-05');
});

test('shopping duplicate detection and staff financial insight isolation', () => {
  const list: ShoppingListItem[] = [
    {
      id: 's1',
      name: 'Kings Cooking Oil',
      category: 'Cooking oils',
      requiredQuantity: 2,
      unit: 'bottles',
      estimatedPrice: 4500,
      priority: 'high',
      status: 'pending',
      addedBy: 'u1',
      addedByName: 'Ada',
      source: 'scanner',
      createdAt: '2026-12-05T10:00:00Z',
    },
  ];
  assert.ok(findDuplicateShoppingItem(list, ' kings cooking oil '));
  assert.equal(computeShoppingSummary(list).estimatedTotal, 9000);

  const inv: InventoryItem[] = [
    {
      id: 'i1',
      name: 'Basmati Rice',
      category: 'Rice and grains',
      quantity: 1,
      unit: 'bags',
      minStockLevel: 2,
      purchasePrice: 18000,
      estimatedValue: 18000,
      status: 'running_low',
      updatedBy: 'u1',
    },
  ];
  const staffInsights = generateSmartInsights({
    inventory: inv,
    shoppingList: list,
    budgets: [
      {
        id: 'b1',
        name: 'Groceries',
        amount: 100000,
        period: 'monthly',
        category: 'Groceries',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        alertThresholds: [50, 75, 90, 100],
        createdBy: 'u1',
      },
    ],
    transactions: [],
    recurringPayments: [],
    currency: 'NGN',
    isStaff: true,
  });

  // Staff insights must never contain currency symbols or budget figures
  for (const ins of staffInsights) {
    assert.equal(ins.text.includes('₦'), false);
    assert.notEqual(ins.actionView, 'budget');
  }
});
