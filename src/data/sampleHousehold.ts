import {
  DEFAULT_PERMISSIONS_BY_ROLE,
  type ActivityLog,
  type Budget,
  type Household,
  type HouseholdInvite,
  type HouseholdMember,
  type HouseholdNotification,
  type InventoryHistoryEntry,
  type InventoryItem,
  type RecurringPayment,
  type SavingsGoal,
  type ScanSession,
  type ShoppingListItem,
  type Transaction,
} from '../types/homebase';
import { mapCategoryToDefaultImage } from '../utils/inventory';

export interface HouseholdDataset {
  household: Household;
  members: HouseholdMember[];
  invites?: HouseholdInvite[];
  inventory: InventoryItem[];
  inventoryHistory: InventoryHistoryEntry[];
  scans: ScanSession[];
  shoppingList: ShoppingListItem[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringPayments: RecurringPayment[];
  savingsGoals: SavingsGoal[];
  notifications: HouseholdNotification[];
  activityLogs: ActivityLog[];
}

export function createStarterKitchenItems(actorUid: string, actorName: string): InventoryItem[] {
  const today = new Date().toISOString().slice(0, 10);
  const inFiveDays = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const inNinetyDays = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

  return [
    {
      id: 'inv-rice',
      name: 'Royal Stallion Basmati Rice',
      category: 'Rice and grains',
      quantity: 2,
      unit: 'bags (5kg)',
      minStockLevel: 1,
      purchasePrice: 18500,
      estimatedValue: 37000,
      purchaseDate: today,
      expiryDate: inNinetyDays,
      status: 'available',
      imageUrl: mapCategoryToDefaultImage('Rice and grains'),
      notes: 'Main pantry shelf, sealed dispenser jar.',
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'inv-oil',
      name: 'Devon King’s Vegetable Oil',
      category: 'Cooking oils',
      quantity: 1,
      unit: 'bottle (3L)',
      minStockLevel: 1,
      purchasePrice: 11200,
      estimatedValue: 11200,
      purchaseDate: today,
      expiryDate: inNinetyDays,
      status: 'running_low',
      imageUrl: mapCategoryToDefaultImage('Cooking oils'),
      notes: 'Used daily; reorder when at 1 bottle.',
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'inv-tomatoes',
      name: 'Fresh Roma Tomatoes',
      category: 'Vegetables',
      quantity: 1,
      unit: 'basket',
      minStockLevel: 1,
      purchasePrice: 4800,
      estimatedValue: 4800,
      purchaseDate: today,
      expiryDate: inFiveDays,
      status: 'expiring_soon',
      imageUrl: mapCategoryToDefaultImage('Vegetables'),
      notes: 'Use for weekend stew batch.',
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'inv-milk',
      name: 'Peak Evaporated Milk',
      category: 'Dairy products',
      quantity: 0,
      unit: 'tins',
      minStockLevel: 4,
      purchasePrice: 850,
      estimatedValue: 0,
      purchaseDate: today,
      status: 'out_of_stock',
      imageUrl: mapCategoryToDefaultImage('Dairy products'),
      notes: 'Confirmed finished during morning breakfast.',
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'inv-spices',
      name: 'Smoked Paprika & Thyme Pack',
      category: 'Seasonings and spices',
      quantity: 3,
      unit: 'jars',
      minStockLevel: 1,
      purchasePrice: 2400,
      estimatedValue: 7200,
      purchaseDate: today,
      expiryDate: inNinetyDays,
      status: 'available',
      imageUrl: mapCategoryToDefaultImage('Seasonings and spices'),
      notes: 'Top spice rack.',
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'inv-bread',
      name: 'Artisan Whole Wheat Loaf',
      category: 'Bread and bakery',
      quantity: 2,
      unit: 'loaves',
      minStockLevel: 1,
      purchasePrice: 2200,
      estimatedValue: 4400,
      purchaseDate: today,
      expiryDate: inFiveDays,
      status: 'expiring_soon',
      imageUrl: mapCategoryToDefaultImage('Bread and bakery'),
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    },
  ];
}

export function createPreviewHouseholdDataset(): HouseholdDataset {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthEnd = `${today.slice(0, 7)}-28`;
  const adminUid = 'preview-admin-1';
  const memberUid = 'preview-member-2';
  const staffUid = 'preview-staff-3';

  const household: Household = {
    id: 'preview-household-lagos',
    name: 'Adeyemi Family Home',
    currency: 'NGN',
    dateFormat: 'DD/MM/YYYY',
    language: 'English (Nigeria)',
    theme: 'light',
    accentColor: 'moss',
    ownerId: adminUid,
    budgetAlertThresholds: [50, 75, 90, 100],
    createdAt: now.toISOString(),
  };

  const members: HouseholdMember[] = [
    {
      id: adminUid,
      uid: adminUid,
      email: 'tunde.adeyemi@example.com',
      displayName: 'Tunde Adeyemi',
      role: 'admin',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.admin,
      status: 'active',
      createdAt: now.toISOString(),
    },
    {
      id: memberUid,
      uid: memberUid,
      email: 'amara.adeyemi@example.com',
      displayName: 'Amara Adeyemi',
      role: 'member',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.member,
      status: 'active',
      invitedBy: adminUid,
      createdAt: now.toISOString(),
    },
    {
      id: staffUid,
      uid: staffUid,
      email: 'grace.staff@example.com',
      displayName: 'Grace Okafor',
      role: 'staff',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.staff,
      status: 'active',
      invitedBy: adminUid,
      createdAt: now.toISOString(),
    },
  ];

  const inventory = createStarterKitchenItems(adminUid, 'Tunde Adeyemi');

  const shoppingList: ShoppingListItem[] = [
    {
      id: 'shop-1',
      name: 'Peak Evaporated Milk',
      category: 'Dairy products',
      imageUrl: mapCategoryToDefaultImage('Dairy products'),
      requiredQuantity: 6,
      unit: 'tins',
      estimatedPrice: 850,
      priority: 'urgent',
      status: 'pending',
      addedBy: staffUid,
      addedByName: 'Grace Okafor',
      source: 'scanner',
      inventoryItemId: 'inv-milk',
      notes: 'Breakfast shelf empty',
      createdAt: now.toISOString(),
    },
    {
      id: 'shop-2',
      name: 'Devon King’s Vegetable Oil',
      category: 'Cooking oils',
      imageUrl: mapCategoryToDefaultImage('Cooking oils'),
      requiredQuantity: 1,
      unit: 'bottle (3L)',
      estimatedPrice: 11200,
      priority: 'high',
      status: 'pending',
      addedBy: memberUid,
      addedByName: 'Amara Adeyemi',
      source: 'inventory',
      inventoryItemId: 'inv-oil',
      notes: 'Running low (1 left)',
      createdAt: now.toISOString(),
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx-1',
      title: 'Monthly Household Income',
      amount: 650000,
      type: 'income',
      category: 'Salary & Wages',
      date: monthStart,
      paymentMethod: 'Bank Transfer',
      description: 'Primary household monthly allocation',
      recordedBy: adminUid,
      recordedByName: 'Tunde Adeyemi',
      createdAt: now.toISOString(),
    },
    {
      id: 'tx-2',
      title: 'Mile 12 Bulk Market Run',
      amount: 54500,
      type: 'expense',
      category: 'Groceries',
      date: today,
      paymentMethod: 'Debit Card',
      description: 'Rice, fresh tomatoes, onions, and seasoning stock',
      recordedBy: memberUid,
      recordedByName: 'Amara Adeyemi',
      createdAt: now.toISOString(),
    },
    {
      id: 'tx-3',
      title: 'Cooking Oil & Pantry Restock',
      amount: 24500,
      type: 'expense',
      category: 'Groceries',
      date: today,
      paymentMethod: 'Bank Transfer',
      description: 'Supermarket grocery refill',
      recordedBy: adminUid,
      recordedByName: 'Tunde Adeyemi',
      createdAt: now.toISOString(),
    },
    {
      id: 'tx-4',
      title: 'EKEDC Prepaid Electricity Token',
      amount: 32000,
      type: 'expense',
      category: 'Utilities',
      date: today,
      paymentMethod: 'Bank Transfer',
      description: 'Monthly meter recharge',
      recordedBy: adminUid,
      recordedByName: 'Tunde Adeyemi',
      createdAt: now.toISOString(),
    },
    {
      id: 'tx-5',
      title: 'Dishwash & Kitchen Surface Care',
      amount: 11800,
      type: 'expense',
      category: 'Cleaning supplies',
      date: today,
      paymentMethod: 'Cash',
      description: 'Kitchen hygiene supplies',
      recordedBy: memberUid,
      recordedByName: 'Amara Adeyemi',
      createdAt: now.toISOString(),
    },
  ];

  const budgets: Budget[] = [
    {
      id: 'bud-groceries',
      name: 'Monthly Grocery Budget',
      amount: 100000,
      period: 'monthly',
      category: 'Groceries',
      startDate: monthStart,
      endDate: monthEnd,
      alertThresholds: [50, 75, 90, 100],
      createdBy: adminUid,
    },
    {
      id: 'bud-utilities',
      name: 'Utilities & Power',
      amount: 60000,
      period: 'monthly',
      category: 'Utilities',
      startDate: monthStart,
      endDate: monthEnd,
      alertThresholds: [50, 75, 90, 100],
      createdBy: adminUid,
    },
    {
      id: 'bud-cleaning',
      name: 'Household & Kitchen Supplies',
      amount: 35000,
      period: 'monthly',
      category: 'Household supplies',
      startDate: monthStart,
      endDate: monthEnd,
      alertThresholds: [50, 75, 90, 100],
      createdBy: adminUid,
    },
  ];

  const recurringPayments: RecurringPayment[] = [
    {
      id: 'rec-power',
      title: 'EKEDC Electricity Token',
      amount: 32000,
      type: 'expense',
      category: 'Utilities',
      frequency: 'monthly',
      nextDueDate: monthEnd,
      paymentMethod: 'Bank Transfer',
      isActive: true,
      createdBy: adminUid,
    },
    {
      id: 'rec-fiber',
      title: 'Home Fiber Internet',
      amount: 21500,
      type: 'expense',
      category: 'Utilities',
      frequency: 'monthly',
      nextDueDate: monthEnd,
      paymentMethod: 'Auto Debit',
      isActive: true,
      createdBy: adminUid,
    },
  ];

  const savingsGoals: SavingsGoal[] = [
    {
      id: 'goal-emergency',
      name: 'Emergency Household Reserve',
      targetAmount: 500000,
      currentAmount: 275000,
      targetDate: '2027-06-30',
      description: 'Three months of essential family food and utility cushion.',
      contributions: [
        {
          id: 'c-1',
          amount: 150000,
          type: 'deposit',
          memberName: 'Tunde Adeyemi',
          date: monthStart,
          note: 'Initial family reserve',
        },
        {
          id: 'c-2',
          amount: 125000,
          type: 'deposit',
          memberName: 'Amara Adeyemi',
          date: today,
          note: 'Monthly transfer',
        },
      ],
      createdBy: adminUid,
    },
    {
      id: 'goal-appliance',
      name: 'Commercial Blender & Kitchen Upgrade',
      targetAmount: 180000,
      currentAmount: 95000,
      targetDate: '2027-02-28',
      description: 'Heavy-duty blender for meal prep and spice grinding.',
      contributions: [
        {
          id: 'c-3',
          amount: 95000,
          type: 'deposit',
          memberName: 'Tunde Adeyemi',
          date: today,
          note: 'First milestone deposit',
        },
      ],
      createdBy: adminUid,
    },
  ];

  const scans: ScanSession[] = [
    {
      id: 'scan-1',
      scannedBy: staffUid,
      scannedByName: 'Grace Okafor',
      scannedByRole: 'staff',
      mode: 'upload',
      summary: 'Pantry breakfast shelf checked. Rice and spices clearly stocked; Peak Evaporated Milk shelf slot empty.',
      detectedItems: [
        { name: 'Royal Stallion Basmati Rice', category: 'Rice and grains', confidence: 96, matchesInventory: true },
        { name: 'Smoked Paprika & Thyme Pack', category: 'Seasonings and spices', confidence: 91, matchesInventory: true },
      ],
      partiallyHidden: [
        { name: 'Unlabeled Ceramic Jar', confidence: 58, note: 'Behind flour tin — confirm contents manually if needed.' },
      ],
      uncertainItems: [],
      suspectedMissing: [
        {
          name: 'Peak Evaporated Milk',
          category: 'Dairy products',
          confidence: 88,
          reason: 'Breakfast tin rack is empty.',
          estimatedPrice: 850,
        },
      ],
      confirmedMissing: ['Peak Evaporated Milk'],
      status: 'confirmed',
      createdAt: now.toISOString(),
    },
  ];

  const inventoryHistory: InventoryHistoryEntry[] = [
    {
      id: 'ih-1',
      productId: 'inv-milk',
      productName: 'Peak Evaporated Milk',
      action: 'marked_missing',
      delta: -4,
      previousQty: 4,
      newQty: 0,
      performedBy: staffUid,
      performedByName: 'Grace Okafor',
      notes: 'Confirmed out of stock via AI Kitchen Scanner',
      createdAt: now.toISOString(),
    },
    {
      id: 'ih-2',
      productId: 'inv-rice',
      productName: 'Royal Stallion Basmati Rice',
      action: 'restocked',
      delta: 2,
      previousQty: 0,
      newQty: 2,
      performedBy: adminUid,
      performedByName: 'Tunde Adeyemi',
      notes: 'Mile 12 bulk market run',
      createdAt: now.toISOString(),
    },
  ];

  const notifications: HouseholdNotification[] = [
    {
      id: 'notif-1',
      title: 'Grocery Budget at 79%',
      message: 'Your Monthly Grocery Budget has used ₦79,000 of ₦100,000 (₦21,000 remaining).',
      type: 'budget',
      targetRole: 'non_staff',
      readBy: [],
      actionView: 'budget',
      createdAt: now.toISOString(),
    },
    {
      id: 'notif-2',
      title: 'Cooking Oil Running Low',
      message: 'Devon King’s Vegetable Oil is down to 1 bottle (3L). Added to your attention list.',
      type: 'low_stock',
      targetRole: 'all',
      readBy: [],
      actionView: 'inventory',
      createdAt: now.toISOString(),
    },
    {
      id: 'notif-3',
      title: 'Fresh Tomatoes Expiring Soon',
      message: 'Fresh Roma Tomatoes expire within 5 days.',
      type: 'expiry',
      targetRole: 'all',
      readBy: [],
      actionView: 'inventory',
      createdAt: now.toISOString(),
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: 'act-1',
      actorUid: staffUid,
      actorName: 'Grace Okafor',
      actorRole: 'staff',
      action: 'Confirmed missing item',
      category: 'scanner',
      summary: 'Scanned breakfast shelf and added Peak Evaporated Milk to the shopping list.',
      isFinancial: false,
      createdAt: now.toISOString(),
    },
    {
      id: 'act-2',
      actorUid: memberUid,
      actorName: 'Amara Adeyemi',
      actorRole: 'member',
      action: 'Recorded expense',
      category: 'finance',
      summary: 'Logged ₦54,500 for Mile 12 Bulk Market Run under Groceries.',
      isFinancial: true,
      createdAt: now.toISOString(),
    },
  ];

  return {
    household,
    members,
    invites: [],
    inventory,
    inventoryHistory,
    scans,
    shoppingList,
    transactions,
    budgets,
    recurringPayments,
    savingsGoals,
    notifications,
    activityLogs,
  };
}
