export type NavSection =
  | 'overview'
  | 'catalogue'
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

// LEVEL ONE: PLACE OF PURCHASE (Strictly independent from Product Categories)
export type ShoppingPlace = 'MARKET' | 'SUPERMARKET';

export const SHOPPING_PLACES: ReadonlyArray<{
  id: ShoppingPlace;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'MARKET',
    label: 'Market',
    shortLabel: 'Market',
    description: 'Traditional Nigerian markets, local foodstuff sellers, neighbourhood stalls & open markets.',
  },
  {
    id: 'SUPERMARKET',
    label: 'Supermarket',
    shortLabel: 'Supermarket',
    description: 'Supermarkets, grocery stores, modern retail chains & packaged-product retailers.',
  },
] as const;

export const MEASUREMENT_UNITS = [
  'kg',
  'g',
  'L',
  'ml',
  'pieces',
  'packs',
  'cartons',
  'bottles',
  'sachets',
  'bags',
  'dozens',
  'crates',
  'bunches',
  'rolls',
  'tins',
  'tubes',
  'tubers',
  'loaves',
  'cups',
] as const;

export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];

export type ProductCategoryGroup =
  | 'Food and Grocery'
  | 'Drinks and Snacks'
  | 'Household Products'
  | 'Personal and Family Care';

export interface ProductCategoryMeta {
  name: string;
  group: ProductCategoryGroup;
  isDefault?: boolean;
}

// LEVEL TWO: PRODUCT CATEGORIES (Comprehensive 20 Nigerian Household Categories + Legacy Aliases)
export const DEFAULT_PRODUCT_CATEGORIES: ReadonlyArray<ProductCategoryMeta> = [
  // 1-14: Food and Grocery
  { name: 'Rice and grains', group: 'Food and Grocery', isDefault: true },
  { name: 'Beans and legumes', group: 'Food and Grocery', isDefault: true },
  { name: 'Tubers and staples', group: 'Food and Grocery', isDefault: true },
  { name: 'Swallows', group: 'Food and Grocery', isDefault: true },
  { name: 'Meat and poultry', group: 'Food and Grocery', isDefault: true },
  { name: 'Fish and seafood', group: 'Food and Grocery', isDefault: true },
  { name: 'Cooking oils and fats', group: 'Food and Grocery', isDefault: true },
  { name: 'Seasonings and spices', group: 'Food and Grocery', isDefault: true },
  { name: 'Fresh vegetables', group: 'Food and Grocery', isDefault: true },
  { name: 'Fruits', group: 'Food and Grocery', isDefault: true },
  { name: 'Soup ingredients', group: 'Food and Grocery', isDefault: true },
  { name: 'Dairy products', group: 'Food and Grocery', isDefault: true },
  { name: 'Bread and bakery', group: 'Food and Grocery', isDefault: true },
  { name: 'Breakfast products', group: 'Food and Grocery', isDefault: true },
  { name: 'Canned foods', group: 'Food and Grocery', isDefault: true },
  { name: 'Condiments', group: 'Food and Grocery', isDefault: true },

  // 15-16: Drinks and Snacks
  { name: 'Beverages', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Snacks', group: 'Drinks and Snacks', isDefault: true },

  // 17-18: Household Products
  { name: 'Cleaning supplies', group: 'Household Products', isDefault: true },
  { name: 'Kitchen essentials', group: 'Household Products', isDefault: true },

  // Legacy & Alias Compatibility
  { name: 'Grains and Staples', group: 'Food and Grocery', isDefault: true },
  { name: 'Rice and Pasta', group: 'Food and Grocery', isDefault: true },
  { name: 'Beans and Legumes', group: 'Food and Grocery', isDefault: true },
  { name: 'Flour and Baking Ingredients', group: 'Food and Grocery', isDefault: true },
  { name: 'Tubers and Roots', group: 'Food and Grocery', isDefault: true },
  { name: 'Vegetables', group: 'Food and Grocery', isDefault: true },
  { name: 'Dairy and Eggs', group: 'Food and Grocery', isDefault: true },
  { name: 'Cooking Oils', group: 'Food and Grocery', isDefault: true },
  { name: 'Spices and Seasonings', group: 'Food and Grocery', isDefault: true },
  { name: 'Canned and Packaged Foods', group: 'Food and Grocery', isDefault: true },
  { name: 'Frozen Foods', group: 'Food and Grocery', isDefault: true },
  { name: 'Bottled and Sachet Water', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Soft Drinks', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Fruit Juices', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Malt Drinks', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Tea and Coffee', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Breakfast Beverages', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Biscuits and Sweets', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Cereals and Breakfast Foods', group: 'Drinks and Snacks', isDefault: true },
  { name: 'Cleaning Supplies', group: 'Household Products', isDefault: true },
  { name: 'Laundry Products', group: 'Household Products', isDefault: true },
  { name: 'Kitchen Supplies', group: 'Household Products', isDefault: true },
  { name: 'Paper Products', group: 'Household Products', isDefault: true },
  { name: 'Household Essentials', group: 'Household Products', isDefault: true },
  { name: 'Storage and Organisation', group: 'Household Products', isDefault: true },
  { name: 'Personal Care', group: 'Personal and Family Care', isDefault: true },
  { name: 'Toiletries', group: 'Personal and Family Care', isDefault: true },
  { name: 'Hair Care', group: 'Personal and Family Care', isDefault: true },
  { name: 'Oral Care', group: 'Personal and Family Care', isDefault: true },
  { name: 'Baby Products', group: 'Personal and Family Care', isDefault: true },
  { name: 'Healthcare Essentials', group: 'Personal and Family Care', isDefault: true },
] as const;

export const PRODUCT_CATEGORY_GROUPS: ReadonlyArray<ProductCategoryGroup> = [
  'Food and Grocery',
  'Drinks and Snacks',
  'Household Products',
  'Personal and Family Care',
];

export const KITCHEN_CATEGORIES = DEFAULT_PRODUCT_CATEGORIES.map((c) => c.name);

export interface CustomCategoryRecord {
  id: string;
  name: string;
  group: ProductCategoryGroup;
  createdBy: string;
  createdAt?: string;
}

export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  availablePlaces: ShoppingPlace[];
  brand?: string;
  defaultUnit: string;
  alternativeNames?: string[];
  imageUrl?: string;
  estimatedPrice?: number;
  isActive: boolean;
  isCustom?: boolean;
  createdBy?: string;
  updatedAt?: string;
}

export interface LearnedProductMatch {
  id: string;
  rawText: string;
  normalizedText: string;
  productId?: string;
  productName: string;
  category: string;
  shoppingPlace?: ShoppingPlace;
  unit?: string;
  useCount: number;
  updatedAt?: string;
}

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

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Food & Dining',
  'Kitchen Supplies',
  'Cleaning & Laundry',
  'Personal & Family Care',
  'Utilities',
  'Transportation',
  'Education',
  'Healthcare',
  'Maintenance',
  'Household Shopping',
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
  productId?: string;
  name: string;
  brand?: string;
  category: string;
  availablePlaces?: ShoppingPlace[];
  preferredPlace?: ShoppingPlace;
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
  lastChangeReason?: string;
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
  productId?: string;
  name: string;
  brand?: string;
  category: string;
  shoppingPlace: ShoppingPlace;
  imageUrl?: string;
  requiredQuantity: number;
  unit: string;
  estimatedPrice: number;
  actualPrice?: number;
  priority: ShoppingPriority;
  status: ShoppingStatus;
  addedBy: string;
  addedByName: string;
  source: 'scanner' | 'inventory' | 'manual' | 'catalogue';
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
  shoppingPlace?: ShoppingPlace;
  receiptId?: string;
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

export type ReceiptDocumentKind =
  | 'market_receipt'
  | 'supermarket_receipt'
  | 'general_expense'
  | 'income_receipt'
  | 'invoice'
  | 'bank_transfer'
  | 'other';

export interface ReceiptLineItem {
  id: string;
  originalDescription: string;
  productId?: string;
  productName: string;
  brand?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  category: string;
  shoppingPlace?: ShoppingPlace;
  confidence: 'high' | 'medium' | 'low';
  confidenceScore?: number;
  syncToInventory?: boolean;
}

export interface ReceiptRecord {
  id: string;
  merchant: string;
  receiptDate: string;
  receiptTime?: string;
  receiptNumber?: string;
  transactionReference?: string;
  documentKind: ReceiptDocumentKind;
  transactionType: 'income' | 'expense';
  shoppingPlace?: ShoppingPlace;
  currency: CurrencyCode;
  paymentMethod: string;
  subtotal: number;
  discounts: number;
  tax: number;
  vat: number;
  deliveryCharges: number;
  serviceCharges: number;
  totalAmount: number;
  calculatedItemsTotal: number;
  reconciliationDelta: number;
  rawExtractedText?: string;
  imageHashes: string[];
  pageAssetIds: string[];
  linkedTransactionId?: string;
  items: ReceiptLineItem[];
  notes?: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ReceiptImageAsset {
  id: string;
  receiptId: string;
  pageIndex: number;
  mimeType: string;
  dataUrl: string;
  sha256: string;
  createdBy: string;
  createdAt: string;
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
