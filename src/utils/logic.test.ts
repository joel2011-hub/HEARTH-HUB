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
      category: 'Cooking Oils',
      shoppingPlace: 'SUPERMARKET',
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

test('daily/monthly cashflow graph series and calendar grid aggregate accurately', async () => {
  const { buildDailyCashflowSeries, buildMonthlyCashflowSeries, buildMonthCalendarGrid } = await import('./finance');

  const txs: Transaction[] = [
    {
      id: 't1',
      title: 'Salary',
      amount: 500000,
      type: 'income',
      category: 'Salary & Wages',
      date: '2026-12-01',
      paymentMethod: 'Bank Transfer',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
    {
      id: 't2',
      title: 'Market Run',
      amount: 45000,
      type: 'expense',
      category: 'Groceries',
      date: '2026-12-05',
      paymentMethod: 'Debit Card',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
    {
      id: 't3',
      title: 'Refund',
      amount: 5000,
      type: 'income',
      category: 'Other Income',
      date: '2026-12-05',
      paymentMethod: 'Bank Transfer',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
  ];

  const daily = buildDailyCashflowSeries(txs, 10);
  assert.equal(daily.length, 2);
  assert.equal(daily[0].net, 500000);
  assert.equal(daily[1].income, 5000);
  assert.equal(daily[1].expense, 45000);
  assert.equal(daily[1].cumulativeNet, 460000);

  const monthly = buildMonthlyCashflowSeries(txs, 3, new Date('2026-12-05T12:00:00Z'));
  assert.equal(monthly.length, 3);
  assert.equal(monthly[2].key, '2026-12');
  assert.equal(monthly[2].income, 505000);
  assert.equal(monthly[2].expense, 45000);

  const rec: RecurringPayment = {
    id: 'r1',
    title: 'Fiber Internet',
    amount: 21500,
    type: 'expense',
    category: 'Utilities',
    frequency: 'monthly',
    nextDueDate: '2026-12-28',
    isActive: true,
    createdBy: 'u1',
  };

  const grid = buildMonthCalendarGrid(2026, 11, txs, [rec], '2026-12-05');
  assert.equal(grid.length, 42);
  const dec5 = grid.find((c) => c.dateStr === '2026-12-05');
  assert.ok(dec5);
  assert.equal(dec5.isToday, true);
  assert.equal(dec5.inCurrentMonth, true);
  assert.equal(dec5.incomeTotal, 5000);
  assert.equal(dec5.expenseTotal, 45000);
  assert.equal(dec5.transactions.length, 2);

  const dec28 = grid.find((c) => c.dateStr === '2026-12-28');
  assert.ok(dec28);
  assert.equal(dec28.dueRecurring.length, 1);
  assert.equal(dec28.dueRecurring[0].title, 'Fiber Internet');
});

test('family member deduplication, invite linking, and removal permissions behave cleanly', async () => {
  const { deduplicateHouseholdMembers, findLinkedInviteIds, canRemoveHouseholdMember, sanitizeMemberPermissions } = await import('./family');
  const { DEFAULT_PERMISSIONS_BY_ROLE } = await import('../types/homebase');

  const admin = {
    id: 'uid-admin',
    uid: 'uid-admin',
    email: 'admin@example.com',
    displayName: 'Tunde',
    role: 'admin' as const,
    permissions: DEFAULT_PERMISSIONS_BY_ROLE.admin,
    status: 'active' as const,
  };
  const pendingMember = {
    id: 'inv-101',
    uid: 'inv-101',
    email: 'chinedu@example.com',
    displayName: 'Chinedu',
    role: 'member' as const,
    permissions: DEFAULT_PERMISSIONS_BY_ROLE.member,
    status: 'invited' as const,
    invitedBy: 'inv-101',
  };
  const joinedMember = {
    id: 'uid-chinedu',
    uid: 'uid-chinedu',
    email: 'chinedu@example.com',
    displayName: 'Chinedu',
    role: 'member' as const,
    permissions: DEFAULT_PERMISSIONS_BY_ROLE.member,
    status: 'active' as const,
    invitedBy: 'inv-101',
  };

  // Pending invited member appears permanently when not yet accepted
  assert.equal(deduplicateHouseholdMembers([admin, pendingMember], []).length, 2);
  // Once accepted/active, duplicate placeholder is hidden cleanly
  const deduped = deduplicateHouseholdMembers([admin, pendingMember, joinedMember], []);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[1].uid, 'uid-chinedu');

  // Legacy pending invites without a placeholder doc are synthesized into directory permanently
  const synthesized = deduplicateHouseholdMembers([admin], [
    {
      id: 'inv-202',
      householdId: 'hb-1',
      householdName: 'Home',
      email: 'Grace@Example.com',
      displayName: 'Grace Okafor',
      role: 'staff',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.staff,
      status: 'pending',
      invitedBy: 'uid-admin',
    },
  ]);
  assert.equal(synthesized.length, 2);
  assert.equal(synthesized[1].status, 'invited');
  assert.equal(synthesized[1].email, 'grace@example.com');

  // Revoked invites are excluded and not synthesized
  const afterRevoke = deduplicateHouseholdMembers([admin], [
    {
      id: 'inv-202',
      householdId: 'hb-1',
      householdName: 'Home',
      email: 'grace@example.com',
      displayName: 'Grace Okafor',
      role: 'staff',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.staff,
      status: 'revoked',
      invitedBy: 'uid-admin',
    },
  ]);
  assert.equal(afterRevoke.length, 1);

  // Linked invites are resolved for removal (case-insensitive)
  const linked = findLinkedInviteIds(pendingMember, [
    {
      id: 'inv-101',
      householdId: 'hb-1',
      householdName: 'Home',
      email: 'CHINEDU@example.com',
      role: 'member',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.member,
      status: 'pending',
      invitedBy: 'uid-admin',
    },
  ]);
  assert.deepEqual(linked, ['inv-101']);

  // Admin cannot remove self, can remove other members, non-admin cannot remove anyone
  assert.equal(canRemoveHouseholdMember(admin, 'uid-admin', true), false);
  assert.equal(canRemoveHouseholdMember(pendingMember, 'uid-admin', true), true);
  assert.equal(canRemoveHouseholdMember(pendingMember, 'uid-other', false), false);

  // Permission sanitization produces exact 7 boolean keys matching Firestore rules
  const sanitizedStaff = sanitizeMemberPermissions({ viewBudgets: true } as never, 'staff');
  assert.equal(sanitizedStaff.viewBudgets, false);
  assert.equal(sanitizedStaff.useScanner, true);
  assert.equal(Object.keys(sanitizedStaff).length, 7);
});

test('Level 1 Shopping Places and Level 2 Product Categories remain strictly separated and include Nigerian protein categories', async () => {
  const { DEFAULT_PRODUCT_CATEGORIES, SHOPPING_PLACES } = await import('../types/homebase');
  const { DEFAULT_CATALOGUE_PRODUCTS } = await import('../data/productCatalogue');
  const { validateNewCategoryName, mergeProductCategories } = await import('./catalogue');

  assert.deepEqual(
    SHOPPING_PLACES.map((p) => p.id),
    ['MARKET', 'SUPERMARKET']
  );

  // Market & Supermarket must never exist in Level 2 categories
  assert.equal(
    DEFAULT_PRODUCT_CATEGORIES.some((c) => ['market', 'supermarket'].includes(c.name.toLowerCase())),
    false
  );
  // Expanded Nigerian protein & staple categories must exist
  assert.equal(
    DEFAULT_PRODUCT_CATEGORIES.some((c) => c.name === 'Meat and poultry'),
    true
  );
  assert.equal(
    DEFAULT_CATALOGUE_PRODUCTS.some((p) => p.category === 'Meat and poultry'),
    true
  );
  assert.equal(
    DEFAULT_CATALOGUE_PRODUCTS.some((p) => p.category === 'Swallows'),
    true
  );

  // Admin category validation blocks duplicates and Level 1 place names
  const merged = mergeProductCategories([]);
  assert.equal(validateNewCategoryName('Market', merged).valid, false);
  assert.equal(validateNewCategoryName('supermarket', merged).valid, false);
  assert.equal(validateNewCategoryName('Meat and poultry', merged).valid, false); // already exists
  assert.equal(validateNewCategoryName('Vegetables', merged).valid, false);
  assert.equal(validateNewCategoryName('Organic Pantry', merged).valid, true);
});

test('unified catalogue products support both places, Nigerian aliases, duplicate alerts, and learned matching', async () => {
  const { DEFAULT_CATALOGUE_PRODUCTS } = await import('../data/productCatalogue');
  const {
    findPotentialDuplicateProducts,
    searchCatalogueProducts,
    matchReceiptLineToCatalogue,
    detectDuplicateReceipts,
    reconcileReceiptTotals,
  } = await import('./catalogue');

  // Shared products like Palm oil appear once in the catalogue serving BOTH Market and Supermarket
  const palmOilRecords = DEFAULT_CATALOGUE_PRODUCTS.filter((p) => p.name.toLowerCase() === 'palm oil');
  assert.equal(palmOilRecords.length, 1);
  assert.deepEqual([...palmOilRecords[0].availablePlaces].sort(), ['MARKET', 'SUPERMARKET']);
  const palmOilSearch = searchCatalogueProducts(DEFAULT_CATALOGUE_PRODUCTS, { query: 'Palm oil' });
  assert.ok(palmOilSearch.some((p) => p.id === 'cat-palm-oil'));

  // Alias search finds Oloyin and Atarodo
  assert.equal(searchCatalogueProducts(DEFAULT_CATALOGUE_PRODUCTS, { query: 'Oloyin', place: 'MARKET' })[0]?.id, 'cat-honey-beans');
  assert.equal(searchCatalogueProducts(DEFAULT_CATALOGUE_PRODUCTS, { query: 'Atarodo', place: 'MARKET' })[0]?.id, 'cat-scotch-bonnet');

  // Potential duplicate product guard
  assert.ok(findPotentialDuplicateProducts(DEFAULT_CATALOGUE_PRODUCTS, 'Peak Milk', 'Peak').length >= 1);

  // Receipt matching: learned alias + fuzzy product match
  const learnedMatch = matchReceiptLineToCatalogue(
    'DEVON OIL 3L JERRY',
    DEFAULT_CATALOGUE_PRODUCTS,
    [
      {
        id: 'lm-test',
        rawText: 'DEVON OIL 3L JERRY',
        normalizedText: 'devon oil 3l jerry',
        productId: 'cat-vegetable-oil',
        productName: 'Vegetable oil',
        category: 'Cooking Oils',
        shoppingPlace: 'SUPERMARKET',
        unit: 'bottles',
        useCount: 2,
      },
    ],
    'SUPERMARKET'
  );
  assert.equal(learnedMatch.matchedBy, 'learned');
  assert.equal(learnedMatch.product?.id, 'cat-vegetable-oil');

  const fuzzyMatch = matchReceiptLineToCatalogue('ARIEL DETERGENT', DEFAULT_CATALOGUE_PRODUCTS, [], 'SUPERMARKET');
  assert.equal(fuzzyMatch.product?.id, 'cat-ariel-detergent');
  assert.equal(fuzzyMatch.suggestedCategory, 'Laundry Products');

  // Receipt reconciliation & duplicate detection
  const rec = reconcileReceiptTotals({
    items: [{ totalPrice: 12000 }, { totalPrice: 8000 }],
    discounts: 500,
    vat: 1500,
    finalTotal: 21000,
  });
  assert.equal(rec.calculatedItemsTotal, 20000);
  assert.equal(rec.expectedWithAdjustments, 21000);
  assert.equal(rec.hasMismatch, false);

  const dup = detectDuplicateReceipts(
    {
      merchant: 'Shoprite Ikeja',
      receiptDate: '2026-12-06',
      totalAmount: 21000,
      receiptNumber: 'SR-991',
      imageHashes: ['hash-abc'],
    },
    [
      {
        id: 'r-existing',
        merchant: 'Shoprite Ikeja',
        receiptDate: '2026-12-06',
        receiptNumber: 'SR-991',
        documentKind: 'supermarket_receipt',
        transactionType: 'expense',
        shoppingPlace: 'SUPERMARKET',
        currency: 'NGN',
        paymentMethod: 'Card',
        subtotal: 20000,
        discounts: 0,
        tax: 0,
        vat: 1000,
        deliveryCharges: 0,
        serviceCharges: 0,
        totalAmount: 21000,
        calculatedItemsTotal: 21000,
        reconciliationDelta: 0,
        imageHashes: ['hash-abc'],
        pageAssetIds: [],
        items: [],
        recordedBy: 'u1',
        recordedByName: 'Ada',
        createdAt: '2026-12-06T10:00:00Z',
      },
    ]
  );
  assert.ok(dup);
});

test('Market vs Supermarket analytics and combined Place x Category breakdown avoid double-counting', async () => {
  const {
    computeShoppingPlaceAnalytics,
    computeProductCategoryAnalytics,
    computeProductPurchaseInsights,
  } = await import('./finance');

  const receipts = [
    {
      id: 'rec-m1',
      linkedTransactionId: 'tx-m1',
      receiptDate: '2026-12-05',
      shoppingPlace: 'MARKET' as const,
      totalAmount: 30000,
      transactionType: 'expense' as const,
      items: [
        { productName: 'Local rice', category: 'Rice and Pasta', quantity: 10, unitPrice: 2200, totalPrice: 22000, shoppingPlace: 'MARKET' as const },
        { productName: 'Fresh tomatoes', category: 'Vegetables', quantity: 5, unitPrice: 1600, totalPrice: 8000, shoppingPlace: 'MARKET' as const },
      ],
    },
    {
      id: 'rec-s1',
      linkedTransactionId: 'tx-s1',
      receiptDate: '2026-12-06',
      shoppingPlace: 'SUPERMARKET' as const,
      totalAmount: 15000,
      transactionType: 'expense' as const,
      items: [
        { productName: 'Peak milk', category: 'Dairy and Eggs', quantity: 10, unitPrice: 950, totalPrice: 9500, shoppingPlace: 'SUPERMARKET' as const },
        { productName: 'Ariel detergent', category: 'Laundry Products', quantity: 1, unitPrice: 5500, totalPrice: 5500, shoppingPlace: 'SUPERMARKET' as const },
      ],
    },
  ];

  const txs: Transaction[] = [
    {
      id: 'tx-m1',
      title: 'Mile 12 Market',
      amount: 30000,
      type: 'expense',
      category: 'Groceries',
      shoppingPlace: 'MARKET',
      receiptId: 'rec-m1',
      date: '2026-12-05',
      paymentMethod: 'Cash',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
    {
      id: 'tx-s1',
      title: 'Shoprite',
      amount: 15000,
      type: 'expense',
      category: 'Groceries',
      shoppingPlace: 'SUPERMARKET',
      receiptId: 'rec-s1',
      date: '2026-12-06',
      paymentMethod: 'Card',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
  ];

  const placeSummary = computeShoppingPlaceAnalytics(txs, receipts);
  assert.equal(placeSummary.marketSpend, 30000);
  assert.equal(placeSummary.supermarketSpend, 15000);
  assert.equal(placeSummary.totalExpense, 45000); // Zero double-counting!

  const allCats = computeProductCategoryAnalytics(txs, receipts, 'ALL');
  assert.equal(allCats.reduce((s, c) => s + c.amount, 0), 45000);

  const superCats = computeProductCategoryAnalytics(txs, receipts, 'SUPERMARKET');
  assert.equal(superCats.length, 2);
  assert.equal(superCats[0].category, 'Dairy and Eggs');
  assert.equal(superCats[0].amount, 9500);

  const insights = computeProductPurchaseInsights(receipts);
  assert.equal(insights.length, 4);
  assert.equal(insights.find((i) => i.productName === 'Peak milk')?.preferredPlace, 'SUPERMARKET');
});

test('non-AI offline OCR parser extracts kitchen products, supermarket/market receipts, and bank alerts', async () => {
  const { DEFAULT_CATALOGUE_PRODUCTS } = await import('../data/productCatalogue');
  const { analyzeKitchenOcrText, parseOfflineReceiptText, parseOfflineBankSlip } = await import('./offlineScanner');

  // 1. Kitchen OCR label matching
  const kitchenReport = analyzeKitchenOcrText(
    'PEAK EVAPORATED MILK 160G\nGOLDEN PENNY SEMOVITA\nARIEL WASHING POWDER',
    DEFAULT_CATALOGUE_PRODUCTS,
    [
      {
        id: 'inv-k1',
        name: 'Peak milk',
        category: 'Dairy and Eggs',
        quantity: 2,
        unit: 'tins',
        minStockLevel: 2,
        status: 'available',
        purchasePrice: 950,
        estimatedValue: 1900,
        updatedBy: 'u1',
        updatedByName: 'Ada',
        updatedAt: '2026-12-06',
      },
      {
        id: 'inv-k2',
        name: 'Fresh tomatoes',
        category: 'Vegetables',
        quantity: 0,
        unit: 'kg',
        minStockLevel: 2,
        status: 'out_of_stock',
        purchasePrice: 3000,
        estimatedValue: 0,
        updatedBy: 'u1',
        updatedByName: 'Ada',
        updatedAt: '2026-12-06',
      },
    ]
  );

  assert.equal(kitchenReport.canAnalyze, true);
  assert.ok(kitchenReport.detectedItems.some((d) => d.name.toLowerCase().includes('peak') && d.matchesInventory));
  assert.ok(kitchenReport.detectedItems.some((d) => d.name.toLowerCase().includes('ariel')));
  assert.ok(kitchenReport.suspectedMissing.some((s) => s.name === 'Fresh tomatoes'));

  // 2. Offline receipt parsing (Nigerian Supermarket)
  const receiptParsed = parseOfflineReceiptText(
    `Justrite Superstore Lagos · Receipt #JR-20261206
Date: 2026-12-06
Peak Evaporated Milk x 6 tins @ 950 = 5,700
Golden Penny Semovita x 1 bags @ 7,800 = 7,800
Ariel Detergent x 1 packs @ 4,600 = 4,600
Subtotal: 18,100
VAT (7.5%): 1,357.50
Final Total: 19,457.50
Paid by Debit Card`,
    {
      defaultDate: '2026-12-06',
      catalogProducts: DEFAULT_CATALOGUE_PRODUCTS,
      learnedMatches: [],
    }
  );

  assert.equal(receiptParsed.canAnalyze, true);
  assert.equal(receiptParsed.shoppingPlace, 'SUPERMARKET');
  assert.equal(receiptParsed.paymentMethod, 'Debit Card');
  assert.equal(receiptParsed.items.length, 3);
  assert.equal(receiptParsed.vat, 1357.5);
  assert.equal(receiptParsed.finalTotal, 19457.5);
  assert.equal(receiptParsed.items[0].category, 'Dairy and Eggs');

  // 3. Offline bank alert parsing (Credit vs Debit)
  const creditSlip = parseOfflineBankSlip(
    'Credit Alert! Amt: NGN 450,000.00 Desc: Monthly Household Salary Inflow Date: 2026-12-01',
    '2026-12-06'
  );
  assert.equal(creditSlip.canAnalyze, true);
  assert.equal(creditSlip.detectedTransactions[0].type, 'income');
  assert.equal(creditSlip.detectedTransactions[0].amount, 450000);
  assert.equal(creditSlip.detectedTransactions[0].category, 'Salary & Wages');
});

test('unit conversion and consumption deduction handle kg/g, L/ml, incompatible units, and zero clamping', async () => {
  const { normalizeUnitString, areUnitsConvertible, convertQuantity, computeConsumptionDeduction } = await import('./units');

  assert.equal(normalizeUnitString('grams'), 'g');
  assert.equal(normalizeUnitString('litres'), 'L');
  assert.equal(areUnitsConvertible('kg', 'g'), true);
  assert.equal(areUnitsConvertible('L', 'ml'), true);
  assert.equal(areUnitsConvertible('kg', 'L'), false);

  assert.equal(convertQuantity(500, 'g', 'kg'), 0.5);
  assert.equal(convertQuantity(1.5, 'L', 'ml'), 1500);
  assert.equal(convertQuantity(2, 'bottles', 'kg'), null);

  const dec1 = computeConsumptionDeduction({
    currentQuantity: 2,
    currentUnit: 'kg',
    consumedQuantity: 500,
    consumedUnit: 'g',
  });
  assert.equal(dec1.success, true);
  assert.equal(dec1.convertedConsumedInStockUnit, 0.5);
  assert.equal(dec1.remainingQuantity, 1.5);

  const decClamped = computeConsumptionDeduction({
    currentQuantity: 1,
    currentUnit: 'L',
    consumedQuantity: 1500,
    consumedUnit: 'ml',
  });
  assert.equal(decClamped.success, true);
  assert.equal(decClamped.remainingQuantity, 0);

  const decIncompatible = computeConsumptionDeduction({
    currentQuantity: 4,
    currentUnit: 'tins',
    consumedQuantity: 100,
    consumedUnit: 'g',
  });
  assert.equal(decIncompatible.success, false);
  assert.equal(decIncompatible.remainingQuantity, 4);
});

test('exact month-end budget dates, ASCII PDF currency formatting, month-over-month analytics, and insights work accurately', async () => {
  const { getMonthEndIso, formatPdfCurrency, computeMonthOverMonthComparison } = await import('./finance');

  // Exact leap & non-leap month ends
  assert.equal(getMonthEndIso('2026-02-10'), '2026-02-28');
  assert.equal(getMonthEndIso('2024-02-10'), '2024-02-29');
  assert.equal(getMonthEndIso('2026-04-01'), '2026-04-30');
  assert.equal(getMonthEndIso('2026-12-01'), '2026-12-31');

  // Budget period includes the 31st day when using getMonthEndIso
  const decBudget: Budget = {
    id: 'b-dec',
    name: 'December Groceries',
    amount: 100000,
    period: 'monthly',
    category: 'Groceries',
    startDate: '2026-12-01',
    endDate: getMonthEndIso('2026-12-01'),
    alertThresholds: [50, 75, 90, 100],
    createdBy: 'u1',
  };
  const lateTx: Transaction = {
    id: 't-late',
    title: 'New Year Eve Provisions',
    amount: 25000,
    type: 'expense',
    category: 'Groceries',
    date: '2026-12-31',
    paymentMethod: 'Debit Card',
    recordedBy: 'u1',
    recordedByName: 'Ada',
  };
  assert.equal(computeBudgetProgress(decBudget, [lateTx]).spent, 25000);

  // ASCII-safe PDF currency formatting
  assert.equal(formatPdfCurrency(54500, 'NGN'), 'NGN 54,500');
  assert.equal(formatPdfCurrency(-120.5, 'USD'), '-USD 120.50');

  // Month-over-month spending comparison & smart insights
  const now = new Date();
  const currMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const prevMonthPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const momTxs: Transaction[] = [
    {
      id: 'm-prev',
      title: 'Last Month Food',
      amount: 100000,
      type: 'expense',
      category: 'Groceries',
      date: `${prevMonthPrefix}-10`,
      paymentMethod: 'Card',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
    {
      id: 'm-curr',
      title: 'This Month Food',
      amount: 125000,
      type: 'expense',
      category: 'Groceries',
      date: `${currMonthPrefix}-05`,
      paymentMethod: 'Card',
      recordedBy: 'u1',
      recordedByName: 'Ada',
    },
  ];
  const mom = computeMonthOverMonthComparison(momTxs, now);
  assert.equal(mom.trend, 'up');
  assert.equal(mom.deltaPct, 25);

  const adminInsights = generateSmartInsights({
    inventory: [],
    shoppingList: [],
    budgets: [],
    transactions: momTxs,
    recurringPayments: [],
    savingsGoals: [
      {
        id: 'sg1',
        name: 'Solar Inverter',
        targetAmount: 200000,
        currentAmount: 160000,
        targetDate: '2027-06-30',
        contributions: [],
        createdBy: 'u1',
      },
    ],
    currency: 'NGN',
    isStaff: false,
  });
  assert.ok(adminInsights.some((i) => i.id === 'mom-spending'));
  assert.ok(adminInsights.some((i) => i.actionView === 'savings'));
});




