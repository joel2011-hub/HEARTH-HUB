export type NavSection =
  | 'overview'
  | 'inventory'
  | 'scanner'
  | 'shopping'
  | 'budget'
  | 'transactions'
  | 'reports'
  | 'savings'
  | 'notifications'
  | 'family'
  | 'settings';

export type UserRole = 'admin' | 'member' | 'staff';

export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR';
export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type ThemeMode = 'light' | 'dark';
export type AccentColor = 'moss' | 'slate' | 'ochre' | 'plum';

export interface MemberPermissions {
  viewInventory: boolean;
  editInventory: boolean;
  useScanner: boolean;
  manageShopping: boolean;
  recordExpenses: boolean;
  viewBudgets: boolean;
  manageSavings: boolean;
}

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<UserRole, MemberPermissions> = {
  admin: {
    viewInventory: true,
    editInventory: true,
    useScanner: true,
    manageShopping: true,
    recordExpenses: true,
    viewBudgets: true,
    manageSavings: true,
  },
  member: {
    viewInventory: true,
    editInventory: true,
    useScanner: true,
    manageShopping: true,
    recordExpenses: true,
    viewBudgets: true,
    manageSavings: false,
  },
  staff: {
    viewInventory: false,
    editInventory: false,
    useScanner: true,
    manageShopping: false,
    recordExpenses: false,
    viewBudgets: false,
    manageSavings: false,
  },
};

export interface Household {
  id: string;
  name: string;
  currency: CurrencyCode;
  dateFormat: DateFormatOption;
  language: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  ownerId: string;
  budgetAlertThresholds: number[];
  createdAt?: string;
}

export interface HouseholdMember {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  permissions: MemberPermissions;
  status: 'active' | 'invited' | 'suspended';
  invitedBy?: string;
  createdAt?: string;
}

export interface HouseholdInvite {
  id: string;
  householdId: string;
  householdName: string;
  email: string;
  displayName?: string;
  role: 'member' | 'staff';
  permissions: MemberPermissions;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  createdAt?: string;
}

export const KITCHEN_CATEGORIES = [
  'Rice and grains',
  'Pasta and noodles',
  'Cooking oils',
  'Seasonings and spices',
  'Canned foods',
  'Beverages',
  'Dairy products',
  'Bread and bakery',
  'Fruits',
  'Vegetables',
  'Meat and fish',
  'Snacks',
  'Breakfast products',
  'Cleaning supplies',
  'Kitchen essentials',
  'Other kitchen supplies',
] as const;

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Food',
  'Kitchen supplies',
  'Cleaning supplies',
  'Utilities',
  'Transportation',
  'Education',
  'Healthcare',
  'Maintenance',
  'Household shopping',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary & Wages',
  'Business Revenue',
  'Household Allowance',
  'Investments & Dividends',
  'Freelance & Consulting',
  'Other Income',
] as const;

export type InventoryStatus =
  | 'available'
  | 'running_low'
  | 'out_of_stock'
  | 'expiring_soon'
  | 'expired';

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minStockLevel: number;
  purchasePrice: number;
  estimatedValue: number;
  purchaseDate?: string;
  expiryDate?: string;
  status: InventoryStatus;
  imageUrl?: string;
  barcode?: string;
  notes?: string;
  updatedBy: string;
  updatedByName?: string;
  updatedAt?: string;
}

export interface InventoryHistoryEntry {
  id: string;
  productId: string;
  productName: string;
  action: 'added' | 'removed' | 'quantity_changed' | 'marked_missing' | 'restocked' | 'edited';
  delta?: number;
  previousQty?: number;
  newQty?: number;
  performedBy: string;
  performedByName: string;
  notes?: string;
  createdAt: string;
}

export interface ScanDetectedItem {
  name: string;
  category: string;
  confidence: number;
  matchesInventory: boolean;
  note?: string;
}

export interface ScanPartialItem {
  name: string;
  confidence: number;
  note?: string;
}

export interface ScanUncertainItem {
  name: string;
  category: string;
  confidence: number;
  reason: string;
}

export interface ScanSuspectedMissing {
  name: string;
  category: string;
  confidence: number;
  reason: string;
  estimatedPrice?: number;
}

export interface ScanSession {
  id: string;
  scannedBy: string;
  scannedByName: string;
  scannedByRole: UserRole;
  mode: 'camera' | 'upload' | 'barcode' | 'manual';
  summary: string;
  detectedItems: ScanDetectedItem[];
  partiallyHidden: ScanPartialItem[];
  uncertainItems: ScanUncertainItem[];
  suspectedMissing: ScanSuspectedMissing[];
  confirmedMissing: string[];
  status: 'pending_confirmation' | 'confirmed' | 'manual_fallback';
  createdAt: string;
}

export type ShoppingPriority = 'urgent' | 'high' | 'normal';
export type ShoppingStatus = 'pending' | 'purchased' | 'unavailable';

export interface ShoppingListItem {
  id: string;
  name: string;
  category: string;
  imageUrl?: string;
  requiredQuantity: number;
  unit: string;
  estimatedPrice: number;
  actualPrice?: number;
  priority: ShoppingPriority;
  status: ShoppingStatus;
  addedBy: string;
  addedByName: string;
  source: 'scanner' | 'inventory' | 'manual';
  inventoryItemId?: string;
  notes?: string;
  purchasedBy?: string;
  purchasedAt?: string;
  createdAt: string;
}

export interface TransactionAudit {
  editedBy: string;
  editedByName: string;
  editedAt: string;
  summary: string;
}

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  paymentMethod: string;
  description?: string;
  receiptRef?: string;
  relatedShoppingItemId?: string;
  recordedBy: string;
  recordedByName: string;
  auditTrail?: TransactionAudit[];
  createdAt?: string;
}

export interface Budget {
  id: string;
  name: string;
  amount: number;
  period: 'daily' | 'weekly' | 'monthly' | 'custom';
  category: string;
  startDate: string;
  endDate: string;
  alertThresholds: number[];
  createdBy: string;
}

export interface RecurringPayment {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  nextDueDate: string;
  lastGeneratedPeriod?: string;
  paymentMethod?: string;
  isActive: boolean;
  createdBy: string;
}

export interface SavingsContribution {
  id: string;
  amount: number;
  type: 'deposit' | 'withdrawal';
  memberName: string;
  date: string;
  note?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  description?: string;
  contributions: SavingsContribution[];
  createdBy: string;
}

export interface HouseholdNotification {
  id: string;
  title: string;
  message: string;
  type: 'low_stock' | 'missing' | 'expiry' | 'budget' | 'recurring' | 'savings' | 'activity';
  targetRole: 'all' | 'non_staff' | 'admin';
  readBy: string[];
  actionView?: NavSection;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  category: 'inventory' | 'scanner' | 'shopping' | 'finance' | 'family' | 'settings';
  summary: string;
  isFinancial: boolean;
  createdAt: string;
}

export interface DashboardWidgetConfig {
  inventoryOverview: boolean;
  financialOverview: boolean;
  shoppingOverview: boolean;
  smartInsights: boolean;
  recentActivity: boolean;
}
