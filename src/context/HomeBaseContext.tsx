import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  acceptHouseholdInvite,
  addActivityLogCloud,
  addInventoryHistoryCloud,
  addNotificationCloud,
  checkPendingInvites,
  createHouseholdCloud,
  createInviteAndMemberCloud,
  deleteBudgetCloud,
  deleteInventoryCloud,
  deleteShoppingItemCloud,
  deleteTransactionCloud,
  ensureUserProfile,
  fetchInviteByIdCloud,
  makeSafeId,
  markNotificationReadCloud,
  removeMemberCloud,
  revokeInviteCloud,
  sanitizeMemberPermissions,
  saveScanSessionCloud,
  updateHouseholdCloud,
  updateInviteCloud,
  updateMemberRoleCloud,
  upsertBudgetCloud,
  upsertInventoryCloud,
  upsertRecurringCloud,
  upsertSavingsGoalCloud,
  upsertShoppingItemCloud,
  upsertTransactionCloud,
} from '../lib/firestoreService';
import { createPreviewHouseholdDataset, createStarterKitchenItems, type HouseholdDataset } from '../data/sampleHousehold';
import {
  DEFAULT_PERMISSIONS_BY_ROLE,
  type ActivityLog,
  type Budget,
  type DashboardWidgetConfig,
  type Household,
  type HouseholdInvite,
  type HouseholdMember,
  type HouseholdNotification,
  type InventoryHistoryEntry,
  type InventoryItem,
  type MemberPermissions,
  type NavSection,
  type RecurringPayment,
  type SavingsGoal,
  type ScanSession,
  type ShoppingListItem,
  type Transaction,
  type UserRole,
} from '../types/homebase';
import { computeBudgetProgress, computeNextDueDate, formatCurrency } from '../utils/finance';
import { deduplicateHouseholdMembers, findLinkedInviteIds } from '../utils/family';
import { computeInventoryStatus, findDuplicateShoppingItem, mapCategoryToDefaultImage } from '../utils/inventory';

const PREVIEW_STORAGE_KEY = 'homebase_preview_workspace_v1';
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
  saveInventoryItem: (item: Omit<InventoryItem, 'id' | 'status' | 'updatedBy' | 'updatedByName' | 'updatedAt'> & { id?: string }) => Promise<void>;
  adjustInventoryQuantity: (itemId: string, delta: number, notes?: string) => Promise<void>;
  markInventoryUnavailable: (itemId: string, reason?: string) => Promise<void>;
  deleteInventoryItem: (itemId: string) => Promise<void>;
  recordScanSession: (scan: Omit<ScanSession, 'id' | 'scannedBy' | 'scannedByName' | 'scannedByRole' | 'createdAt'>) => Promise<ScanSession>;
  confirmMissingFromScan: (scanId: string, items: Array<{ name: string; category: string; estimatedPrice?: number; unit?: string }>) => Promise<void>;
  addShoppingItem: (item: {
    name: string;
    category: string;
    requiredQuantity: number;
    unit: string;
    estimatedPrice: number;
    priority: 'urgent' | 'high' | 'normal';
    source?: 'scanner' | 'inventory' | 'manual';
    inventoryItemId?: string;
    notes?: string;
  }) => Promise<void>;
  updateShoppingItem: (item: ShoppingListItem) => Promise<void>;
  removeShoppingItem: (itemId: string) => Promise<void>;
  completeShoppingPurchase: (params: {
    itemId: string;
    actualQuantity: number;
    actualPrice: number;
    paymentMethod: string;
    notes?: string;
  }) => Promise<void>;
  saveTransaction: (tx: Omit<Transaction, 'id' | 'recordedBy' | 'recordedByName'> & { id?: string }) => Promise<void>;
  removeTransaction: (txId: string) => Promise<void>;
  saveBudget: (budget: Omit<Budget, 'id' | 'createdBy'> & { id?: string }) => Promise<void>;
  removeBudget: (budgetId: string) => Promise<void>;
  saveRecurringPayment: (rec: Omit<RecurringPayment, 'id' | 'createdBy'> & { id?: string }) => Promise<void>;
  logRecurringOccurrence: (recurringId: string) => Promise<void>;
  saveSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'createdBy' | 'contributions'> & { id?: string }) => Promise<void>;
  recordSavingsMovement: (goalId: string, amount: number, type: 'deposit' | 'withdrawal', note?: string) => Promise<void>;
  inviteHouseholdUser: (payload: { email: string; displayName: string; role: 'member' | 'staff'; permissions?: MemberPermissions }) => Promise<HouseholdInvite | null>;
  updateMemberAccess: (memberId: string, role: UserRole, permissions: MemberPermissions, status: 'active' | 'invited' | 'suspended') => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  revokeInvite: (inviteId: string) => Promise<void>;
  updateHouseholdSettings: (updates: Partial<Pick<Household, 'name' | 'currency' | 'dateFormat' | 'language' | 'theme' | 'accentColor' | 'budgetAlertThresholds'>>) => Promise<void>;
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
    const base = loaded ?? createPreviewHouseholdDataset();
    const dataset: HouseholdDataset = {
      ...base,
      invites: base.invites ?? [],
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
            query(collection(db, 'households', hid, 'transactions'), limit(150)),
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
      const monthEnd = `${today.slice(0, 7)}-28`;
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
      const isNew = !raw.id;
      const id = raw.id || makeSafeId('inv');
      const status = computeInventoryStatus({
        quantity: raw.quantity,
        minStockLevel: raw.minStockLevel,
        expiryDate: raw.expiryDate,
      });
      const item: InventoryItem = {
        ...raw,
        id,
        imageUrl: raw.imageUrl || mapCategoryToDefaultImage(raw.category),
        status,
        updatedBy: currentMember.uid,
        updatedByName: currentMember.displayName,
        updatedAt: new Date().toISOString(),
      };
      const histEntry: InventoryHistoryEntry = {
        id: makeSafeId('ih'),
        productId: item.id,
        productName: item.name,
        action: isNew ? 'added' : 'edited',
        newQty: item.quantity,
        performedBy: currentMember.uid,
        performedByName: currentMember.displayName,
        notes: isNew ? 'Added to kitchen inventory' : 'Updated product details',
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
        action: isNew ? 'Added kitchen product' : 'Updated kitchen product',
        category: 'inventory',
        summary: `${item.name} (${item.quantity} ${item.unit})`,
        isFinancial: false,
      });
      pushToast(`${item.name} ${isNew ? 'added to' : 'updated in'} kitchen inventory.`, 'success');
    },
    [household, currentMember, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
  );

  const adjustInventoryQuantity = useCallback(
    async (itemId: string, delta: number, notes?: string) => {
      if (!household || !currentMember) return;
      const existingItem = inventory.find((i) => i.id === itemId);
      if (!existingItem) return;
      const nextQty = Math.max(0, Number((existingItem.quantity + delta).toFixed(2)));
      const nextStatus = computeInventoryStatus({
        quantity: nextQty,
        minStockLevel: existingItem.minStockLevel,
        expiryDate: existingItem.expiryDate,
      });
      const updated: InventoryItem = {
        ...existingItem,
        quantity: nextQty,
        estimatedValue: Number((nextQty * existingItem.purchasePrice).toFixed(2)),
        status: nextStatus,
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
        notes: notes || (delta > 0 ? 'Stock increased' : 'Used in kitchen'),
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

  const markInventoryUnavailable = useCallback(
    async (itemId: string, reason?: string) => {
      if (!household || !currentMember) return;
      const existingItem = inventory.find((i) => i.id === itemId);
      if (!existingItem) return;
      const updated: InventoryItem = {
        ...existingItem,
        quantity: 0,
        estimatedValue: 0,
        status: 'out_of_stock',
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
        notes: reason || 'Marked unavailable',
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
          action: 'Removed kitchen item',
          category: 'inventory',
          summary: `Removed ${existingItem.name} from kitchen inventory.`,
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
      const duplicate = findDuplicateShoppingItem(shoppingList, payload.name);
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
        pushToast(`Updated existing shopping item "${duplicate.name}" (+${payload.requiredQuantity}).`, 'info');
        return;
      }

      const newItem: ShoppingListItem = {
        id: makeSafeId('shop'),
        name: payload.name.trim(),
        category: payload.category,
        imageUrl: mapCategoryToDefaultImage(payload.category),
        requiredQuantity: payload.requiredQuantity,
        unit: payload.unit,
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
        summary: `Added ${newItem.name} (${newItem.requiredQuantity} ${newItem.unit}) to shopping list.`,
        isFinancial: false,
      });
      pushToast(`Added "${newItem.name}" to shopping list.`, 'success');
    },
    [household, currentMember, shoppingList, isPreviewMode, commitPreview, recordActivityAndNotify, pushToast]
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
        await addShoppingItem({
          name: item.name,
          category: invMatch?.category || item.category || 'Other kitchen supplies',
          requiredQuantity: invMatch ? Math.max(1, invMatch.minStockLevel) : 1,
          unit: invMatch?.unit || item.unit || 'units',
          estimatedPrice: invMatch?.purchasePrice || item.estimatedPrice || 2500,
          priority: 'urgent',
          source: 'scanner',
          inventoryItemId: invMatch?.id,
          notes: `Confirmed missing via AI Kitchen Scanner by ${currentMember.displayName}`,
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
    [household, currentMember, scans, inventory, isPreviewMode, commitPreview, addShoppingItem, recordActivityAndNotify]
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
    async ({ itemId, actualQuantity, actualPrice, paymentMethod, notes }) => {
      if (!household || !currentMember) return;
      const item = shoppingList.find((s) => s.id === itemId);
      if (!item) return;

      const today = new Date().toISOString().slice(0, 10);
      const updatedShopping: ShoppingListItem = {
        ...item,
        requiredQuantity: actualQuantity,
        actualPrice,
        status: 'purchased',
        purchasedBy: currentMember.uid,
        purchasedAt: new Date().toISOString(),
        notes: notes ?? item.notes,
      };

      // Update or create matching Kitchen Inventory item
      const matchedInv =
        (item.inventoryItemId && inventory.find((i) => i.id === item.inventoryItemId)) ||
        inventory.find((i) => i.name.toLowerCase() === item.name.toLowerCase());

      const unitPrice = actualQuantity > 0 ? Math.round(actualPrice / actualQuantity) : actualPrice;
      const nextInvQty = (matchedInv?.quantity ?? 0) + actualQuantity;
      const invId = matchedInv?.id || makeSafeId('inv');
      const nextInvItem: InventoryItem = {
        id: invId,
        name: matchedInv?.name || item.name,
        category: matchedInv?.category || item.category,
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
        notes: `Purchased from shopping list (${formatCurrency(actualPrice, household.currency)})`,
        createdAt: new Date().toISOString(),
      };

      // Create linked Household Transaction (only for non-staff)
      const expenseCategory = item.category.toLowerCase().includes('cleaning')
        ? 'Cleaning supplies'
        : 'Groceries';

      const newTx: Transaction = {
        id: makeSafeId('tx'),
        title: `Purchased ${item.name}`,
        amount: actualPrice,
        type: 'expense',
        category: expenseCategory,
        date: today,
        paymentMethod,
        description: `Restocked ${actualQuantity} ${item.unit} into kitchen inventory`,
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
        await upsertShoppingItemCloud(household.id, updatedShopping, false);
        await upsertInventoryCloud(household.id, nextInvItem, !matchedInv);
        await addInventoryHistoryCloud(household.id, invHist);
        if (!isStaff && can('recordExpenses')) {
          await upsertTransactionCloud(household.id, newTx, true);
        }
      }

      await recordActivityAndNotify({
        action: 'Completed shopping purchase',
        category: 'shopping',
        summary: `Purchased ${item.name} (${actualQuantity} ${item.unit}) for ${formatCurrency(actualPrice, household.currency)} and restocked inventory.`,
        isFinancial: true,
      });

      // Check budget alerts
      if (!isStaff) {
        const nextTxs = [newTx, ...transactions];
        for (const b of budgets) {
          const prog = computeBudgetProgress(b, nextTxs);
          if (prog.alertLevel === '90' || prog.alertLevel === '100' || prog.alertLevel === 'exceeded') {
            await recordActivityAndNotify(
              {
                action: 'Budget threshold reached',
                category: 'finance',
                summary: `${b.name} is at ${prog.percentage}% capacity.`,
                isFinancial: true,
              },
              {
                title: `${b.name} Alert (${prog.percentage}%)`,
                message: `Spending reached ${formatCurrency(prog.spent, household.currency)} of ${formatCurrency(b.amount, household.currency)}.`,
                type: 'budget',
                targetRole: 'non_staff',
                actionView: 'budget',
              }
            );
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
    markInventoryUnavailable,
    deleteInventoryItem,
    recordScanSession,
    confirmMissingFromScan,
    addShoppingItem,
    updateShoppingItem,
    removeShoppingItem,
    completeShoppingPurchase,
    saveTransaction,
    removeTransaction,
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
