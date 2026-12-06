import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  acceptHouseholdInvite,
  addActivityLogCloud,
  addCustomCategoryCloud,
  addInventoryHistoryCloud,
  addNotificationCloud,
  bulkDeleteShoppingItemsCloud,
  bulkUpdateShoppingPlaceCloud,
  checkPendingInvites,
  completeShoppingPurchaseCloud,
  createHouseholdCloud,
  createInviteAndMemberCloud,
  deleteBudgetCloud,
  deleteCustomCategoryCloud,
  deleteInventoryCloud,
  deleteReceiptBundleCloud,
  deleteShoppingItemCloud,
  deleteTransactionCloud,
  ensureUserProfile,
  fetchInviteByIdCloud,
  fetchReceiptAssetsCloud,
  makeSafeId,
  markNotificationReadCloud,
  removeMemberCloud,
  replaceReceiptAssetCloud,
  revokeInviteCloud,
  sanitizeMemberPermissions,
  saveReceiptBundleCloud,
  saveScanSessionCloud,
  updateHouseholdCloud,
  updateInviteCloud,
  updateMemberRoleCloud,
  upsertBudgetCloud,
  upsertCatalogProductCloud,
  upsertInventoryCloud,
  upsertLearnedMatchCloud,
  upsertRecurringCloud,
  upsertSavingsGoalCloud,
  upsertShoppingItemCloud,
  upsertTransactionCloud,
} from '../lib/firestoreService';
import { createPreviewHouseholdDataset, createStarterKitchenItems, type HouseholdDataset } from '../data/sampleHousehold';
import {
  DEFAULT_PERMISSIONS_BY_ROLE,
  MEASUREMENT_UNITS,
  type ActivityLog,
  type Budget,
  type CatalogProduct,
  type CustomCategoryRecord,
  type DashboardWidgetConfig,
  type Household,
  type HouseholdInvite,
  type HouseholdMember,
  type HouseholdNotification,
  type InventoryHistoryEntry,
  type InventoryItem,
  type LearnedProductMatch,
  type MemberPermissions,
  type NavSection,
  type ProductCategoryGroup,
  type ProductCategoryMeta,
  type ReceiptImageAsset,
  type ReceiptRecord,
  type RecurringPayment,
  type SavingsGoal,
  type ScanSession,
  type ShoppingListItem,
  type ShoppingPlace,
  type Transaction,
  type UserRole,
} from '../types/homebase';
import {
  mergeCatalogueProducts,
  mergeProductCategories,
  normalizeProductToken,
  validateNewCategoryName,
} from '../utils/catalogue';
import { computeBudgetProgress, computeNextDueDate, formatCurrency, getMonthEndIso } from '../utils/finance';
import { deduplicateHouseholdMembers, findLinkedInviteIds } from '../utils/family';
import { computeInventoryStatus, findDuplicateShoppingItem, mapCategoryToDefaultImage } from '../utils/inventory';
import { computeConsumptionDeduction } from '../utils/units';

const PREVIEW_STORAGE_KEY = 'homebase_preview_workspace_v1';
const PREVIEW_ASSETS_STORAGE_KEY = 'homebase_preview_receipt_assets_v1';
const PREVIEW_ACTIVE_SESSION_KEY = 'homebase_preview_active_v1';
const WIDGETS_STORAGE_KEY = 'homebase_widgets_v1';

interface ToastMessage {
  id: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  text: string;
}

interface HomeBaseContextValue {
  mode: 'loading' | 'welcome' | 'onboarding' | 'app';
  isCloudMode: boolean;
  authUser: User | null;
  pendingInvites: HouseholdInvite[];
  household: Household | null;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  invites: HouseholdInvite[];
  inventory: InventoryItem[];
  inventoryHistory: InventoryHistoryEntry[];
  scans: ScanSession[];
  shoppingList: ShoppingListItem[];
  transactions: Transaction[];
  receipts: ReceiptRecord[];
  catalogProducts: CatalogProduct[];
  customCategories: CustomCategoryRecord[];
  productCategories: ProductCategoryMeta[];
  learnedMatches: LearnedProductMatch[];
  budgets: Budget[];
  recurringPayments: RecurringPayment[];
  savingsGoals: SavingsGoal[];
  notifications: HouseholdNotification[];
  activityLogs: ActivityLog[];
  activeView: NavSection;
  setActiveView: (view: NavSection) => void;
  widgets: DashboardWidgetConfig;
  updateWidgets: (next: DashboardWidgetConfig) => void;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  // Auth & Workspace actions
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  enterPreviewMode: () => void;
  switchPreviewMember: (memberId: string) => void;
  completeOnboarding: (payload: {
    householdName: string;
    loadStarterInventory: boolean;
    groceryBudgetAmount: number;
    invites: Array<{ email: string; displayName: string; role: 'member' | 'staff' }>;
  }) => Promise<void>;
  acceptInvite: (invite: HouseholdInvite) => Promise<void>;
  joinHouseholdByCode: (codeOrLink: string) => Promise<void>;
  refreshPendingInvites: () => Promise<void>;
  // Permissions helper
  can: (perm: keyof MemberPermissions) => boolean;
  isStaff: boolean;
  isAdmin: boolean;
  // Domain actions
  saveInventoryItem: (
    item: Omit<InventoryItem, 'id' | 'status' | 'updatedBy' | 'updatedByName' | 'updatedAt'> & { id?: string }
  ) => Promise<void>;
  adjustInventoryQuantity: (itemId: string, delta: number, notes?: string, reason?: string) => Promise<void>;
  recordInventoryConsumption: (params: {
    itemId: string;
    consumedQuantity: number;
    consumedUnit: string;
    notes?: string;
  }) => Promise<{ success: boolean; error?: string; remainingQuantity?: number }>;
  markInventoryUnavailable: (itemId: string, reason?: string) => Promise<void>;
  deleteInventoryItem: (itemId: string) => Promise<void>;
  recordScanSession: (
    scan: Omit<ScanSession, 'id' | 'scannedBy' | 'scannedByName' | 'scannedByRole' | 'createdAt'>
  ) => Promise<ScanSession>;
  confirmMissingFromScan: (
    scanId: string,
    items: Array<{ name: string; category: string; estimatedPrice?: number; unit?: string }>
  ) => Promise<void>;
  addShoppingItem: (item: {
    productId?: string;
    name: string;
    brand?: string;
    category: string;
    shoppingPlace?: ShoppingPlace;
    requiredQuantity: number;
    unit: string;
    estimatedPrice: number;
    priority: 'urgent' | 'high' | 'normal';
    source?: 'scanner' | 'inventory' | 'manual' | 'catalogue';
    inventoryItemId?: string;
    notes?: string;
  }) => Promise<void>;
  updateShoppingItem: (item: ShoppingListItem) => Promise<void>;
  moveShoppingItemPlace: (itemId: string, nextPlace: ShoppingPlace) => Promise<void>;
  bulkMoveShoppingPlace: (itemIds: string[], nextPlace: ShoppingPlace) => Promise<void>;
  bulkCompleteShoppingPurchase: (params: {
    itemIds: string[];
    paymentMethod: string;
    shoppingPlace?: ShoppingPlace;
    totalOverride?: number;
    notes?: string;
  }) => Promise<void>;
  bulkRemoveShoppingItems: (itemIds: string[]) => Promise<void>;
  clearCompletedShopping: () => Promise<void>;
  removeShoppingItem: (itemId: string) => Promise<void>;
  completeShoppingPurchase: (params: {
    itemId: string;
    actualQuantity: number;
    actualPrice: number;
    paymentMethod: string;
    shoppingPlace?: ShoppingPlace;
    notes?: string;
  }) => Promise<void>;
  saveTransaction: (tx: Omit<Transaction, 'id' | 'recordedBy' | 'recordedByName'> & { id?: string }) => Promise<void>;
  removeTransaction: (txId: string) => Promise<void>;
  saveScannedReceipt: (params: {
    receipt: Omit<ReceiptRecord, 'id' | 'recordedBy' | 'recordedByName' | 'createdAt' | 'pageAssetIds' | 'linkedTransactionId'>;
    pages?: Array<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataUrl: string; sha256: string }>;
    restockToInventory: boolean;
  }) => Promise<ReceiptRecord | null>;
  updateReceiptRecord: (receipt: ReceiptRecord) => Promise<void>;
  deleteReceiptRecord: (receiptId: string) => Promise<void>;
  loadReceiptAssets: (receipt: ReceiptRecord) => Promise<ReceiptImageAsset[]>;
  replaceReceiptAsset: (
    receiptId: string,
    assetId: string | null,
    file: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataUrl: string; sha256: string }
  ) => Promise<void>;
  addCustomCategory: (name: string, group: ProductCategoryGroup) => Promise<boolean>;
  removeCustomCategory: (categoryId: string) => Promise<void>;
  saveCatalogProduct: (
    product: Omit<CatalogProduct, 'id' | 'createdBy' | 'updatedAt'> & { id?: string }
  ) => Promise<CatalogProduct | null>;
  toggleCatalogProductActive: (productId: string, nextActive: boolean) => Promise<void>;
  saveBudget: (budget: Omit<Budget, 'id' | 'createdBy'> & { id?: string }) => Promise<void>;
  removeBudget: (budgetId: string) => Promise<void>;
  saveRecurringPayment: (rec: Omit<RecurringPayment, 'id' | 'createdBy'> & { id?: string }) => Promise<void>;
  logRecurringOccurrence: (recurringId: string) => Promise<void>;
  saveSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'createdBy' | 'contributions'> & { id?: string }) => Promise<void>;
  recordSavingsMovement: (goalId: string, amount: number, type: 'deposit' | 'withdrawal', note?: string) => Promise<void>;
  inviteHouseholdUser: (payload: {
    email: string;
    displayName: string;
    role: 'member' | 'staff';
    permissions?: MemberPermissions;
  }) => Promise<HouseholdInvite | null>;
  updateMemberAccess: (
    memberId: string,
    role: UserRole,
    permissions: MemberPermissions,
    status: 'active' | 'invited' | 'suspended'
  ) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  revokeInvite: (inviteId: string) => Promise<void>;
  updateHouseholdSettings: (
    updates: Partial<Pick<Household, 'name' | 'currency' | 'dateFormat' | 'language' | 'theme' | 'accentColor' | 'budgetAlertThresholds'>>
  ) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  // Low-stock prompt queue
  lowStockPromptItem: InventoryItem | null;
  dismissLowStockPrompt: () => void;
}

const HomeBaseContext = createContext<HomeBaseContextValue | null>(null);

const DEFAULT_WIDGETS: DashboardWidgetConfig = {
  inventoryOverview: true,
  financialOverview: true,
  shoppingOverview: true,
  smartInsights: true,
  recentActivity: true,
};

function serializeTimestamp(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function extractReadableError(err: unknown, fallback = 'Something went wrong.'): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string; path?: string };
    if (parsed?.error) {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return `Permission check failed (${parsed.path || 'workspace'}). Please sign out and sign back in, or check your account verification.`;
      }
      return parsed.error;
    }
  } catch {
    // Plain Error message
  }
  return err.message || fallback;
}

const INVITE_CODE_SESSION_KEY = 'homebase_pending_invite_code';

export function parseInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('?invite=')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://homebase.local/${trimmed.replace(/^\/+/, '')}`);
      const q = url.searchParams.get('invite');
      if (q) return q.trim();
    }
  } catch {
    // Fall back to direct string parsing
  }
  return trimmed;
}

export const HomeBaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [previewData, setPreviewData] = useState<HouseholdDataset | null>(null);
  const [previewMemberId, setPreviewMemberId] = useState<string>('preview-admin-1');

  const [cloudHouseholdId, setCloudHouseholdId] = useState<string | null>(null);
  const [cloudHousehold, setCloudHousehold] = useState<Household | null>(null);
  const [cloudMembers, setCloudMembers] = useState<HouseholdMember[]>([]);
  const [cloudInvites, setCloudInvites] = useState<HouseholdInvite[]>([]);
  const [pendingInvites, setPendingInvites] = useState<HouseholdInvite[]>([]);
  const [cloudInventory, setCloudInventory] = useState<InventoryItem[]>([]);
  const [cloudInvHistory, setCloudInvHistory] = useState<InventoryHistoryEntry[]>([]);
  const [cloudScans, setCloudScans] = useState<ScanSession[]>([]);
  const [cloudShopping, setCloudShopping] = useState<ShoppingListItem[]>([]);
  const [cloudTransactions, setCloudTransactions] = useState<Transaction[]>([]);
  const [cloudReceipts, setCloudReceipts] = useState<ReceiptRecord[]>([]);
  const [cloudCatalogProducts, setCloudCatalogProducts] = useState<CatalogProduct[]>([]);
  const [cloudCustomCategories, setCloudCustomCategories] = useState<CustomCategoryRecord[]>([]);
  const [cloudLearnedMatches, setCloudLearnedMatches] = useState<LearnedProductMatch[]>([]);
  const [cloudBudgets, setCloudBudgets] = useState<Budget[]>([]);
  const [cloudRecurring, setCloudRecurring] = useState<RecurringPayment[]>([]);
  const [cloudSavings, setCloudSavings] = useState<SavingsGoal[]>([]);
  const [cloudNotifications, setCloudNotifications] = useState<HouseholdNotification[]>([]);
  const [cloudActivityLogs, setCloudActivityLogs] = useState<ActivityLog[]>([]);

  const [activeView, setActiveView] = useState<NavSection>('overview');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lowStockPromptItem, setLowStockPromptItem] = useState<InventoryItem | null>(null);

  const [widgets, setWidgets] = useState<DashboardWidgetConfig>(() => {
    try {
      const saved = localStorage.getItem(WIDGETS_STORAGE_KEY);
      return saved ? { ...DEFAULT_WIDGETS, ...JSON.parse(saved) } : DEFAULT_WIDGETS;
    } catch {
      return DEFAULT_WIDGETS;
    }
  });

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = makeSafeId('toast');
    setToasts((prev) => [...prev.slice(-1), { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateWidgets = useCallback((next: DashboardWidgetConfig) => {
    setWidgets(next);
    try {
      localStorage.setItem(WIDGETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  }, []);

  // Load preview dataset helper
  const enterPreviewMode = useCallback(() => {
    let loaded: HouseholdDataset | null = null;
    try {
      const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
      if (raw) {
        loaded = JSON.parse(raw) as HouseholdDataset;
      }
    } catch {
      loaded = null;
    }
    const defaults = createPreviewHouseholdDataset();
    const base = loaded ?? defaults;
    const dataset: HouseholdDataset = {
      ...base,
      invites: base.invites ?? [],
      receipts: base.receipts ?? defaults.receipts,
      catalogProducts: base.catalogProducts ?? [],
      customCategories: base.customCategories ?? [],
      learnedMatches: base.learnedMatches ?? defaults.learnedMatches,
    };
    setPreviewData(dataset);
    setPreviewMemberId(dataset.members[0]?.uid || 'preview-admin-1');
    setIsPreviewMode(true);
    try {
      sessionStorage.setItem(PREVIEW_ACTIVE_SESSION_KEY, '1');
      localStorage.setItem(PREVIEW_ACTIVE_SESSION_KEY, '1');
      localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(dataset));
    } catch {
      // ignore
    }
  }, []);

  // Persist preview mutations
  const commitPreview = useCallback((updater: (prev: HouseholdDataset) => HouseholdDataset) => {
    setPreviewData((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      try {
        localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Check ?autostart=1, persistent preview flag, and ?invite=... on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invite');
    if (inviteCode && inviteCode.trim()) {
      try {
        sessionStorage.setItem(INVITE_CODE_SESSION_KEY, inviteCode.trim());
      } catch {
        // ignore storage failure
      }
    }
    let wasPreviewActive = false;
    try {
      wasPreviewActive =
        sessionStorage.getItem(PREVIEW_ACTIVE_SESSION_KEY) === '1' ||
        localStorage.getItem(PREVIEW_ACTIVE_SESSION_KEY) === '1';
    } catch {
      wasPreviewActive = false;
    }
    if (params.get('autostart') === '1' || wasPreviewActive) {
      enterPreviewMode();
    }
  }, [enterPreviewMode]);

  const loadPendingInvitesForUser = useCallback(async (email: string | null | undefined) => {
    const list: HouseholdInvite[] = [];
    if (email) {
      try {
        const byEmail = await checkPendingInvites(email);
        for (const inv of byEmail) {
          if (!list.some((x) => x.id === inv.id)) list.push(inv);
        }
      } catch (inviteErr) {
        console.error(inviteErr);
      }
    }
    let urlCode = '';
    try {
      urlCode = sessionStorage.getItem(INVITE_CODE_SESSION_KEY) || '';
    } catch {
      urlCode = '';
    }
    if (urlCode) {
      try {
        const byId = await fetchInviteByIdCloud(urlCode);
        if (byId && byId.status === 'pending' && !list.some((x) => x.id === byId.id)) {
          list.unshift(byId);
        }
      } catch {
        // Ignore if invite belongs to a different email or does not exist
      }
    }
    setPendingInvites(list);
  }, []);

  // Firebase Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (user) {
        setIsPreviewMode(false);
        try {
          sessionStorage.removeItem(PREVIEW_ACTIVE_SESSION_KEY);
          localStorage.removeItem(PREVIEW_ACTIVE_SESSION_KEY);
        } catch {
          // ignore
        }
        try {
          const hid = await ensureUserProfile({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email?.split('@')[0] || 'Family Admin',
          });
          if (hid) {
            setCloudHouseholdId(hid);
          }
          await loadPendingInvitesForUser(user.email);
        } catch (err) {
          console.error(err);
          pushToast(extractReadableError(err, 'Unable to initialize your Google profile.'), 'error');
        }
      } else {
        setCloudHouseholdId(null);
        setCloudHousehold(null);
        setCloudMembers([]);
        setPendingInvites([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [pushToast, loadPendingInvitesForUser]);

  // Cloud Firestore real-time listeners (strictly gated & role-aware!)
  useEffect(() => {
    if (!authReady || !authUser || !cloudHouseholdId || isPreviewMode) return;
    const hid = cloudHouseholdId;

    const unsubHousehold = onSnapshot(
      doc(db, 'households', hid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setCloudHousehold({
            id: snap.id,
            name: d.name,
            currency: d.currency || 'NGN',
            dateFormat: d.dateFormat || 'DD/MM/YYYY',
            language: d.language || 'English',
            theme: d.theme || 'light',
            accentColor: d.accentColor || 'moss',
            ownerId: d.ownerId,
            budgetAlertThresholds: d.budgetAlertThresholds || [50, 75, 90, 100],
            createdAt: serializeTimestamp(d.createdAt),
          });
        }
      },
      (err) => {
        console.error(err);
        pushToast(extractReadableError(err, 'Could not load household workspace.'), 'error');
      }
    );

    let hadSelfMember = false;
    const unsubSelfMember = onSnapshot(
      doc(db, 'households', hid, 'members', authUser.uid),
      (snap) => {
        if (snap.exists()) {
          hadSelfMember = true;
          const d = snap.data();
          const selfMember: HouseholdMember = {
            id: snap.id,
            uid: d.uid,
            email: d.email,
            displayName: d.displayName,
            role: d.role,
            permissions: d.permissions,
            status: d.status,
            invitedBy: d.invitedBy,
            createdAt: serializeTimestamp(d.createdAt),
          };
          setCloudMembers((prev) => {
            const others = prev.filter((m) => m.uid !== selfMember.uid);
            return [selfMember, ...others];
          });
        } else if (hadSelfMember) {
          setCloudHouseholdId(null);
          setCloudHousehold(null);
          setCloudMembers([]);
          setCloudInvites([]);
          pushToast('Your membership in this household was removed.', 'info');
        }
      },
      (err) => {
        console.error(err);
        pushToast(extractReadableError(err, 'Could not load member permissions.'), 'error');
      }
    );

    return () => {
      unsubHousehold();
      unsubSelfMember();
    };
  }, [authReady, authUser, cloudHouseholdId, isPreviewMode, pushToast]);

  const activeCloudMember = useMemo(
    () => (authUser ? cloudMembers.find((m) => m.uid === authUser.uid) ?? null : null),
    [authUser, cloudMembers]
  );

  const activeCloudUid = activeCloudMember?.uid ?? null;
  const activeCloudRole = activeCloudMember?.role ?? null;
  const activeCloudStatus = activeCloudMember?.status ?? null;
  const activeCanViewBudgets = Boolean(activeCloudMember?.permissions?.viewBudgets);
  const activeCanManageSavings = Boolean(activeCloudMember?.permissions?.manageSavings);

  const reportListenerError = useCallback(
    (err: unknown, operationType: OperationType, path: string) => {
      try {
        handleFirestoreError(err, operationType, path);
      } catch (wrapped) {
        pushToast(extractReadableError(wrapped, 'Unable to sync household data.'), 'error');
      }
    },
    [pushToast]
  );

  // Subscribe to operational & role-permitted subcollections once member role is resolved.
  // IMPORTANT: depend strictly on primitive role/permission fields so member list updates
  // never tear down and re-subscribe listeners in a loop.
  useEffect(() => {
    if (
      !authReady ||
      !authUser ||
      !cloudHouseholdId ||
      !activeCloudUid ||
      !activeCloudRole ||
      activeCloudStatus !== 'active' ||
      isPreviewMode
    ) {
      return;
    }
    const hid = cloudHouseholdId;
    const role = activeCloudRole;
    const unsubs: Array<() => void> = [];

    // Inventory & Shopping (all active members)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', hid, 'inventory'), limit(120)),
        (snap) => {
          setCloudInventory(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<InventoryItem, 'id'>),
              updatedAt: serializeTimestamp(d.data().updatedAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/inventory`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', hid, 'shoppingList'), limit(120)),
        (snap) => {
          setCloudShopping(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ShoppingListItem, 'id'>),
              createdAt: serializeTimestamp(d.data().createdAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/shoppingList`)
      )
    );

    // Scans: Staff queries ONLY their own scans; non-staff queries household scans
    const scansQuery =
      role === 'staff'
        ? query(
            collection(db, 'households', hid, 'scans'),
            where('scannedBy', '==', authUser.uid),
            limit(40)
          )
        : query(collection(db, 'households', hid, 'scans'), orderBy('createdAt', 'desc'), limit(40));

    unsubs.push(
      onSnapshot(
        scansQuery,
        (snap) => {
          setCloudScans(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ScanSession, 'id'>),
              createdAt: serializeTimestamp(d.data().createdAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/scans`)
      )
    );

    // Notifications: Staff queries ONLY targetRole == 'all'
    const notifQuery =
      role === 'staff'
        ? query(collection(db, 'households', hid, 'notifications'), where('targetRole', '==', 'all'), limit(50))
        : role === 'member'
          ? query(
              collection(db, 'households', hid, 'notifications'),
              where('targetRole', 'in', ['all', 'non_staff']),
              limit(50)
            )
          : query(collection(db, 'households', hid, 'notifications'), limit(50));

    unsubs.push(
      onSnapshot(
        notifQuery,
        (snap) => {
          setCloudNotifications(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<HouseholdNotification, 'id'>),
              createdAt: serializeTimestamp(d.data().createdAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/notifications`)
      )
    );

    // Activity Logs: Staff queries ONLY isFinancial == false
    const logQuery =
      role === 'staff'
        ? query(collection(db, 'households', hid, 'activityLogs'), where('isFinancial', '==', false), limit(50))
        : query(collection(db, 'households', hid, 'activityLogs'), limit(80));

    unsubs.push(
      onSnapshot(
        logQuery,
        (snap) => {
          setCloudActivityLogs(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ActivityLog, 'id'>),
              createdAt: serializeTimestamp(d.data().createdAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/activityLogs`)
      )
    );

    // Product Categories & Unified Catalogue (all active members)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', hid, 'categories'), limit(80)),
        (snap) => {
          setCloudCustomCategories(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CustomCategoryRecord, 'id'>),
              createdAt: serializeTimestamp(d.data().createdAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/categories`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', hid, 'catalogProducts'), limit(350)),
        (snap) => {
          setCloudCatalogProducts(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CatalogProduct, 'id'>),
              updatedAt: serializeTimestamp(d.data().updatedAt),
            }))
          );
        },
        (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/catalogProducts`)
      )
    );

    // Non-Staff Only Collections
    if (role !== 'staff') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'households', hid, 'members'), limit(50)),
          (snap) => {
            setCloudMembers(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<HouseholdMember, 'id'>),
                createdAt: serializeTimestamp(d.data().createdAt),
              }))
            );
          },
          (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/members`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'households', hid, 'inventoryHistory'), limit(80)),
          (snap) => {
            setCloudInvHistory(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<InventoryHistoryEntry, 'id'>),
                createdAt: serializeTimestamp(d.data().createdAt),
              }))
            );
          },
          (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/inventoryHistory`)
        )
      );

      if (role === 'admin') {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'invites'), where('invitedBy', '==', authUser.uid), limit(50)),
            (snap) => {
              setCloudInvites(
                snap.docs
                  .map((d) => ({
                    id: d.id,
                    ...(d.data() as Omit<HouseholdInvite, 'id'>),
                    createdAt: serializeTimestamp(d.data().createdAt),
                  }))
                  .filter((inv) => inv.householdId === hid)
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, 'invites')
          )
        );
      }

      if (role === 'admin' || activeCanViewBudgets) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'households', hid, 'transactions'), limit(200)),
            (snap) => {
              setCloudTransactions(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<Transaction, 'id'>),
                  createdAt: serializeTimestamp(d.data().createdAt),
                }))
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/transactions`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'households', hid, 'receipts'), limit(150)),
            (snap) => {
              setCloudReceipts(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<ReceiptRecord, 'id'>),
                  createdAt: serializeTimestamp(d.data().createdAt),
                }))
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/receipts`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'households', hid, 'learnedMatches'), limit(200)),
            (snap) => {
              setCloudLearnedMatches(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<LearnedProductMatch, 'id'>),
                  updatedAt: serializeTimestamp(d.data().updatedAt),
                }))
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/learnedMatches`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'households', hid, 'budgets'), limit(50)),
            (snap) => {
              setCloudBudgets(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<Budget, 'id'>),
                }))
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/budgets`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'households', hid, 'recurringPayments'), limit(50)),
            (snap) => {
              setCloudRecurring(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<RecurringPayment, 'id'>),
                }))
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/recurringPayments`)
          )
        );
      }

      if (role === 'admin' || activeCanViewBudgets || activeCanManageSavings) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'households', hid, 'savingsGoals'), limit(40)),
            (snap) => {
              setCloudSavings(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<SavingsGoal, 'id'>),
                }))
              );
            },
            (err) => reportListenerError(err, OperationType.LIST, `households/${hid}/savingsGoals`)
          )
        );
      }
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [
    authReady,
    authUser,
    cloudHouseholdId,
    activeCloudUid,
    activeCloudRole,
    activeCloudStatus,
    activeCanViewBudgets,
    activeCanManageSavings,
    isPreviewMode,
    reportListenerError,
  ]);

  const isCloudMode = Boolean(authUser && !isPreviewMode);

  const household = isPreviewMode ? previewData?.household ?? null : cloudHousehold;
  const invites = useMemo(
    () => (isPreviewMode ? previewData?.invites ?? [] : cloudInvites),
    [isPreviewMode, previewData, cloudInvites]
  );
  const members = useMemo(() => {
    const raw = isPreviewMode ? previewData?.members ?? [] : cloudMembers;
    return deduplicateHouseholdMembers(raw, invites);
  }, [isPreviewMode, previewData, cloudMembers, invites]);
  const currentMember = useMemo(() => {
    if (isPreviewMode) {
      return members.find((m) => m.uid === previewMemberId) ?? members[0] ?? null;
    }
    return activeCloudMember;
  }, [isPreviewMode, members, previewMemberId, activeCloudMember]);

  const isStaff = currentMember?.role === 'staff';
  const isAdmin = currentMember?.role === 'admin';

  // Role-filtered views of data (Defense in Depth even in Preview Mode!)
  const inventory = useMemo(
    () => (isPreviewMode ? previewData?.inventory ?? [] : cloudInventory),
    [isPreviewMode, previewData, cloudInventory]
  );
  const inventoryHistory = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.inventoryHistory ?? [] : cloudInvHistory),
    [isStaff, isPreviewMode, previewData, cloudInvHistory]
  );
  const scans = useMemo(() => {
    const raw = isPreviewMode ? previewData?.scans ?? [] : cloudScans;
    if (isStaff && currentMember) {
      return raw.filter((s) => s.scannedBy === currentMember.uid);
    }
    return raw;
  }, [isPreviewMode, previewData, cloudScans, isStaff, currentMember]);

  const shoppingList = useMemo(
    () => (isPreviewMode ? previewData?.shoppingList ?? [] : cloudShopping),
    [isPreviewMode, previewData, cloudShopping]
  );

  const transactions = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.transactions ?? [] : cloudTransactions),
    [isStaff, isPreviewMode, previewData, cloudTransactions]
  );
  const receipts = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.receipts ?? [] : cloudReceipts),
    [isStaff, isPreviewMode, previewData, cloudReceipts]
  );
  const customCategories = useMemo(
    () => (isPreviewMode ? previewData?.customCategories ?? [] : cloudCustomCategories),
    [isPreviewMode, previewData, cloudCustomCategories]
  );
  const productCategories = useMemo(
    () => mergeProductCategories(customCategories),
    [customCategories]
  );
  const catalogProducts = useMemo(
    () =>
      mergeCatalogueProducts(
        isPreviewMode ? previewData?.catalogProducts ?? [] : cloudCatalogProducts
      ),
    [isPreviewMode, previewData, cloudCatalogProducts]
  );
  const learnedMatches = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.learnedMatches ?? [] : cloudLearnedMatches),
    [isStaff, isPreviewMode, previewData, cloudLearnedMatches]
  );
  const budgets = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.budgets ?? [] : cloudBudgets),
    [isStaff, isPreviewMode, previewData, cloudBudgets]
  );
  const recurringPayments = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.recurringPayments ?? [] : cloudRecurring),
    [isStaff, isPreviewMode, previewData, cloudRecurring]
  );
  const savingsGoals = useMemo(
    () => (isStaff ? [] : isPreviewMode ? previewData?.savingsGoals ?? [] : cloudSavings),
    [isStaff, isPreviewMode, previewData, cloudSavings]
  );
  const notifications = useMemo(() => {
    const raw = isPreviewMode ? previewData?.notifications ?? [] : cloudNotifications;
    if (isStaff) return raw.filter((n) => n.targetRole === 'all');
    if (!isAdmin) return raw.filter((n) => n.targetRole !== 'admin');
    return raw;
  }, [isPreviewMode, previewData, cloudNotifications, isStaff, isAdmin]);

  const activityLogs = useMemo(() => {
    const raw = isPreviewMode ? previewData?.activityLogs ?? [] : cloudActivityLogs;
    return isStaff ? raw.filter((l) => !l.isFinancial) : raw;
  }, [isPreviewMode, previewData, cloudActivityLogs, isStaff]);

  // invites is derived above for member deduplication

  // Enforce staff navigation restriction automatically
  useEffect(() => {
    if (isStaff && ['budget', 'transactions', 'reports', 'savings', 'family', 'settings'].includes(activeView)) {
      setActiveView('overview');
    }
  }, [isStaff, activeView]);

  // Sync light/dark class on <html>
  useEffect(() => {
    const isDark = household?.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [household?.theme]);

  const mode: HomeBaseContextValue['mode'] = !authReady && !isPreviewMode
    ? 'loading'
    : isPreviewMode && previewData
      ? 'app'
      : !authUser
        ? 'welcome'
        : cloudHouseholdId
          ? 'app'
          : 'onboarding';

  const can = useCallback(
    (perm: keyof MemberPermissions) => {
      if (!currentMember) return false;
      if (currentMember.role === 'admin') return true;
      if (currentMember.role === 'staff') {
        return perm === 'useScanner';
      }
      return Boolean(currentMember.permissions[perm]);
    },
    [currentMember]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('Signed in with Google.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed';
      pushToast(msg, 'error');
    }
  }, [pushToast]);

  const signOutUser = useCallback(async () => {
    try {
      sessionStorage.removeItem(PREVIEW_ACTIVE_SESSION_KEY);
      localStorage.removeItem(PREVIEW_ACTIVE_SESSION_KEY);
    } catch {
      // ignore
    }
    if (isPreviewMode) {
      setIsPreviewMode(false);
      setPreviewData(null);
      return;
    }
    await signOut(auth);
    setCloudHouseholdId(null);
    setCloudHousehold(null);
    setCloudMembers([]);
    pushToast('Signed out cleanly.', 'info');
  }, [isPreviewMode, pushToast]);

  const switchPreviewMember = useCallback(
    (memberId: string) => {
      if (!isPreviewMode) return;
      setPreviewMemberId(memberId);
      const found = members.find((m) => m.uid === memberId);
      if (found) {
        pushToast(`Previewing as ${found.displayName} (${found.role.toUpperCase()})`, 'info');
      }
    },
    [isPreviewMode, members, pushToast]
  );

  const recordActivityAndNotify = useCallback(
    async (
      log: Omit<ActivityLog, 'id' | 'actorUid' | 'actorName' | 'actorRole' | 'createdAt'>,
      notif?: Omit<HouseholdNotification, 'id' | 'readBy' | 'createdAt'>
    ) => {
      if (!currentMember || !household) return;
      const fullLog: ActivityLog = {
        id: makeSafeId('act'),
        actorUid: currentMember.uid,
        actorName: currentMember.displayName,
        actorRole: currentMember.role,
        ...log,
        createdAt: new Date().toISOString(),
      };
      const fullNotif: HouseholdNotification | null = notif
        ? {
            id: makeSafeId('notif'),
            ...notif,
            readBy: [],
            createdAt: new Date().toISOString(),
          }
        : null;

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          activityLogs: [fullLog, ...prev.activityLogs].slice(0, 100),
          notifications: fullNotif ? [fullNotif, ...prev.notifications].slice(0, 60) : prev.notifications,
        }));
      } else {
        await addActivityLogCloud(household.id, fullLog);
        if (fullNotif) {
          await addNotificationCloud(household.id, fullNotif);
        }
      }
    },
    [currentMember, household, isPreviewMode, commitPreview]
  );

  const completeOnboarding = useCallback(
    async (payload: {
      householdName: string;
      loadStarterInventory: boolean;
      groceryBudgetAmount: number;
      invites: Array<{ email: string; displayName: string; role: 'member' | 'staff' }>;
    }) => {
      if (!authUser) {
        throw new Error('Please sign in with Google before creating a household.');
      }
      const hid = makeSafeId('hb');
      const today = new Date().toISOString().slice(0, 10);
      const monthStart = `${today.slice(0, 7)}-01`;
      const monthEnd = getMonthEndIso(today);
      const displayName = authUser.displayName || authUser.email?.split('@')[0] || 'Admin';

      const newHousehold: Household = {
        id: hid,
        name: payload.householdName.trim() || 'My HomeBase',
        currency: 'NGN',
        dateFormat: 'DD/MM/YYYY',
        language: 'English (Nigeria)',
        theme: 'light',
        accentColor: 'moss',
        ownerId: authUser.uid,
        budgetAlertThresholds: [50, 75, 90, 100],
      };

      const starter = payload.loadStarterInventory ? createStarterKitchenItems(authUser.uid, displayName) : [];
      const initialBudget: Budget | undefined =
        payload.groceryBudgetAmount > 0
          ? {
              id: makeSafeId('bud'),
              name: 'Monthly Grocery Budget',
              amount: payload.groceryBudgetAmount,
              period: 'monthly',
              category: 'Groceries',
              startDate: monthStart,
              endDate: monthEnd,
              alertThresholds: [50, 75, 90, 100],
              createdBy: authUser.uid,
            }
          : undefined;

      await createHouseholdCloud({
        user: { uid: authUser.uid, email: authUser.email || '', displayName },
        household: newHousehold,
        starterInventory: starter,
        initialBudget,
      });

      let failedInvites = 0;
      for (const inv of payload.invites) {
        const cleanEmail = inv.email.trim().toLowerCase();
        if (!cleanEmail || cleanEmail.length < 3) continue;
        const inviteRecord: HouseholdInvite = {
          id: makeSafeId('inv'),
          householdId: hid,
          householdName: newHousehold.name,
          email: cleanEmail,
          displayName: inv.displayName.trim() || cleanEmail.split('@')[0],
          role: inv.role,
          permissions: DEFAULT_PERMISSIONS_BY_ROLE[inv.role],
          status: 'pending',
          invitedBy: authUser.uid,
        };
        try {
          await createInviteAndMemberCloud(hid, inviteRecord);
        } catch (invErr) {
          console.error(invErr);
          failedInvites += 1;
        }
      }

      setCloudHouseholdId(hid);
      if (failedInvites > 0) {
        pushToast(
          `Created ${newHousehold.name}. ${failedInvites} invite(s) could not be sent — you can resend from Family Management.`,
          'warning'
        );
      } else {
        pushToast(`Welcome to ${newHousehold.name}!`, 'success');
      }
    },
    [authUser, pushToast]
  );

  const acceptInvite = useCallback(
    async (invite: HouseholdInvite) => {
      if (!authUser) {
        throw new Error('Please sign in with Google before accepting an invitation.');
      }
      await acceptHouseholdInvite(invite, {
        uid: authUser.uid,
        email: authUser.email || '',
        displayName: authUser.displayName || authUser.email?.split('@')[0] || 'Member',
      });
      try {
        sessionStorage.removeItem(INVITE_CODE_SESSION_KEY);
      } catch {
        // ignore
      }
      setPendingInvites((prev) => prev.filter((i) => i.id !== invite.id));
      setCloudHouseholdId(invite.householdId);
      setActiveView('overview');
      pushToast(`Joined ${invite.householdName} as ${invite.role}.`, 'success');
    },
    [authUser, pushToast]
  );

  const refreshPendingInvites = useCallback(async () => {
    if (!authUser || isPreviewMode) return;
    await loadPendingInvitesForUser(authUser.email);
  }, [authUser, isPreviewMode, loadPendingInvitesForUser]);

  const joinHouseholdByCode = useCallback(
    async (codeOrLink: string) => {
      const code = parseInviteCode(codeOrLink);
      if (!code) {
        throw new Error('Enter a valid invite code or paste the join family link.');
      }
      if (isPreviewMode) {
        const match = invites.find((i) => i.id === code && i.status === 'pending');
        if (!match) {
          throw new Error('No pending preview invitation matched that code.');
        }
        commitPreview((prev) => ({
          ...prev,
          invites: (prev.invites ?? []).map((i) => (i.id === match.id ? { ...i, status: 'accepted' } : i)),
          members: prev.members.map((m) =>
            m.id === match.id || m.invitedBy === match.id ? { ...m, status: 'active' } : m
          ),
        }));
        pushToast(`Joined ${match.householdName} in preview mode.`, 'success');
        return;
      }
      if (!authUser) {
        throw new Error('Please sign in with Google before joining a household.');
      }
      const inv = await fetchInviteByIdCloud(code);
      if (!inv) {
        throw new Error('Invitation not found. Double-check the invite code or ask the admin to resend it.');
      }
      if (inv.status !== 'pending') {
        throw new Error(`This invitation has already been ${inv.status}.`);
      }
      await acceptInvite(inv);
    },
    [isPreviewMode, invites, commitPreview, authUser, acceptInvite, pushToast]
  );

  const saveInventoryItem: HomeBaseContextValue['saveInventoryItem'] = useCallback(
    async (raw) => {
      if (!household || !currentMember) return;
      const normName = normalizeProductToken(raw.name);
      // Unified household inventory: reuse existing record if productId or normalized name matches on create
      const existingUnified = !raw.id
        ? inventory.find(
            (i) =>
              (raw.productId && i.productId === raw.productId) ||
              normalizeProductToken(i.name) === normName
          )
        : undefined;
      const isNew = !raw.id && !existingUnified;
      const id = raw.id || existingUnified?.id || makeSafeId('inv');
      const mergedQty = existingUnified
        ? Number((existingUnified.quantity + raw.quantity).toFixed(2))
        : raw.quantity;
      const status = computeInventoryStatus({
        quantity: mergedQty,
        minStockLevel: raw.minStockLevel ?? existingUnified?.minStockLevel ?? 1,
        expiryDate: raw.expiryDate ?? existingUnified?.expiryDate,
      });
      const item: InventoryItem = {
        ...(existingUnified ?? {}),
        ...raw,
        id,
        quantity: mergedQty,
        estimatedValue: Number((mergedQty * (raw.purchasePrice ?? existingUnified?.purchasePrice ?? 0)).toFixed(2)),
        imageUrl: raw.imageUrl || existingUnified?.imageUrl || mapCategoryToDefaultImage(raw.category),
        status,
        updatedBy: currentMember.uid,
        updatedByName: currentMember.displayName,
        updatedAt: new Date().toISOString(),
      };
      const histEntry: InventoryHistoryEntry = {
        id: makeSafeId('ih'),
        productId: item.id,
        productName: item.name,
        action: isNew ? 'added' : existingUnified ? 'restocked' : 'edited',
        newQty: item.quantity,
        performedBy: currentMember.uid,
        performedByName: currentMember.displayName,
        notes:
          raw.lastChangeReason ||
          (isNew
            ? 'Added to household inventory'
            : existingUnified
              ? 'Merged stock into existing unified product record'
              : 'Updated product details'),
        createdAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          inventory: isNew
            ? [item, ...prev.inventory]
            : prev.inventory.map((i) => (i.id === item.id ? item : i)),
          inventoryHistory: [histEntry, ...prev.inventoryHistory],
        }));
      } else {
        await upsertInventoryCloud(household.id, item, isNew);
        await addInventoryHistoryCloud(household.id, histEntry);
      }

      await recordActivityAndNotify({
        action: isNew ? 'Added inventory product' : 'Updated inventory product',
        category: 'inventory',
        summary: `${item.name} (${item.quantity} ${item.unit})`,
        isFinancial: false,
      });
      pushToast(
        `${item.name} ${isNew ? 'added to' : existingUnified ? 'restocked in unified' : 'updated in'} household inventory.`,
        'success'
      );
    },
    [household, currentMember, inventory, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const adjustInventoryQuantity = useCallback(
    async (itemId: string, delta: number, notes?: string, reason?: string) => {
      if (!household || !currentMember) return;
      const existingItem = inventory.find((i) => i.id === itemId);
      if (!existingItem) return;
      const nextQty = Math.max(0, Number((existingItem.quantity + delta).toFixed(2)));
      const nextStatus = computeInventoryStatus({
        quantity: nextQty,
        minStockLevel: existingItem.minStockLevel,
        expiryDate: existingItem.expiryDate,
      });
      const resolvedReason = reason || notes || (delta > 0 ? 'Restocked' : 'Used in kitchen');
      const updated: InventoryItem = {
        ...existingItem,
        quantity: nextQty,
        estimatedValue: Number((nextQty * existingItem.purchasePrice).toFixed(2)),
        status: nextStatus,
        lastChangeReason: resolvedReason,
        updatedBy: currentMember.uid,
        updatedByName: currentMember.displayName,
        updatedAt: new Date().toISOString(),
      };
      const histEntry: InventoryHistoryEntry = {
        id: makeSafeId('ih'),
        productId: existingItem.id,
        productName: existingItem.name,
        action: delta > 0 ? 'restocked' : 'quantity_changed',
        delta,
        previousQty: existingItem.quantity,
        newQty: nextQty,
        performedBy: currentMember.uid,
        performedByName: currentMember.displayName,
        notes: resolvedReason,
        createdAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          inventory: prev.inventory.map((i) => (i.id === itemId ? updated : i)),
          inventoryHistory: [histEntry, ...prev.inventoryHistory],
        }));
      } else {
        await upsertInventoryCloud(household.id, updated, false);
        await addInventoryHistoryCloud(household.id, histEntry);
      }

      if ((nextStatus === 'running_low' || nextStatus === 'out_of_stock') && delta < 0) {
        setLowStockPromptItem(updated);
        await recordActivityAndNotify(
          {
            action: 'Updated quantity',
            category: 'inventory',
            summary: `${updated.name} adjusted to ${nextQty} ${updated.unit} (${nextStatus.replace('_', ' ')}).`,
            isFinancial: false,
          },
          {
            title: `${updated.name} ${nextStatus === 'out_of_stock' ? 'Out of Stock' : 'Running Low'}`,
            message: `${updated.name} is at ${nextQty} ${updated.unit} (minimum: ${updated.minStockLevel}).`,
            type: nextStatus === 'out_of_stock' ? 'missing' : 'low_stock',
            targetRole: 'all',
            actionView: 'inventory',
          }
        );
      }
    },
    [household, currentMember, inventory, isPreviewMode, commitPreview, recordActivityAndNotify]
  );

  const recordInventoryConsumption: HomeBaseContextValue['recordInventoryConsumption'] = useCallback(
    async ({ itemId, consumedQuantity, consumedUnit, notes }) => {
      if (!household || !currentMember) return { success: false, error: 'Household not active' };
      const existingItem = inventory.find((i) => i.id === itemId);
      if (!existingItem) return { success: false, error: 'Product not found in inventory' };

      const deduction = computeConsumptionDeduction({
        currentQuantity: existingItem.quantity,
        currentUnit: existingItem.unit,
        consumedQuantity,
        consumedUnit,
      });

      if (!deduction.success) {
        pushToast(deduction.error || 'Failed to record consumption', 'error');
        return { success: false, error: deduction.error };
      }

      const nextQty = deduction.remainingQuantity;
      const delta = -(deduction.convertedConsumedInStockUnit ?? consumedQuantity);
      const nextStatus = computeInventoryStatus({
        quantity: nextQty,
        minStockLevel: existingItem.minStockLevel,
        expiryDate: existingItem.expiryDate,
      });

      const resolvedReason = notes
        ? `Consumed: ${notes} (${consumedQuantity} ${consumedUnit})`
        : `Kitchen consumption: ${consumedQuantity} ${consumedUnit}`;

      const updated: InventoryItem = {
        ...existingItem,
        quantity: nextQty,
        estimatedValue: Number((nextQty * existingItem.purchasePrice).toFixed(2)),
        status: nextStatus,
        lastChangeReason: resolvedReason,
        updatedBy: currentMember.uid,
        updatedByName: currentMember.displayName,
        updatedAt: new Date().toISOString(),
      };

      const histEntry: InventoryHistoryEntry = {
        id: makeSafeId('ih'),
        productId: existingItem.id,
        productName: existingItem.name,
        action: 'removed',
        delta,
        previousQty: existingItem.quantity,
        newQty: nextQty,
        performedBy: currentMember.uid,
        performedByName: currentMember.displayName,
        notes: resolvedReason,
        createdAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          inventory: prev.inventory.map((i) => (i.id === itemId ? updated : i)),
          inventoryHistory: [histEntry, ...prev.inventoryHistory],
        }));
      } else {
        await upsertInventoryCloud(household.id, updated, false);
        await addInventoryHistoryCloud(household.id, histEntry);
      }

      if (nextStatus === 'running_low' || nextStatus === 'out_of_stock') {
        setLowStockPromptItem(updated);
        await recordActivityAndNotify(
          {
            action: 'Recorded kitchen consumption',
            category: 'inventory',
            summary: `Used ${consumedQuantity} ${consumedUnit} of ${updated.name}. Remaining: ${nextQty} ${updated.unit}.`,
            isFinancial: false,
          },
          {
            title: `${updated.name} ${nextStatus === 'out_of_stock' ? 'Depleted' : 'Running Low'}`,
            message: `${updated.name} now has ${nextQty} ${updated.unit} left (minimum: ${updated.minStockLevel}).`,
            type: nextStatus === 'out_of_stock' ? 'missing' : 'low_stock',
            targetRole: 'all',
            actionView: 'inventory',
          }
        );
      } else {
        await recordActivityAndNotify({
          action: 'Recorded kitchen consumption',
          category: 'inventory',
          summary: `Used ${consumedQuantity} ${consumedUnit} of ${updated.name}. Remaining: ${nextQty} ${updated.unit}.`,
          isFinancial: false,
        });
      }

      pushToast(
        `Recorded consumption of ${consumedQuantity} ${consumedUnit} ${updated.name} (${nextQty} ${updated.unit} remaining).`,
        'success'
      );
      return { success: true, remainingQuantity: nextQty };
    },
    [household, currentMember, inventory, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const markInventoryUnavailable = useCallback(
    async (itemId: string, reason?: string) => {
      if (!household || !currentMember) return;
      const existingItem = inventory.find((i) => i.id === itemId);
      if (!existingItem) return;
      const resolvedReason = reason || 'Finished / Marked unavailable';
      const updated: InventoryItem = {
        ...existingItem,
        quantity: 0,
        estimatedValue: 0,
        status: 'out_of_stock',
        lastChangeReason: resolvedReason,
        updatedBy: currentMember.uid,
        updatedByName: currentMember.displayName,
        updatedAt: new Date().toISOString(),
      };
      const histEntry: InventoryHistoryEntry = {
        id: makeSafeId('ih'),
        productId: existingItem.id,
        productName: existingItem.name,
        action: 'marked_missing',
        delta: -existingItem.quantity,
        previousQty: existingItem.quantity,
        newQty: 0,
        performedBy: currentMember.uid,
        performedByName: currentMember.displayName,
        notes: resolvedReason,
        createdAt: new Date().toISOString(),
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          inventory: prev.inventory.map((i) => (i.id === itemId ? updated : i)),
          inventoryHistory: [histEntry, ...prev.inventoryHistory],
        }));
      } else {
        await upsertInventoryCloud(household.id, updated, false);
        await addInventoryHistoryCloud(household.id, histEntry);
      }
      setLowStockPromptItem(updated);
      pushToast(`${existingItem.name} marked unavailable.`, 'warning');
    },
    [household, currentMember, inventory, isPreviewMode, commitPreview, pushToast]
  );

  const deleteInventoryItem = useCallback(
    async (itemId: string) => {
      if (!household || !currentMember) return;
      const existingItem = inventory.find((i) => i.id === itemId);
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          inventory: prev.inventory.filter((i) => i.id !== itemId),
        }));
      } else {
        await deleteInventoryCloud(household.id, itemId);
      }
      if (existingItem) {
        await recordActivityAndNotify({
          action: 'Removed inventory item',
          category: 'inventory',
          summary: `Removed ${existingItem.name} from household inventory.`,
          isFinancial: false,
        });
      }
      pushToast('Product removed from inventory.', 'info');
    },
    [household, currentMember, inventory, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const addShoppingItem: HomeBaseContextValue['addShoppingItem'] = useCallback(
    async (payload) => {
      if (!household || !currentMember) return;
      const catMatch = catalogProducts.find(
        (p) =>
          (payload.productId && p.id === payload.productId) ||
          normalizeProductToken(p.name) === normalizeProductToken(payload.name)
      );
      const resolvedPlace: ShoppingPlace =
        payload.shoppingPlace || catMatch?.availablePlaces[0] || 'SUPERMARKET';

      const duplicate = findDuplicateShoppingItem(shoppingList, payload.name, resolvedPlace);
      if (duplicate) {
        const updated: ShoppingListItem = {
          ...duplicate,
          requiredQuantity: Number((duplicate.requiredQuantity + payload.requiredQuantity).toFixed(2)),
          priority: payload.priority === 'urgent' ? 'urgent' : duplicate.priority,
          notes: payload.notes ? `${duplicate.notes ? duplicate.notes + ' · ' : ''}${payload.notes}` : duplicate.notes,
        };
        if (isPreviewMode) {
          commitPreview((prev) => ({
            ...prev,
            shoppingList: prev.shoppingList.map((s) => (s.id === duplicate.id ? updated : s)),
          }));
        } else {
          await upsertShoppingItemCloud(household.id, updated, false);
        }
        pushToast(
          `Updated existing ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} item "${duplicate.name}" (+${payload.requiredQuantity}).`,
          'info'
        );
        return;
      }

      const newItem: ShoppingListItem = {
        id: makeSafeId('shop'),
        productId: payload.productId || catMatch?.id,
        name: payload.name.trim(),
        brand: payload.brand || catMatch?.brand,
        category: payload.category || catMatch?.category || 'Household Essentials',
        shoppingPlace: resolvedPlace,
        imageUrl: mapCategoryToDefaultImage(payload.category || catMatch?.category || 'Household Essentials'),
        requiredQuantity: payload.requiredQuantity,
        unit: payload.unit || catMatch?.defaultUnit || 'pieces',
        estimatedPrice: payload.estimatedPrice,
        priority: payload.priority,
        status: 'pending',
        addedBy: currentMember.uid,
        addedByName: currentMember.displayName,
        source: payload.source || 'manual',
        inventoryItemId: payload.inventoryItemId,
        notes: payload.notes,
        createdAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: [newItem, ...prev.shoppingList],
        }));
      } else {
        await upsertShoppingItemCloud(household.id, newItem, true);
      }

      await recordActivityAndNotify({
        action: 'Added to shopping list',
        category: 'shopping',
        summary: `Added ${newItem.name} (${newItem.requiredQuantity} ${newItem.unit}) to ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} list.`,
        isFinancial: false,
      });
      pushToast(
        `Added "${newItem.name}" to ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} shopping list.`,
        'success'
      );
    },
    [household, currentMember, catalogProducts, shoppingList, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const recordScanSession: HomeBaseContextValue['recordScanSession'] = useCallback(
    async (payload) => {
      if (!household || !currentMember) {
        throw new Error('No active household');
      }
      const scan: ScanSession = {
        id: makeSafeId('scan'),
        scannedBy: currentMember.uid,
        scannedByName: currentMember.displayName,
        scannedByRole: currentMember.role,
        ...payload,
        createdAt: new Date().toISOString(),
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          scans: [scan, ...prev.scans],
        }));
      } else {
        await saveScanSessionCloud(household.id, scan, true);
      }
      await recordActivityAndNotify({
        action: 'Scanned kitchen inventory',
        category: 'scanner',
        summary: `${currentMember.displayName} ran ${scan.mode} kitchen scan (${scan.suspectedMissing.length} suspected missing).`,
        isFinancial: false,
      });
      return scan;
    },
    [household, currentMember, isPreviewMode, commitPreview, recordActivityAndNotify]
  );

  const confirmMissingFromScan: HomeBaseContextValue['confirmMissingFromScan'] = useCallback(
    async (scanId, items) => {
      if (!household || !currentMember || items.length === 0) return;
      const names = items.map((i) => i.name);
      const existingScan = scans.find((s) => s.id === scanId);
      if (existingScan) {
        const updatedScan: ScanSession = {
          ...existingScan,
          confirmedMissing: Array.from(new Set([...existingScan.confirmedMissing, ...names])),
          status: 'confirmed',
        };
        if (isPreviewMode) {
          commitPreview((prev) => ({
            ...prev,
            scans: prev.scans.map((s) => (s.id === scanId ? updatedScan : s)),
          }));
        } else {
          await saveScanSessionCloud(household.id, updatedScan, false);
        }
      }

      for (const item of items) {
        const invMatch = inventory.find((inv) => inv.name.toLowerCase() === item.name.toLowerCase());
        const catProd = catalogProducts.find((c) => normalizeProductToken(c.name) === normalizeProductToken(item.name));
        await addShoppingItem({
          productId: invMatch?.productId || catProd?.id,
          name: item.name,
          category: invMatch?.category || catProd?.category || item.category || 'Household Essentials',
          shoppingPlace: invMatch?.preferredPlace || catProd?.availablePlaces[0] || 'SUPERMARKET',
          requiredQuantity: invMatch ? Math.max(1, invMatch.minStockLevel) : 1,
          unit: invMatch?.unit || catProd?.defaultUnit || item.unit || 'pieces',
          estimatedPrice: invMatch?.purchasePrice || catProd?.estimatedPrice || item.estimatedPrice || 2500,
          priority: 'urgent',
          source: 'scanner',
          inventoryItemId: invMatch?.id,
          notes: `Confirmed missing via Photo Kitchen Scanner by ${currentMember.displayName}`,
        });
      }

      await recordActivityAndNotify(
        {
          action: 'Confirmed missing items',
          category: 'scanner',
          summary: `Confirmed ${items.length} missing product(s): ${names.join(', ')}`,
          isFinancial: false,
        },
        {
          title: `${items.length} Missing Item${items.length > 1 ? 's' : ''} Confirmed`,
          message: `${currentMember.displayName} confirmed ${names.join(', ')} and added to shopping list.`,
          type: 'missing',
          targetRole: 'all',
          actionView: 'shopping',
        }
      );
    },
    [household, currentMember, scans, inventory, catalogProducts, isPreviewMode, commitPreview, addShoppingItem, recordActivityAndNotify]
  );

  const updateShoppingItem = useCallback(
    async (item: ShoppingListItem) => {
      if (!household) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.map((s) => (s.id === item.id ? item : s)),
        }));
      } else {
        await upsertShoppingItemCloud(household.id, item, false);
      }
    },
    [household, isPreviewMode, commitPreview]
  );

  const moveShoppingItemPlace = useCallback(
    async (itemId: string, nextPlace: ShoppingPlace) => {
      if (!household) return;
      const existing = shoppingList.find((s) => s.id === itemId);
      if (!existing || existing.shoppingPlace === nextPlace) return;
      const updated: ShoppingListItem = {
        ...existing,
        shoppingPlace: nextPlace,
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.map((s) => (s.id === itemId ? updated : s)),
        }));
      } else {
        await upsertShoppingItemCloud(household.id, updated, false);
      }
      pushToast(`Moved "${existing.name}" to ${nextPlace === 'MARKET' ? 'Market' : 'Supermarket'} list.`, 'info');
    },
    [household, shoppingList, isPreviewMode, commitPreview, pushToast]
  );

  const clearCompletedShopping = useCallback(async () => {
    if (!household) return;
    const purchased = shoppingList.filter((s) => s.status === 'purchased');
    if (purchased.length === 0) return;
    if (isPreviewMode) {
      commitPreview((prev) => ({
        ...prev,
        shoppingList: prev.shoppingList.filter((s) => s.status !== 'purchased'),
      }));
    } else {
      for (const item of purchased) {
        await deleteShoppingItemCloud(household.id, item.id);
      }
    }
    pushToast(`Cleared ${purchased.length} completed item(s).`, 'info');
  }, [household, shoppingList, isPreviewMode, commitPreview, pushToast]);

  const removeShoppingItem = useCallback(
    async (itemId: string) => {
      if (!household) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.filter((s) => s.id !== itemId),
        }));
      } else {
        await deleteShoppingItemCloud(household.id, itemId);
      }
      pushToast('Shopping list item removed.', 'info');
    },
    [household, isPreviewMode, commitPreview, pushToast]
  );

  const completeShoppingPurchase: HomeBaseContextValue['completeShoppingPurchase'] = useCallback(
    async ({ itemId, actualQuantity, actualPrice, paymentMethod, shoppingPlace, notes }) => {
      if (!household || !currentMember) return;
      const item = shoppingList.find((s) => s.id === itemId);
      if (!item || item.status === 'purchased') return;

      const resolvedPlace: ShoppingPlace = shoppingPlace || item.shoppingPlace || 'SUPERMARKET';
      const today = new Date().toISOString().slice(0, 10);
      const updatedShopping: ShoppingListItem = {
        ...item,
        shoppingPlace: resolvedPlace,
        requiredQuantity: actualQuantity,
        actualPrice,
        status: 'purchased',
        purchasedBy: currentMember.uid,
        purchasedAt: new Date().toISOString(),
        notes: notes ?? item.notes,
      };

      // Unified Inventory sync: match by inventoryItemId, productId, or normalized name
      const matchedInv =
        (item.inventoryItemId && inventory.find((i) => i.id === item.inventoryItemId)) ||
        (item.productId && inventory.find((i) => i.productId === item.productId)) ||
        inventory.find((i) => normalizeProductToken(i.name) === normalizeProductToken(item.name));

      const unitPrice = actualQuantity > 0 ? Math.round(actualPrice / actualQuantity) : actualPrice;
      const nextInvQty = (matchedInv?.quantity ?? 0) + actualQuantity;
      const invId = matchedInv?.id || makeSafeId('inv');
      const existingPlaces = matchedInv?.availablePlaces || [];
      const mergedPlaces: ShoppingPlace[] = Array.from(new Set([...existingPlaces, resolvedPlace]));

      const nextInvItem: InventoryItem = {
        id: invId,
        productId: matchedInv?.productId || item.productId,
        name: matchedInv?.name || item.name,
        brand: matchedInv?.brand || item.brand,
        category: matchedInv?.category || item.category,
        availablePlaces: mergedPlaces,
        preferredPlace: matchedInv?.preferredPlace || resolvedPlace,
        quantity: nextInvQty,
        unit: matchedInv?.unit || item.unit,
        minStockLevel: matchedInv?.minStockLevel ?? 1,
        purchasePrice: unitPrice,
        estimatedValue: Number((nextInvQty * unitPrice).toFixed(2)),
        purchaseDate: today,
        expiryDate: matchedInv?.expiryDate,
        status: computeInventoryStatus({
          quantity: nextInvQty,
          minStockLevel: matchedInv?.minStockLevel ?? 1,
          expiryDate: matchedInv?.expiryDate,
        }),
        imageUrl: matchedInv?.imageUrl || item.imageUrl || mapCategoryToDefaultImage(item.category),
        notes: matchedInv?.notes,
        lastChangeReason: `Restocked from ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} purchase`,
        updatedBy: currentMember.uid,
        updatedByName: currentMember.displayName,
        updatedAt: new Date().toISOString(),
      };

      const invHist: InventoryHistoryEntry = {
        id: makeSafeId('ih'),
        productId: invId,
        productName: nextInvItem.name,
        action: 'restocked',
        delta: actualQuantity,
        previousQty: matchedInv?.quantity ?? 0,
        newQty: nextInvQty,
        performedBy: currentMember.uid,
        performedByName: currentMember.displayName,
        notes: `Purchased at ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} (${formatCurrency(actualPrice, household.currency)})`,
        createdAt: new Date().toISOString(),
      };

      const catLow = item.category.toLowerCase();
      const expenseCategory =
        catLow.includes('cleaning') || catLow.includes('laundry')
          ? 'Cleaning & Laundry'
          : catLow.includes('kitchen')
            ? 'Kitchen Supplies'
            : catLow.includes('personal') ||
                catLow.includes('toiletr') ||
                catLow.includes('hair') ||
                catLow.includes('oral') ||
                catLow.includes('baby') ||
                catLow.includes('healthcare')
              ? 'Personal & Family Care'
              : 'Groceries';

      const newTx: Transaction = {
        id: makeSafeId('tx'),
        title: `Purchased ${item.name}`,
        amount: actualPrice,
        type: 'expense',
        category: expenseCategory,
        shoppingPlace: resolvedPlace,
        date: today,
        paymentMethod,
        description: `Restocked ${actualQuantity} ${item.unit} (${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'})`,
        relatedShoppingItemId: item.id,
        recordedBy: currentMember.uid,
        recordedByName: currentMember.displayName,
        createdAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.map((s) => (s.id === item.id ? updatedShopping : s)),
          inventory: matchedInv
            ? prev.inventory.map((i) => (i.id === matchedInv.id ? nextInvItem : i))
            : [nextInvItem, ...prev.inventory],
          inventoryHistory: [invHist, ...prev.inventoryHistory],
          transactions: isStaff ? prev.transactions : [newTx, ...prev.transactions],
        }));
      } else {
        await completeShoppingPurchaseCloud(household.id, {
          shoppingItem: updatedShopping,
          inventoryItem: nextInvItem,
          isNewInventory: !matchedInv,
          historyEntry: invHist,
          transaction: !isStaff && can('recordExpenses') ? newTx : undefined,
        });
      }

      await recordActivityAndNotify({
        action: 'Completed shopping purchase',
        category: 'shopping',
        summary: `Purchased ${item.name} (${actualQuantity} ${item.unit}) at ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} for ${formatCurrency(actualPrice, household.currency)}.`,
        isFinancial: true,
      });

      if (!isStaff) {
        const nextTxs = [newTx, ...transactions];
        for (const b of budgets) {
          const prog = computeBudgetProgress(b, nextTxs);
          const thresholds = (
            b.alertThresholds?.length
              ? b.alertThresholds
              : household.budgetAlertThresholds?.length
                ? household.budgetAlertThresholds
                : [50, 75, 90, 100]
          )
            .slice()
            .sort((x, y) => x - y);
          const crossed = thresholds.filter((t) => prog.percentage >= t && t >= 75);
          const highestCrossed = crossed[crossed.length - 1];
          if (highestCrossed !== undefined || prog.alertLevel === 'exceeded') {
            const alertTitle = `${b.name} Alert (${prog.percentage}%)`;
            if (!notifications.some((n) => n.type === 'budget' && n.title === alertTitle)) {
              await recordActivityAndNotify(
                {
                  action: 'Budget threshold reached',
                  category: 'finance',
                  summary: `${b.name} reached ${prog.percentage}% capacity.`,
                  isFinancial: true,
                },
                {
                  title: alertTitle,
                  message: `Spending reached ${formatCurrency(prog.spent, household.currency)} of ${formatCurrency(b.amount, household.currency)}.`,
                  type: 'budget',
                  targetRole: 'non_staff',
                  actionView: 'budget',
                }
              );
            }
          }
        }
      }

      pushToast(`Purchased ${item.name} — inventory & budget updated!`, 'success');
    },
    [
      household,
      currentMember,
      shoppingList,
      inventory,
      isPreviewMode,
      commitPreview,
      isStaff,
      can,
      recordActivityAndNotify,
      transactions,
      budgets,
      notifications,
      pushToast,
    ]
  );

  const bulkMoveShoppingPlace: HomeBaseContextValue['bulkMoveShoppingPlace'] = useCallback(
    async (itemIds, nextPlace) => {
      if (!household || itemIds.length === 0) return;
      const targets = shoppingList.filter(
        (s) => itemIds.includes(s.id) && s.status === 'pending' && (s.shoppingPlace || 'SUPERMARKET') !== nextPlace
      );
      if (targets.length === 0) return;
      const targetIds = new Set(targets.map((t) => t.id));
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.map((s) =>
            targetIds.has(s.id) ? { ...s, shoppingPlace: nextPlace } : s
          ),
        }));
      } else {
        await bulkUpdateShoppingPlaceCloud(household.id, targets, nextPlace);
      }
      pushToast(
        `Moved ${targets.length} item(s) to ${nextPlace === 'MARKET' ? 'Market' : 'Supermarket'} list.`,
        'info'
      );
    },
    [household, shoppingList, isPreviewMode, commitPreview, pushToast]
  );

  const bulkRemoveShoppingItems: HomeBaseContextValue['bulkRemoveShoppingItems'] = useCallback(
    async (itemIds) => {
      if (!household || itemIds.length === 0) return;
      const idSet = new Set(itemIds);
      const count = shoppingList.filter((s) => idSet.has(s.id)).length;
      if (count === 0) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.filter((s) => !idSet.has(s.id)),
        }));
      } else {
        await bulkDeleteShoppingItemsCloud(household.id, Array.from(idSet));
      }
      pushToast(`Removed ${count} item(s) from shopping list.`, 'info');
    },
    [household, shoppingList, isPreviewMode, commitPreview, pushToast]
  );

  const bulkCompleteShoppingPurchase: HomeBaseContextValue['bulkCompleteShoppingPurchase'] = useCallback(
    async ({ itemIds, paymentMethod, shoppingPlace, totalOverride, notes }) => {
      if (!household || !currentMember || itemIds.length === 0) return;
      const targets = shoppingList.filter((s) => itemIds.includes(s.id) && s.status === 'pending');
      if (targets.length === 0) return;

      const today = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      const baseEstimates = targets.map((t) => Math.max(0, Math.round(t.estimatedPrice * t.requiredQuantity)));
      const estSum = baseEstimates.reduce((a, b) => a + b, 0);

      let workingInventory = [...inventory];
      const updatedShoppingMap = new Map<string, ShoppingListItem>();
      const newHistories: InventoryHistoryEntry[] = [];
      const newTxs: Transaction[] = [];
      let allocatedTotal = 0;

      for (let idx = 0; idx < targets.length; idx++) {
        const item = targets[idx];
        const resolvedPlace: ShoppingPlace = shoppingPlace || item.shoppingPlace || 'SUPERMARKET';
        let actualPrice = baseEstimates[idx];
        if (typeof totalOverride === 'number' && totalOverride >= 0) {
          if (idx === targets.length - 1) {
            actualPrice = Math.max(0, Math.round(totalOverride - allocatedTotal));
          } else if (estSum > 0) {
            actualPrice = Math.round((baseEstimates[idx] / estSum) * totalOverride);
            allocatedTotal += actualPrice;
          } else {
            actualPrice = Math.round(totalOverride / targets.length);
            allocatedTotal += actualPrice;
          }
        }

        const updatedShopping: ShoppingListItem = {
          ...item,
          shoppingPlace: resolvedPlace,
          actualPrice,
          status: 'purchased',
          purchasedBy: currentMember.uid,
          purchasedAt: nowIso,
          notes: notes ?? item.notes,
        };
        updatedShoppingMap.set(item.id, updatedShopping);

        const matchedInv =
          (item.inventoryItemId && workingInventory.find((i) => i.id === item.inventoryItemId)) ||
          (item.productId && workingInventory.find((i) => i.productId === item.productId)) ||
          workingInventory.find((i) => normalizeProductToken(i.name) === normalizeProductToken(item.name));

        const qty = item.requiredQuantity;
        const unitPrice = qty > 0 ? Math.round(actualPrice / qty) : actualPrice;
        const nextInvQty = Number(((matchedInv?.quantity ?? 0) + qty).toFixed(2));
        const invId = matchedInv?.id || makeSafeId('inv');
        const mergedPlaces: ShoppingPlace[] = Array.from(
          new Set([...(matchedInv?.availablePlaces || []), resolvedPlace])
        );

        const nextInvItem: InventoryItem = {
          id: invId,
          productId: matchedInv?.productId || item.productId,
          name: matchedInv?.name || item.name,
          brand: matchedInv?.brand || item.brand,
          category: matchedInv?.category || item.category,
          availablePlaces: mergedPlaces,
          preferredPlace: matchedInv?.preferredPlace || resolvedPlace,
          quantity: nextInvQty,
          unit: matchedInv?.unit || item.unit,
          minStockLevel: matchedInv?.minStockLevel ?? 1,
          purchasePrice: unitPrice,
          estimatedValue: Number((nextInvQty * unitPrice).toFixed(2)),
          purchaseDate: today,
          expiryDate: matchedInv?.expiryDate,
          status: computeInventoryStatus({
            quantity: nextInvQty,
            minStockLevel: matchedInv?.minStockLevel ?? 1,
            expiryDate: matchedInv?.expiryDate,
          }),
          imageUrl: matchedInv?.imageUrl || item.imageUrl || mapCategoryToDefaultImage(item.category),
          notes: matchedInv?.notes,
          lastChangeReason: `Restocked from ${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} purchase`,
          updatedBy: currentMember.uid,
          updatedByName: currentMember.displayName,
          updatedAt: nowIso,
        };

        workingInventory = matchedInv
          ? workingInventory.map((w) => (w.id === matchedInv.id ? nextInvItem : w))
          : [nextInvItem, ...workingInventory];

        const invHist: InventoryHistoryEntry = {
          id: makeSafeId('ih'),
          productId: invId,
          productName: nextInvItem.name,
          action: 'restocked',
          delta: qty,
          previousQty: matchedInv?.quantity ?? 0,
          newQty: nextInvQty,
          performedBy: currentMember.uid,
          performedByName: currentMember.displayName,
          notes: `Bulk checkout (${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'} · ${formatCurrency(actualPrice, household.currency)})`,
          createdAt: nowIso,
        };
        newHistories.push(invHist);

        const catLow = item.category.toLowerCase();
        const expenseCategory =
          catLow.includes('cleaning') || catLow.includes('laundry')
            ? 'Cleaning & Laundry'
            : catLow.includes('kitchen')
              ? 'Kitchen Supplies'
              : catLow.includes('personal') ||
                  catLow.includes('toiletr') ||
                  catLow.includes('hair') ||
                  catLow.includes('oral') ||
                  catLow.includes('baby') ||
                  catLow.includes('healthcare')
                ? 'Personal & Family Care'
                : 'Groceries';

        const tx: Transaction = {
          id: makeSafeId('tx'),
          title: `Purchased ${item.name}`,
          amount: actualPrice,
          type: 'expense',
          category: expenseCategory,
          shoppingPlace: resolvedPlace,
          date: today,
          paymentMethod,
          description: `Bulk restocked ${qty} ${item.unit} (${resolvedPlace === 'MARKET' ? 'Market' : 'Supermarket'})`,
          relatedShoppingItemId: item.id,
          recordedBy: currentMember.uid,
          recordedByName: currentMember.displayName,
          createdAt: nowIso,
        };
        newTxs.push(tx);

        if (!isPreviewMode) {
          await completeShoppingPurchaseCloud(household.id, {
            shoppingItem: updatedShopping,
            inventoryItem: nextInvItem,
            isNewInventory: !matchedInv,
            historyEntry: invHist,
            transaction: !isStaff && can('recordExpenses') ? tx : undefined,
          });
        }
      }

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          shoppingList: prev.shoppingList.map((s) => updatedShoppingMap.get(s.id) ?? s),
          inventory: workingInventory,
          inventoryHistory: [...newHistories, ...prev.inventoryHistory],
          transactions: isStaff ? prev.transactions : [...newTxs, ...prev.transactions],
        }));
      }

      const grandTotal = newTxs.reduce((sum, t) => sum + t.amount, 0);
      await recordActivityAndNotify({
        action: 'Completed bulk checkout',
        category: 'shopping',
        summary: `Purchased ${targets.length} item(s) for ${formatCurrency(grandTotal, household.currency)} and synced inventory.`,
        isFinancial: true,
      });

      pushToast(`Checked out ${targets.length} item(s) and updated pantry & ledger.`, 'success');
    },
    [
      household,
      currentMember,
      shoppingList,
      inventory,
      isPreviewMode,
      isStaff,
      can,
      commitPreview,
      recordActivityAndNotify,
      pushToast,
    ]
  );

  const saveTransaction: HomeBaseContextValue['saveTransaction'] = useCallback(
    async (raw) => {
      if (!household || !currentMember || isStaff) return;
      const isNew = !raw.id;
      const id = raw.id || makeSafeId('tx');
      const existingTx = transactions.find((t) => t.id === id);
      const tx: Transaction = {
        ...raw,
        id,
        recordedBy: existingTx?.recordedBy || currentMember.uid,
        recordedByName: existingTx?.recordedByName || currentMember.displayName,
        auditTrail: isNew
          ? []
          : [
              ...(existingTx?.auditTrail || []),
              {
                editedBy: currentMember.uid,
                editedByName: currentMember.displayName,
                editedAt: new Date().toISOString(),
                summary: `Updated amount to ${formatCurrency(raw.amount, household.currency)} (${raw.category})`,
              },
            ].slice(-20),
        createdAt: existingTx?.createdAt || new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          transactions: isNew
            ? [tx, ...prev.transactions]
            : prev.transactions.map((t) => (t.id === tx.id ? tx : t)),
        }));
      } else {
        await upsertTransactionCloud(household.id, tx, isNew);
      }

      await recordActivityAndNotify(
        {
          action: isNew ? `Recorded ${tx.type}` : `Edited ${tx.type}`,
          category: 'finance',
          summary: `${tx.title} — ${formatCurrency(tx.amount, household.currency)} (${tx.category})`,
          isFinancial: true,
        },
        tx.type === 'expense' && tx.amount >= 50000
          ? {
              title: 'Large Expense Recorded',
              message: `${currentMember.displayName} recorded ${formatCurrency(tx.amount, household.currency)} for ${tx.title}.`,
              type: 'budget',
              targetRole: 'non_staff',
              actionView: 'transactions',
            }
          : undefined
      );

      pushToast(`${tx.type === 'income' ? 'Income' : 'Expense'} saved.`, 'success');
    },
    [household, currentMember, isStaff, transactions, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const removeTransaction = useCallback(
    async (txId: string) => {
      if (!household || !isAdmin) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== txId),
        }));
      } else {
        await deleteTransactionCloud(household.id, txId);
      }
      pushToast('Transaction deleted.', 'info');
    },
    [household, isAdmin, isPreviewMode, commitPreview, pushToast]
  );

  const saveScannedReceipt: HomeBaseContextValue['saveScannedReceipt'] = useCallback(
    async ({ receipt: draft, pages = [], restockToInventory }) => {
      if (!household || !currentMember || isStaff) return null;
      const receiptId = makeSafeId('recpt');
      const txId = makeSafeId('tx');
      const assets: ReceiptImageAsset[] = pages.slice(0, 5).map((pg, idx) => ({
        id: makeSafeId('rass'),
        receiptId,
        pageIndex: idx,
        mimeType: pg.mimeType,
        dataUrl: pg.dataUrl,
        sha256: pg.sha256,
        createdBy: currentMember.uid,
        createdAt: new Date().toISOString(),
      }));

      const fullReceipt: ReceiptRecord = {
        ...draft,
        id: receiptId,
        pageAssetIds: assets.map((a) => a.id),
        linkedTransactionId: txId,
        recordedBy: currentMember.uid,
        recordedByName: currentMember.displayName,
        createdAt: new Date().toISOString(),
      };

      const isShoppingReceipt =
        draft.documentKind === 'market_receipt' ||
        draft.documentKind === 'supermarket_receipt' ||
        Boolean(draft.shoppingPlace);
      const txCategory =
        draft.transactionType === 'income'
          ? 'Other Income'
          : isShoppingReceipt
            ? 'Groceries'
            : draft.items[0]?.category || 'Other';

      const linkedTx: Transaction = {
        id: txId,
        title: draft.merchant,
        amount: draft.totalAmount,
        type: draft.transactionType,
        category: txCategory,
        shoppingPlace: draft.shoppingPlace,
        receiptId,
        date: draft.receiptDate,
        paymentMethod: draft.paymentMethod,
        description:
          draft.notes ||
          `${draft.items.length} itemized line(s) · ${draft.shoppingPlace || draft.documentKind.replace('_', ' ')}`,
        receiptRef: draft.receiptNumber || draft.transactionReference,
        recordedBy: currentMember.uid,
        recordedByName: currentMember.displayName,
        auditTrail: [],
        createdAt: new Date().toISOString(),
      };

      // Build unified inventory updates when restockToInventory is true
      const restockItems = restockToInventory
        ? draft.items.filter((it) => it.syncToInventory !== false && it.productName.trim().length > 0)
        : [];
      const invUpdates: Array<{ item: InventoryItem; isNew: boolean; hist: InventoryHistoryEntry }> = [];
      let workingInventory = [...inventory];

      for (const line of restockItems) {
        const normLine = normalizeProductToken(line.productName);
        const match = workingInventory.find(
          (i) => (line.productId && i.productId === line.productId) || normalizeProductToken(i.name) === normLine
        );
        const addedQty = Math.max(0.1, Number(line.quantity) || 1);
        const nextQty = Number(((match?.quantity ?? 0) + addedQty).toFixed(2));
        const safeUnit = MEASUREMENT_UNITS.includes(line.unit as (typeof MEASUREMENT_UNITS)[number])
          ? line.unit
          : match?.unit || 'pieces';
        const places = Array.from(
          new Set([
            ...(match?.availablePlaces || []),
            ...(draft.shoppingPlace ? [draft.shoppingPlace] : []),
          ])
        ) as ShoppingPlace[];

        const updatedInv: InventoryItem = {
          id: match?.id || makeSafeId('inv'),
          productId: match?.productId || line.productId,
          name: match?.name || line.productName.trim(),
          brand: match?.brand || line.brand,
          category: match?.category || (line.category !== 'Needs Review' ? line.category : 'Household Essentials'),
          availablePlaces: places.length > 0 ? places : undefined,
          preferredPlace: match?.preferredPlace || draft.shoppingPlace,
          quantity: nextQty,
          unit: match?.unit || safeUnit,
          minStockLevel: match?.minStockLevel ?? 1,
          purchasePrice: line.unitPrice || match?.purchasePrice || 0,
          estimatedValue: Number((nextQty * (line.unitPrice || match?.purchasePrice || 0)).toFixed(2)),
          purchaseDate: draft.receiptDate,
          expiryDate: match?.expiryDate,
          status: computeInventoryStatus({
            quantity: nextQty,
            minStockLevel: match?.minStockLevel ?? 1,
            expiryDate: match?.expiryDate,
          }),
          imageUrl: match?.imageUrl || mapCategoryToDefaultImage(line.category),
          notes: match?.notes,
          lastChangeReason: `Restocked from ${draft.merchant} receipt`,
          updatedBy: currentMember.uid,
          updatedByName: currentMember.displayName,
          updatedAt: new Date().toISOString(),
        };
        const hist: InventoryHistoryEntry = {
          id: makeSafeId('ih'),
          productId: updatedInv.id,
          productName: updatedInv.name,
          action: 'restocked',
          delta: addedQty,
          previousQty: match?.quantity ?? 0,
          newQty: nextQty,
          performedBy: currentMember.uid,
          performedByName: currentMember.displayName,
          notes: `Restocked via receipt (${draft.merchant})`,
          createdAt: new Date().toISOString(),
        };
        invUpdates.push({ item: updatedInv, isNew: !match, hist });
        workingInventory = match
          ? workingInventory.map((w) => (w.id === match.id ? updatedInv : w))
          : [updatedInv, ...workingInventory];
      }

      // Build learned match records when items carry originalDescription -> productName
      const nextLearned: LearnedProductMatch[] = [];
      for (const line of draft.items) {
        const rawDesc = (line.originalDescription || line.productName).trim();
        const normDesc = normalizeProductToken(rawDesc);
        if (!normDesc || normDesc.length < 3 || line.category === 'Needs Review') continue;
        const existingLearned = learnedMatches.find((m) => m.normalizedText === normDesc);
        nextLearned.push({
          id: existingLearned?.id || makeSafeId('lm'),
          rawText: rawDesc.slice(0, 160),
          normalizedText: normDesc.slice(0, 160),
          productId: line.productId,
          productName: line.productName,
          category: line.category,
          shoppingPlace: line.shoppingPlace || draft.shoppingPlace,
          unit: line.unit,
          useCount: (existingLearned?.useCount || 0) + 1,
          updatedAt: new Date().toISOString(),
        });
      }

      if (isPreviewMode) {
        try {
          const rawAssets = localStorage.getItem(PREVIEW_ASSETS_STORAGE_KEY);
          const assetMap = rawAssets ? (JSON.parse(rawAssets) as Record<string, ReceiptImageAsset>) : {};
          for (const a of assets) {
            assetMap[a.id] = a;
          }
          localStorage.setItem(PREVIEW_ASSETS_STORAGE_KEY, JSON.stringify(assetMap));
        } catch {
          // ignore storage quota overflow on large preview images
        }

        commitPreview((prev) => {
          const learnedMap = new Map(prev.learnedMatches.map((m) => [m.id, m]));
          for (const lm of nextLearned) learnedMap.set(lm.id, lm);
          return {
            ...prev,
            receipts: [fullReceipt, ...prev.receipts],
            transactions: [linkedTx, ...prev.transactions],
            inventory: workingInventory,
            inventoryHistory: [...invUpdates.map((u) => u.hist), ...prev.inventoryHistory],
            learnedMatches: Array.from(learnedMap.values()),
          };
        });
      } else {
        await saveReceiptBundleCloud(household.id, {
          receipt: fullReceipt,
          assets,
          linkedTx,
          isNew: true,
        });
        for (const u of invUpdates) {
          await upsertInventoryCloud(household.id, u.item, u.isNew);
          await addInventoryHistoryCloud(household.id, u.hist);
        }
        for (const lm of nextLearned.slice(0, 15)) {
          await upsertLearnedMatchCloud(household.id, lm, currentMember.uid);
        }
      }

      await recordActivityAndNotify({
        action: `Saved ${draft.shoppingPlace === 'MARKET' ? 'Market' : draft.shoppingPlace === 'SUPERMARKET' ? 'Supermarket' : 'Receipt'} record`,
        category: 'finance',
        summary: `${draft.merchant} — ${formatCurrency(draft.totalAmount, household.currency)} (${draft.items.length} item${draft.items.length === 1 ? '' : 's'})`,
        isFinancial: true,
      });

      // Evaluate budgets against configured thresholds
      const nextTxs = [linkedTx, ...transactions];
      for (const b of budgets) {
        const prog = computeBudgetProgress(b, nextTxs);
        const thresholds = (
          b.alertThresholds?.length
            ? b.alertThresholds
            : household.budgetAlertThresholds?.length
              ? household.budgetAlertThresholds
              : [50, 75, 90, 100]
        )
          .slice()
          .sort((x, y) => x - y);
        const crossed = thresholds.filter((t) => prog.percentage >= t && t >= 75);
        const highestCrossed = crossed[crossed.length - 1];
        if (highestCrossed !== undefined || prog.alertLevel === 'exceeded') {
          const alertTitle = `${b.name} Alert (${prog.percentage}%)`;
          if (!notifications.some((n) => n.type === 'budget' && n.title === alertTitle)) {
            await recordActivityAndNotify(
              {
                action: 'Budget threshold reached',
                category: 'finance',
                summary: `${b.name} is at ${prog.percentage}% capacity.`,
                isFinancial: true,
              },
              {
                title: alertTitle,
                message: `Spending reached ${formatCurrency(prog.spent, household.currency)} of ${formatCurrency(b.amount, household.currency)}.`,
                type: 'budget',
                targetRole: 'non_staff',
                actionView: 'budget',
              }
            );
          }
        }
      }

      pushToast(
        `Saved ${draft.merchant} receipt${invUpdates.length > 0 ? ` and restocked ${invUpdates.length} product(s)` : ''}.`,
        'success'
      );
      return fullReceipt;
    },
    [
      household,
      currentMember,
      isStaff,
      inventory,
      learnedMatches,
      transactions,
      budgets,
      notifications,
      isPreviewMode,
      commitPreview,
      recordActivityAndNotify,
      pushToast,
    ]
  );

  const updateReceiptRecord = useCallback(
    async (receipt: ReceiptRecord) => {
      if (!household || !currentMember || isStaff) return;
      const existingTx = receipt.linkedTransactionId
        ? transactions.find((t) => t.id === receipt.linkedTransactionId)
        : undefined;
      const txId = existingTx?.id || receipt.linkedTransactionId || makeSafeId('tx');
      const isShopping =
        receipt.documentKind === 'market_receipt' ||
        receipt.documentKind === 'supermarket_receipt' ||
        Boolean(receipt.shoppingPlace);
      const linkedTx: Transaction = {
        id: txId,
        title: receipt.merchant,
        amount: receipt.totalAmount,
        type: receipt.transactionType,
        category:
          receipt.transactionType === 'income'
            ? 'Other Income'
            : isShopping
              ? 'Groceries'
              : existingTx?.category || 'Other',
        shoppingPlace: receipt.shoppingPlace,
        receiptId: receipt.id,
        date: receipt.receiptDate,
        paymentMethod: receipt.paymentMethod,
        description:
          receipt.notes ||
          `${receipt.items.length} itemized line(s) · ${receipt.shoppingPlace || receipt.documentKind.replace('_', ' ')}`,
        receiptRef: receipt.receiptNumber || receipt.transactionReference,
        recordedBy: existingTx?.recordedBy || receipt.recordedBy || currentMember.uid,
        recordedByName: existingTx?.recordedByName || receipt.recordedByName || currentMember.displayName,
        auditTrail: [
          ...(existingTx?.auditTrail || []),
          {
            editedBy: currentMember.uid,
            editedByName: currentMember.displayName,
            editedAt: new Date().toISOString(),
            summary: `Updated receipt total to ${formatCurrency(receipt.totalAmount, household.currency)}`,
          },
        ].slice(-20),
        createdAt: existingTx?.createdAt || receipt.createdAt,
      };
      const updatedReceipt: ReceiptRecord = {
        ...receipt,
        linkedTransactionId: txId,
        updatedAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          receipts: prev.receipts.map((r) => (r.id === updatedReceipt.id ? updatedReceipt : r)),
          transactions: prev.transactions.some((t) => t.id === linkedTx.id)
            ? prev.transactions.map((t) => (t.id === linkedTx.id ? linkedTx : t))
            : [linkedTx, ...prev.transactions],
        }));
      } else {
        await saveReceiptBundleCloud(household.id, {
          receipt: updatedReceipt,
          assets: [],
          linkedTx,
          isNew: false,
        });
      }
      pushToast(`Receipt "${updatedReceipt.merchant}" updated.`, 'success');
    },
    [household, currentMember, isStaff, transactions, isPreviewMode, commitPreview, pushToast]
  );

  const deleteReceiptRecord = useCallback(
    async (receiptId: string) => {
      if (!household || !isAdmin) return;
      const target = receipts.find((r) => r.id === receiptId);
      if (!target) return;
      if (isPreviewMode) {
        try {
          const rawAssets = localStorage.getItem(PREVIEW_ASSETS_STORAGE_KEY);
          if (rawAssets) {
            const map = JSON.parse(rawAssets) as Record<string, ReceiptImageAsset>;
            for (const aid of target.pageAssetIds || []) delete map[aid];
            localStorage.setItem(PREVIEW_ASSETS_STORAGE_KEY, JSON.stringify(map));
          }
        } catch {
          // ignore
        }
        commitPreview((prev) => ({
          ...prev,
          receipts: prev.receipts.filter((r) => r.id !== receiptId),
          transactions: prev.transactions.filter((t) => t.id !== target.linkedTransactionId && t.receiptId !== receiptId),
        }));
      } else {
        await deleteReceiptBundleCloud(household.id, target);
      }
      pushToast('Receipt and linked ledger entry removed.', 'info');
    },
    [household, isAdmin, receipts, isPreviewMode, commitPreview, pushToast]
  );

  const loadReceiptAssets = useCallback(
    async (receipt: ReceiptRecord): Promise<ReceiptImageAsset[]> => {
      if (!household || isStaff || !receipt.pageAssetIds?.length) return [];
      if (isPreviewMode) {
        try {
          const rawAssets = localStorage.getItem(PREVIEW_ASSETS_STORAGE_KEY);
          if (!rawAssets) return [];
          const map = JSON.parse(rawAssets) as Record<string, ReceiptImageAsset>;
          return receipt.pageAssetIds
            .map((id) => map[id])
            .filter((a): a is ReceiptImageAsset => Boolean(a))
            .sort((a, b) => a.pageIndex - b.pageIndex);
        } catch {
          return [];
        }
      }
      return fetchReceiptAssetsCloud(household.id, receipt.pageAssetIds);
    },
    [household, isStaff, isPreviewMode]
  );

  const replaceReceiptAsset: HomeBaseContextValue['replaceReceiptAsset'] = useCallback(
    async (receiptId, assetId, file) => {
      if (!household || !currentMember || isStaff) return;
      const targetReceipt = receipts.find((r) => r.id === receiptId);
      if (!targetReceipt) return;
      const resolvedId = assetId || makeSafeId('rass');
      const nextAsset: ReceiptImageAsset = {
        id: resolvedId,
        receiptId,
        pageIndex: 0,
        mimeType: file.mimeType,
        dataUrl: file.dataUrl,
        sha256: file.sha256,
        createdBy: currentMember.uid,
        createdAt: new Date().toISOString(),
      };
      const nextIds = Array.from(new Set([...(targetReceipt.pageAssetIds || []), resolvedId]));
      const nextHashes = Array.from(new Set([...(targetReceipt.imageHashes || []), file.sha256]));
      const updatedReceipt: ReceiptRecord = {
        ...targetReceipt,
        pageAssetIds: nextIds,
        imageHashes: nextHashes,
        updatedAt: new Date().toISOString(),
      };

      if (isPreviewMode) {
        try {
          const rawAssets = localStorage.getItem(PREVIEW_ASSETS_STORAGE_KEY);
          const map = rawAssets ? (JSON.parse(rawAssets) as Record<string, ReceiptImageAsset>) : {};
          map[resolvedId] = nextAsset;
          localStorage.setItem(PREVIEW_ASSETS_STORAGE_KEY, JSON.stringify(map));
        } catch {
          // ignore
        }
        commitPreview((prev) => ({
          ...prev,
          receipts: prev.receipts.map((r) => (r.id === receiptId ? updatedReceipt : r)),
        }));
      } else {
        await replaceReceiptAssetCloud(household.id, nextAsset);
        const linkedTx = transactions.find((t) => t.id === updatedReceipt.linkedTransactionId);
        if (linkedTx) {
          await saveReceiptBundleCloud(household.id, {
            receipt: updatedReceipt,
            assets: [],
            linkedTx,
            isNew: false,
          });
        }
      }
      pushToast('Receipt image updated.', 'success');
    },
    [household, currentMember, isStaff, receipts, transactions, isPreviewMode, commitPreview, pushToast]
  );

  const addCustomCategory = useCallback(
    async (name: string, group: ProductCategoryGroup): Promise<boolean> => {
      if (!household || !currentMember || !isAdmin) {
        pushToast('Only household admins can manage product categories.', 'warning');
        return false;
      }
      const check = validateNewCategoryName(name, productCategories);
      if (!check.valid) {
        pushToast(check.error || 'Invalid category name.', 'warning');
        return false;
      }
      const record: CustomCategoryRecord = {
        id: makeSafeId('catg'),
        name: name.trim(),
        group,
        createdBy: currentMember.uid,
        createdAt: new Date().toISOString(),
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          customCategories: [...prev.customCategories, record],
        }));
      } else {
        await addCustomCategoryCloud(household.id, record);
      }
      pushToast(`Category "${record.name}" added.`, 'success');
      return true;
    },
    [household, currentMember, isAdmin, productCategories, isPreviewMode, commitPreview, pushToast]
  );

  const removeCustomCategory = useCallback(
    async (categoryId: string) => {
      if (!household || !isAdmin) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          customCategories: prev.customCategories.filter((c) => c.id !== categoryId),
        }));
      } else {
        await deleteCustomCategoryCloud(household.id, categoryId);
      }
      pushToast('Custom category removed.', 'info');
    },
    [household, isAdmin, isPreviewMode, commitPreview, pushToast]
  );

  const saveCatalogProduct: HomeBaseContextValue['saveCatalogProduct'] = useCallback(
    async (raw) => {
      if (!household || !currentMember || isStaff) return null;
      const isNew = !raw.id;
      const prod: CatalogProduct = {
        ...raw,
        id: raw.id || makeSafeId('cprod'),
        imageUrl: raw.imageUrl || mapCategoryToDefaultImage(raw.category),
        isCustom: raw.isCustom ?? isNew,
        createdBy: currentMember.uid,
        updatedAt: new Date().toISOString(),
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          catalogProducts: prev.catalogProducts.some((p) => p.id === prod.id)
            ? prev.catalogProducts.map((p) => (p.id === prod.id ? prod : p))
            : [prod, ...prev.catalogProducts],
        }));
      } else {
        await upsertCatalogProductCloud(household.id, prod, currentMember.uid, isNew);
      }
      pushToast(`"${prod.name}" saved to household catalogue.`, 'success');
      return prod;
    },
    [household, currentMember, isStaff, isPreviewMode, commitPreview, pushToast]
  );

  const toggleCatalogProductActive = useCallback(
    async (productId: string, nextActive: boolean) => {
      if (!household || !currentMember || !isAdmin) return;
      const target = catalogProducts.find((p) => p.id === productId);
      if (!target) return;
      const updated: CatalogProduct = {
        ...target,
        isActive: nextActive,
        updatedAt: new Date().toISOString(),
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          catalogProducts: prev.catalogProducts.some((p) => p.id === productId)
            ? prev.catalogProducts.map((p) => (p.id === productId ? updated : p))
            : [updated, ...prev.catalogProducts],
        }));
      } else {
        await upsertCatalogProductCloud(household.id, updated, currentMember.uid, false);
      }
      pushToast(`${target.name} ${nextActive ? 'restored to' : 'hidden from'} active catalogue.`, 'info');
    },
    [household, currentMember, isAdmin, catalogProducts, isPreviewMode, commitPreview, pushToast]
  );

  const saveBudget: HomeBaseContextValue['saveBudget'] = useCallback(
    async (raw) => {
      if (!household || !currentMember || !isAdmin) return;
      const isNew = !raw.id;
      const id = raw.id || makeSafeId('bud');
      const budget: Budget = {
        ...raw,
        id,
        createdBy: currentMember.uid,
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          budgets: isNew ? [budget, ...prev.budgets] : prev.budgets.map((b) => (b.id === id ? budget : b)),
        }));
      } else {
        await upsertBudgetCloud(household.id, budget, isNew);
      }
      pushToast(`Budget "${budget.name}" saved.`, 'success');
    },
    [household, currentMember, isAdmin, isPreviewMode, commitPreview, pushToast]
  );

  const removeBudget = useCallback(
    async (budgetId: string) => {
      if (!household || !isAdmin) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          budgets: prev.budgets.filter((b) => b.id !== budgetId),
        }));
      } else {
        await deleteBudgetCloud(household.id, budgetId);
      }
      pushToast('Budget deleted.', 'info');
    },
    [household, isAdmin, isPreviewMode, commitPreview, pushToast]
  );

  const saveRecurringPayment: HomeBaseContextValue['saveRecurringPayment'] = useCallback(
    async (raw) => {
      if (!household || !currentMember || isStaff) return;
      const isNew = !raw.id;
      const id = raw.id || makeSafeId('rec');
      const rec: RecurringPayment = {
        ...raw,
        id,
        createdBy: currentMember.uid,
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          recurringPayments: isNew
            ? [rec, ...prev.recurringPayments]
            : prev.recurringPayments.map((r) => (r.id === id ? rec : r)),
        }));
      } else {
        await upsertRecurringCloud(household.id, rec, isNew);
      }
      pushToast(`Recurring payment "${rec.title}" saved.`, 'success');
    },
    [household, currentMember, isStaff, isPreviewMode, commitPreview, pushToast]
  );

  const logRecurringOccurrence = useCallback(
    async (recurringId: string) => {
      if (!household || !currentMember || isStaff) return;
      const rec = recurringPayments.find((r) => r.id === recurringId);
      if (!rec) return;
      const periodKey = rec.nextDueDate.slice(0, 10);
      if (rec.lastGeneratedPeriod === periodKey) {
        pushToast('This recurring payment cycle was already logged.', 'warning');
        return;
      }
      const nextDue = computeNextDueDate(rec.nextDueDate, rec.frequency);
      const updatedRec: RecurringPayment = {
        ...rec,
        lastGeneratedPeriod: periodKey,
        nextDueDate: nextDue,
      };
      await saveTransaction({
        title: rec.title,
        amount: rec.amount,
        type: rec.type,
        category: rec.category,
        date: periodKey,
        paymentMethod: rec.paymentMethod || 'Bank Transfer',
        description: `Recurring ${rec.frequency} entry`,
      });
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          recurringPayments: prev.recurringPayments.map((r) => (r.id === rec.id ? updatedRec : r)),
        }));
      } else {
        await upsertRecurringCloud(household.id, updatedRec, false);
      }
    },
    [household, currentMember, isStaff, recurringPayments, saveTransaction, isPreviewMode, commitPreview, pushToast]
  );

  const saveSavingsGoal: HomeBaseContextValue['saveSavingsGoal'] = useCallback(
    async (raw) => {
      if (!household || !currentMember || isStaff) return;
      const isNew = !raw.id;
      const id = raw.id || makeSafeId('goal');
      const existingGoal = savingsGoals.find((g) => g.id === id);
      const goal: SavingsGoal = {
        ...raw,
        id,
        contributions: existingGoal?.contributions || [],
        createdBy: existingGoal?.createdBy || currentMember.uid,
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          savingsGoals: isNew
            ? [goal, ...prev.savingsGoals]
            : prev.savingsGoals.map((g) => (g.id === id ? goal : g)),
        }));
      } else {
        await upsertSavingsGoalCloud(household.id, goal, isNew);
      }
      pushToast(`Savings goal "${goal.name}" saved.`, 'success');
    },
    [household, currentMember, isStaff, savingsGoals, isPreviewMode, commitPreview, pushToast]
  );

  const recordSavingsMovement = useCallback(
    async (goalId: string, amount: number, type: 'deposit' | 'withdrawal', note?: string) => {
      if (!household || !currentMember || isStaff || amount <= 0) return;
      const goal = savingsGoals.find((g) => g.id === goalId);
      if (!goal) return;
      const nextAmount =
        type === 'deposit' ? goal.currentAmount + amount : Math.max(0, goal.currentAmount - amount);
      const updated: SavingsGoal = {
        ...goal,
        currentAmount: nextAmount,
        contributions: [
          ...goal.contributions,
          {
            id: makeSafeId('sc'),
            amount,
            type,
            memberName: currentMember.displayName,
            date: new Date().toISOString().slice(0, 10),
            note,
          },
        ].slice(-50),
      };
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          savingsGoals: prev.savingsGoals.map((g) => (g.id === goalId ? updated : g)),
        }));
      } else {
        await upsertSavingsGoalCloud(household.id, updated, false);
      }

      if (type === 'deposit' && nextAmount >= goal.targetAmount && goal.currentAmount < goal.targetAmount) {
        await recordActivityAndNotify(
          {
            action: 'Savings milestone reached',
            category: 'finance',
            summary: `Reached 100% of "${goal.name}" (${formatCurrency(goal.targetAmount, household.currency)}).`,
            isFinancial: true,
          },
          {
            title: `Goal Reached: ${goal.name}`,
            message: `Your family reached the ${formatCurrency(goal.targetAmount, household.currency)} target!`,
            type: 'savings',
            targetRole: 'non_staff',
            actionView: 'savings',
          }
        );
      }
      pushToast(type === 'deposit' ? 'Contribution added to savings goal.' : 'Withdrawal recorded.', 'success');
    },
    [household, currentMember, isStaff, savingsGoals, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const inviteHouseholdUser: HomeBaseContextValue['inviteHouseholdUser'] = useCallback(
    async ({ email, displayName, role, permissions }) => {
      if (!household || !currentMember || !isAdmin) {
        throw new Error('Only an active household admin can invite members.');
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || cleanEmail.length < 3 || !cleanEmail.includes('@')) {
        throw new Error('Please enter a valid email address.');
      }
      const alreadyExists = members.some(
        (m) => m.email.trim().toLowerCase() === cleanEmail && m.status !== 'suspended'
      );
      if (alreadyExists) {
        throw new Error(`${cleanEmail} is already in this household or has a pending invitation.`);
      }

      const perms = sanitizeMemberPermissions(permissions, role);
      const invite: HouseholdInvite = {
        id: makeSafeId('inv'),
        householdId: household.id,
        householdName: household.name,
        email: cleanEmail,
        displayName: displayName.trim() || cleanEmail.split('@')[0],
        role,
        permissions: perms,
        status: 'pending',
        invitedBy: currentMember.uid,
        createdAt: new Date().toISOString(),
      };
      if (isPreviewMode) {
        const previewMember: HouseholdMember = {
          id: invite.id,
          uid: invite.id,
          email: invite.email,
          displayName: invite.displayName || 'Invited Member',
          role,
          permissions: perms,
          status: 'invited',
          invitedBy: invite.id,
          createdAt: new Date().toISOString(),
        };
        commitPreview((prev) => ({
          ...prev,
          invites: [invite, ...(prev.invites ?? [])],
          members: [...prev.members, previewMember],
        }));
      } else {
        await createInviteAndMemberCloud(household.id, invite);
      }
      try {
        await recordActivityAndNotify({
          action: 'Invited household member',
          category: 'family',
          summary: `Invited ${invite.displayName} (${invite.email}) as ${role === 'staff' ? 'Household Staff' : 'Family Member'}.`,
          isFinancial: false,
        });
      } catch (logErr) {
        console.error(logErr);
      }
      pushToast(`${invite.displayName} saved to household and invitation created.`, 'success');
      return invite;
    },
    [household, currentMember, isAdmin, members, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const updateMemberAccess: HomeBaseContextValue['updateMemberAccess'] = useCallback(
    async (memberId, role, permissions, status) => {
      if (!household || !isAdmin) return;
      const target = members.find((m) => m.uid === memberId || m.id === memberId);
      const nextStatus = target?.status === 'invited' && status === 'active' ? 'invited' : status;
      const safePerms = sanitizeMemberPermissions(permissions, role);
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          members: prev.members.map((m) =>
            m.uid === memberId || m.id === memberId
              ? { ...m, role, permissions: safePerms, status: nextStatus }
              : m
          ),
          invites: (prev.invites ?? []).map((inv) =>
            inv.id === memberId || inv.id === target?.invitedBy
              ? {
                  ...inv,
                  role: role === 'staff' ? 'staff' : 'member',
                  permissions: safePerms,
                }
              : inv
          ),
        }));
      } else {
        await updateMemberRoleCloud(household.id, memberId, {
          role,
          permissions: safePerms,
          status: nextStatus,
          ...(target?.status === 'invited'
            ? {
                fallbackMember: {
                  email: target.email,
                  displayName: target.displayName,
                  invitedBy: target.invitedBy || target.id,
                },
              }
            : {}),
        });
        if (target?.status === 'invited') {
          const inviteId = target.invitedBy || target.id;
          try {
            await updateInviteCloud(inviteId, {
              role: role === 'staff' ? 'staff' : 'member',
              permissions: safePerms,
            });
          } catch {
            // Ignore if linked invite already deleted or accepted
          }
        }
      }
      pushToast('Member permissions updated.', 'success');
    },
    [household, isAdmin, members, isPreviewMode, commitPreview, pushToast]
  );

  const removeMember = useCallback(
    async (memberId: string) => {
      if (!household || !currentMember || !isAdmin) return;
      if (memberId === currentMember.uid) {
        pushToast('You cannot remove your own admin account.', 'warning');
        return;
      }
      const target = members.find((m) => m.uid === memberId || m.id === memberId);
      if (!target) return;
      const linkedInviteIds = findLinkedInviteIds(target, invites);

      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          members: prev.members.filter((m) => m.uid !== memberId && m.id !== memberId),
          invites: (prev.invites ?? []).filter((inv) => !linkedInviteIds.includes(inv.id)),
        }));
      } else {
        await removeMemberCloud(household.id, target.id || memberId, linkedInviteIds);
      }

      try {
        await recordActivityAndNotify({
          action: 'Removed household member',
          category: 'family',
          summary: `Removed ${target.displayName} (${target.email}) from ${household.name}.`,
          isFinancial: false,
        });
      } catch (logErr) {
        console.error(logErr);
      }
      pushToast(`${target.displayName} removed from the household.`, 'info');
    },
    [household, currentMember, isAdmin, members, invites, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const revokeInvite = useCallback(
    async (inviteId: string) => {
      if (!household || !currentMember || !isAdmin) return;
      const targetInv = invites.find((i) => i.id === inviteId);
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          invites: (prev.invites ?? []).filter((inv) => inv.id !== inviteId),
          members: prev.members.filter(
            (m) => !(m.status === 'invited' && (m.id === inviteId || m.invitedBy === inviteId))
          ),
        }));
      } else {
        await revokeInviteCloud(household.id, inviteId);
      }
      if (targetInv) {
        try {
          await recordActivityAndNotify({
            action: 'Revoked invitation',
            category: 'family',
            summary: `Revoked invitation for ${targetInv.displayName || targetInv.email}.`,
            isFinancial: false,
          });
        } catch (logErr) {
          console.error(logErr);
        }
      }
      pushToast('Invitation revoked and removed.', 'info');
    },
    [household, currentMember, isAdmin, invites, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const updateHouseholdSettings: HomeBaseContextValue['updateHouseholdSettings'] = useCallback(
    async (updates) => {
      if (!household) return;
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          household: { ...prev.household, ...updates },
        }));
      } else {
        if (!isAdmin) return;
        await updateHouseholdCloud(household.id, updates);
      }
      pushToast('Settings saved.', 'success');
    },
    [household, isPreviewMode, isAdmin, commitPreview, pushToast]
  );

  const markNotificationRead = useCallback(
    async (notifId: string) => {
      if (!household || !currentMember) return;
      const notif = notifications.find((n) => n.id === notifId);
      if (!notif || notif.readBy.includes(currentMember.uid)) return;
      const nextReadBy = [...notif.readBy, currentMember.uid];
      if (isPreviewMode) {
        commitPreview((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => (n.id === notifId ? { ...n, readBy: nextReadBy } : n)),
        }));
      } else {
        await markNotificationReadCloud(household.id, notifId, nextReadBy);
      }
    },
    [household, currentMember, notifications, isPreviewMode, commitPreview]
  );

  const value: HomeBaseContextValue = {
    mode,
    isCloudMode,
    authUser,
    pendingInvites,
    household,
    currentMember,
    members,
    invites,
    inventory,
    inventoryHistory,
    scans,
    shoppingList,
    transactions,
    receipts,
    catalogProducts,
    customCategories,
    productCategories,
    learnedMatches,
    budgets,
    recurringPayments,
    savingsGoals,
    notifications,
    activityLogs,
    activeView,
    setActiveView,
    widgets,
    updateWidgets,
    toasts,
    pushToast,
    dismissToast,
    signInWithGoogle,
    signOutUser,
    enterPreviewMode,
    switchPreviewMember,
    completeOnboarding,
    acceptInvite,
    joinHouseholdByCode,
    refreshPendingInvites,
    can,
    isStaff,
    isAdmin,
    saveInventoryItem,
    adjustInventoryQuantity,
    recordInventoryConsumption,
    markInventoryUnavailable,
    deleteInventoryItem,
    recordScanSession,
    confirmMissingFromScan,
    addShoppingItem,
    updateShoppingItem,
    moveShoppingItemPlace,
    bulkMoveShoppingPlace,
    bulkCompleteShoppingPurchase,
    bulkRemoveShoppingItems,
    clearCompletedShopping,
    removeShoppingItem,
    completeShoppingPurchase,
    saveTransaction,
    removeTransaction,
    saveScannedReceipt,
    updateReceiptRecord,
    deleteReceiptRecord,
    loadReceiptAssets,
    replaceReceiptAsset,
    addCustomCategory,
    removeCustomCategory,
    saveCatalogProduct,
    toggleCatalogProductActive,
    saveBudget,
    removeBudget,
    saveRecurringPayment,
    logRecurringOccurrence,
    saveSavingsGoal,
    recordSavingsMovement,
    inviteHouseholdUser,
    updateMemberAccess,
    removeMember,
    revokeInvite,
    updateHouseholdSettings,
    markNotificationRead,
    lowStockPromptItem,
    dismissLowStockPrompt: () => setLowStockPromptItem(null),
  };

  return <HomeBaseContext.Provider value={value}>{children}</HomeBaseContext.Provider>;
};

export function useHomeBase() {
  const ctx = useContext(HomeBaseContext);
  if (!ctx) throw new Error('useHomeBase must be used within HomeBaseProvider');
  return ctx;
}
