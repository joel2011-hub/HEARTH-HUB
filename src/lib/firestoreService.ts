import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ActivityLog,
  Budget,
  CatalogProduct,
  CustomCategoryRecord,
  Household,
  HouseholdInvite,
  HouseholdMember,
  HouseholdNotification,
  InventoryHistoryEntry,
  InventoryItem,
  LearnedProductMatch,
  MemberPermissions,
  ReceiptImageAsset,
  ReceiptRecord,
  RecurringPayment,
  SavingsGoal,
  ScanSession,
  ShoppingListItem,
  Transaction,
  UserRole,
} from '../types/homebase';
import { DEFAULT_PERMISSIONS_BY_ROLE } from '../types/homebase';
import { sanitizeMemberPermissions } from '../utils/family';

export { sanitizeMemberPermissions };

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function upsertUserProfileDoc(
  user: { uid: string; email: string; displayName: string },
  defaultHouseholdId?: string
): Promise<void> {
  const ref = doc(db, 'users', user.uid);
  const safeDisplayName =
    (user.displayName || user.email?.split('@')[0] || 'Household User').trim().slice(0, 100) ||
    'Household User';
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 200);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      displayName: safeDisplayName,
      ...(defaultHouseholdId ? { defaultHouseholdId } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      uid: user.uid,
      email: safeEmail,
      displayName: safeDisplayName,
      ...(defaultHouseholdId ? { defaultHouseholdId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function ensureUserProfile(user: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<string | undefined> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const existing = await getDoc(ref);
    const savedHid = existing.exists()
      ? (existing.data().defaultHouseholdId as string | undefined)
      : undefined;

    let ownedHid: string | undefined;
    try {
      const snap = await getDocs(
        query(collection(db, 'households'), where('ownerId', '==', user.uid), limit(1))
      );
      ownedHid = snap.empty ? undefined : snap.docs[0].id;
    } catch {
      ownedHid = undefined;
    }

    const safeDisplayName =
      (user.displayName || user.email?.split('@')[0] || 'Household User').trim().slice(0, 100) ||
      'Household User';
    const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 200);

    // Verify saved defaultHouseholdId actually has an active member record for this user
    if (savedHid) {
      try {
        const memSnap = await getDoc(doc(db, 'households', savedHid, 'members', user.uid));
        if (memSnap.exists() && memSnap.data().status === 'active') {
          return savedHid;
        }
      } catch {
        // Ignore stale defaultHouseholdId if inaccessible
      }
    }

    // Recover if user already owns a household (e.g. after a prior interrupted onboarding write)
    if (ownedHid) {
      const ownedMemRef = doc(db, 'households', ownedHid, 'members', user.uid);
      const ownedMemSnap = await getDoc(ownedMemRef);
      if (!ownedMemSnap.exists()) {
        await setDoc(ownedMemRef, {
          uid: user.uid,
          email: safeEmail,
          displayName: safeDisplayName,
          role: 'admin',
          permissions: DEFAULT_PERMISSIONS_BY_ROLE.admin,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!ownedMemSnap.exists() || ownedMemSnap.data().status === 'active') {
        await upsertUserProfileDoc(user, ownedHid);
        return ownedHid;
      }
    }

    if (!existing.exists()) {
      await upsertUserProfileDoc(user);
    }
    return undefined;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function checkPendingInvites(email: string): Promise<HouseholdInvite[]> {
  const path = 'invites';
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, 'invites'),
      where('email', '==', cleanEmail),
      where('status', '==', 'pending'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as HouseholdInvite),
      id: d.id,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchInviteByIdCloud(inviteId: string): Promise<HouseholdInvite | null> {
  const cleanId = inviteId.trim();
  if (!cleanId) return null;
  const path = `invites/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'invites', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as HouseholdInvite;
    return { ...data, id: snap.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function acceptHouseholdInvite(
  invite: HouseholdInvite,
  user: { uid: string; email: string; displayName: string }
): Promise<void> {
  const path = `households/${invite.householdId}/members/${user.uid}`;
  try {
    const safeDisplayName =
      (user.displayName || invite.displayName || user.email?.split('@')[0] || 'Member')
        .trim()
        .slice(0, 100) || 'Member';
    const placeholderRef = doc(db, 'households', invite.householdId, 'members', invite.id);
    let placeholderExists = false;
    try {
      const placeholderSnap = await getDoc(placeholderRef);
      placeholderExists = placeholderSnap.exists() && placeholderSnap.data()?.status === 'invited';
    } catch {
      placeholderExists = false;
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'households', invite.householdId, 'members', user.uid), {
      uid: user.uid,
      email: user.email.trim().toLowerCase().slice(0, 200),
      displayName: safeDisplayName,
      role: invite.role,
      permissions: sanitizeMemberPermissions(invite.permissions, invite.role),
      status: 'active',
      invitedBy: invite.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'invites', invite.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    if (placeholderExists && invite.id !== user.uid) {
      batch.delete(placeholderRef);
    }
    await batch.commit();

    await upsertUserProfileDoc(user, invite.householdId);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createHouseholdCloud(params: {
  user: { uid: string; email: string; displayName: string };
  household: Household;
  starterInventory: InventoryItem[];
  initialBudget?: Budget;
}): Promise<void> {
  const { user, household, starterInventory, initialBudget } = params;
  const path = `households/${household.id}`;
  const safeDisplayName =
    (user.displayName || user.email?.split('@')[0] || 'Admin').trim().slice(0, 100) || 'Admin';
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 200);
  try {
    // 1. Create the household document first so member creation rule get(households/{hid}) succeeds.
    await setDoc(doc(db, 'households', household.id), {
      id: household.id,
      name: household.name.trim().slice(0, 100) || 'My HomeBase',
      currency: household.currency,
      dateFormat: household.dateFormat,
      language: household.language.slice(0, 20),
      theme: household.theme,
      accentColor: household.accentColor,
      ownerId: user.uid,
      budgetAlertThresholds: household.budgetAlertThresholds.slice(0, 6),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Create the owner's admin membership document next so subcollection rules exists(members/{uid}) pass.
    await setDoc(doc(db, 'households', household.id, 'members', user.uid), {
      uid: user.uid,
      email: safeEmail,
      displayName: safeDisplayName,
      role: 'admin',
      permissions: DEFAULT_PERMISSIONS_BY_ROLE.admin,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 3. Upsert user profile with defaultHouseholdId safely (works whether profile doc existed or not).
    await upsertUserProfileDoc(user, household.id);

    // 4. Commit starter inventory and initial budget now that members/{uid} is live on the server.
    const itemsToSeed = starterInventory.slice(0, 10);
    if (itemsToSeed.length > 0 || initialBudget) {
      const batch = writeBatch(db);
      for (const item of itemsToSeed) {
        batch.set(doc(db, 'households', household.id, 'inventory', item.id), {
          ...(item.productId ? { productId: item.productId.slice(0, 128) } : {}),
          name: item.name.slice(0, 120),
          ...(item.brand ? { brand: item.brand.slice(0, 100) } : {}),
          category: item.category.slice(0, 60),
          ...(item.availablePlaces?.length ? { availablePlaces: item.availablePlaces.slice(0, 2) } : {}),
          ...(item.preferredPlace ? { preferredPlace: item.preferredPlace } : {}),
          quantity: item.quantity,
          unit: item.unit.slice(0, 30),
          minStockLevel: item.minStockLevel,
          purchasePrice: item.purchasePrice,
          estimatedValue: item.estimatedValue,
          ...(item.purchaseDate ? { purchaseDate: item.purchaseDate.slice(0, 32) } : {}),
          ...(item.expiryDate ? { expiryDate: item.expiryDate.slice(0, 32) } : {}),
          status: item.status,
          ...(item.imageUrl ? { imageUrl: item.imageUrl.slice(0, 500) } : {}),
          ...(item.notes ? { notes: item.notes.slice(0, 500) } : {}),
          ...(item.lastChangeReason ? { lastChangeReason: item.lastChangeReason.slice(0, 120) } : {}),
          updatedBy: user.uid,
          updatedByName: safeDisplayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (initialBudget) {
        batch.set(doc(db, 'households', household.id, 'budgets', initialBudget.id), {
          name: initialBudget.name.slice(0, 100),
          amount: initialBudget.amount,
          period: initialBudget.period,
          category: initialBudget.category.slice(0, 60),
          startDate: initialBudget.startDate.slice(0, 32),
          endDate: initialBudget.endDate.slice(0, 32),
          alertThresholds: initialBudget.alertThresholds.slice(0, 6),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateHouseholdCloud(
  householdId: string,
  updates: Partial<Pick<Household, 'name' | 'currency' | 'dateFormat' | 'language' | 'theme' | 'accentColor' | 'budgetAlertThresholds'>>
): Promise<void> {
  const path = `households/${householdId}`;
  try {
    await updateDoc(doc(db, 'households', householdId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function upsertInventoryCloud(
  householdId: string,
  item: InventoryItem,
  isNew: boolean
): Promise<void> {
  const path = `households/${householdId}/inventory/${item.id}`;
  try {
    const payload = {
      ...(item.productId ? { productId: item.productId.slice(0, 128) } : {}),
      name: item.name.slice(0, 120),
      ...(item.brand ? { brand: item.brand.slice(0, 100) } : {}),
      category: item.category.slice(0, 60),
      ...(item.availablePlaces?.length ? { availablePlaces: item.availablePlaces.slice(0, 2) } : {}),
      ...(item.preferredPlace ? { preferredPlace: item.preferredPlace } : {}),
      quantity: item.quantity,
      unit: item.unit.slice(0, 30),
      minStockLevel: item.minStockLevel,
      purchasePrice: item.purchasePrice,
      estimatedValue: item.estimatedValue,
      ...(item.purchaseDate ? { purchaseDate: item.purchaseDate } : {}),
      ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}),
      status: item.status,
      ...(item.imageUrl ? { imageUrl: item.imageUrl.slice(0, 500) } : {}),
      ...(item.barcode ? { barcode: item.barcode.slice(0, 64) } : {}),
      ...(item.notes ? { notes: item.notes.slice(0, 500) } : {}),
      ...(item.lastChangeReason ? { lastChangeReason: item.lastChangeReason.slice(0, 120) } : {}),
      updatedBy: item.updatedBy,
      updatedByName: (item.updatedByName || 'Member').slice(0, 100),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'inventory', item.id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'inventory', item.id), payload);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteInventoryCloud(householdId: string, itemId: string): Promise<void> {
  const path = `households/${householdId}/inventory/${itemId}`;
  try {
    await deleteDoc(doc(db, 'households', householdId, 'inventory', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addInventoryHistoryCloud(householdId: string, entry: InventoryHistoryEntry): Promise<void> {
  const path = `households/${householdId}/inventoryHistory/${entry.id}`;
  try {
    await setDoc(doc(db, 'households', householdId, 'inventoryHistory', entry.id), {
      productId: entry.productId,
      productName: entry.productName.slice(0, 120),
      action: entry.action,
      ...(typeof entry.delta === 'number' ? { delta: entry.delta } : {}),
      ...(typeof entry.previousQty === 'number' ? { previousQty: entry.previousQty } : {}),
      ...(typeof entry.newQty === 'number' ? { newQty: entry.newQty } : {}),
      performedBy: entry.performedBy,
      performedByName: entry.performedByName.slice(0, 100),
      ...(entry.notes ? { notes: entry.notes.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveScanSessionCloud(householdId: string, scan: ScanSession, isNew: boolean): Promise<void> {
  const path = `households/${householdId}/scans/${scan.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'scans', scan.id), {
        scannedBy: scan.scannedBy,
        scannedByName: scan.scannedByName.slice(0, 100),
        scannedByRole: scan.scannedByRole,
        mode: scan.mode,
        summary: scan.summary.slice(0, 600),
        detectedItems: scan.detectedItems.slice(0, 50),
        partiallyHidden: scan.partiallyHidden.slice(0, 50),
        uncertainItems: scan.uncertainItems.slice(0, 50),
        suspectedMissing: scan.suspectedMissing.slice(0, 50),
        confirmedMissing: scan.confirmedMissing.slice(0, 50),
        status: scan.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'scans', scan.id), {
        confirmedMissing: scan.confirmedMissing.slice(0, 50),
        status: scan.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function upsertShoppingItemCloud(
  householdId: string,
  item: ShoppingListItem,
  isNew: boolean
): Promise<void> {
  const path = `households/${householdId}/shoppingList/${item.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'shoppingList', item.id), {
        ...(item.productId ? { productId: item.productId.slice(0, 128) } : {}),
        name: item.name.slice(0, 120),
        ...(item.brand ? { brand: item.brand.slice(0, 100) } : {}),
        category: item.category.slice(0, 60),
        shoppingPlace: item.shoppingPlace || 'SUPERMARKET',
        ...(item.imageUrl ? { imageUrl: item.imageUrl.slice(0, 500) } : {}),
        requiredQuantity: item.requiredQuantity,
        unit: item.unit.slice(0, 30),
        estimatedPrice: item.estimatedPrice,
        priority: item.priority,
        status: item.status,
        addedBy: item.addedBy,
        addedByName: item.addedByName.slice(0, 100),
        source: item.source,
        ...(item.inventoryItemId ? { inventoryItemId: item.inventoryItemId } : {}),
        ...(item.notes ? { notes: item.notes.slice(0, 400) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'shoppingList', item.id), {
        ...(item.productId ? { productId: item.productId.slice(0, 128) } : {}),
        name: item.name.slice(0, 120),
        ...(item.brand ? { brand: item.brand.slice(0, 100) } : {}),
        category: item.category.slice(0, 60),
        shoppingPlace: item.shoppingPlace || 'SUPERMARKET',
        requiredQuantity: item.requiredQuantity,
        estimatedPrice: item.estimatedPrice,
        ...(typeof item.actualPrice === 'number' ? { actualPrice: item.actualPrice } : {}),
        priority: item.priority,
        status: item.status,
        ...(item.notes ? { notes: item.notes.slice(0, 400) } : {}),
        ...(item.purchasedBy ? { purchasedBy: item.purchasedBy } : {}),
        ...(item.purchasedAt ? { purchasedAt: item.purchasedAt } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteShoppingItemCloud(householdId: string, itemId: string): Promise<void> {
  const path = `households/${householdId}/shoppingList/${itemId}`;
  try {
    await deleteDoc(doc(db, 'households', householdId, 'shoppingList', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function bulkUpdateShoppingPlaceCloud(
  householdId: string,
  items: ShoppingListItem[],
  nextPlace: 'MARKET' | 'SUPERMARKET'
): Promise<void> {
  if (items.length === 0) return;
  const path = `households/${householdId}/shoppingList`;
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 100)) {
      batch.update(doc(db, 'households', householdId, 'shoppingList', item.id), {
        shoppingPlace: nextPlace,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function bulkDeleteShoppingItemsCloud(
  householdId: string,
  itemIds: string[]
): Promise<void> {
  if (itemIds.length === 0) return;
  const path = `households/${householdId}/shoppingList`;
  try {
    const batch = writeBatch(db);
    for (const itemId of itemIds.slice(0, 100)) {
      batch.delete(doc(db, 'households', householdId, 'shoppingList', itemId));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function completeShoppingPurchaseCloud(
  householdId: string,
  params: {
    shoppingItem: ShoppingListItem;
    inventoryItem: InventoryItem;
    isNewInventory: boolean;
    historyEntry: InventoryHistoryEntry;
    transaction?: Transaction;
  }
): Promise<void> {
  const { shoppingItem, inventoryItem, isNewInventory, historyEntry, transaction } = params;
  const path = `households/${householdId}/shoppingList/${shoppingItem.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'households', householdId, 'shoppingList', shoppingItem.id), {
      shoppingPlace: shoppingItem.shoppingPlace || 'SUPERMARKET',
      requiredQuantity: shoppingItem.requiredQuantity,
      ...(typeof shoppingItem.actualPrice === 'number' ? { actualPrice: shoppingItem.actualPrice } : {}),
      status: shoppingItem.status,
      ...(shoppingItem.notes ? { notes: shoppingItem.notes.slice(0, 400) } : {}),
      ...(shoppingItem.purchasedBy ? { purchasedBy: shoppingItem.purchasedBy } : {}),
      ...(shoppingItem.purchasedAt ? { purchasedAt: shoppingItem.purchasedAt } : {}),
      updatedAt: serverTimestamp(),
    });

    const invRef = doc(db, 'households', householdId, 'inventory', inventoryItem.id);
    const invPayload = {
      ...(inventoryItem.productId ? { productId: inventoryItem.productId.slice(0, 128) } : {}),
      name: inventoryItem.name.slice(0, 120),
      ...(inventoryItem.brand ? { brand: inventoryItem.brand.slice(0, 100) } : {}),
      category: inventoryItem.category.slice(0, 60),
      ...(inventoryItem.availablePlaces?.length
        ? { availablePlaces: inventoryItem.availablePlaces.slice(0, 2) }
        : {}),
      ...(inventoryItem.preferredPlace ? { preferredPlace: inventoryItem.preferredPlace } : {}),
      quantity: inventoryItem.quantity,
      unit: inventoryItem.unit.slice(0, 30),
      minStockLevel: inventoryItem.minStockLevel,
      purchasePrice: inventoryItem.purchasePrice,
      estimatedValue: inventoryItem.estimatedValue,
      ...(inventoryItem.purchaseDate ? { purchaseDate: inventoryItem.purchaseDate } : {}),
      ...(inventoryItem.expiryDate ? { expiryDate: inventoryItem.expiryDate } : {}),
      status: inventoryItem.status,
      ...(inventoryItem.imageUrl ? { imageUrl: inventoryItem.imageUrl.slice(0, 500) } : {}),
      ...(inventoryItem.barcode ? { barcode: inventoryItem.barcode.slice(0, 64) } : {}),
      ...(inventoryItem.notes ? { notes: inventoryItem.notes.slice(0, 500) } : {}),
      ...(inventoryItem.lastChangeReason ? { lastChangeReason: inventoryItem.lastChangeReason.slice(0, 120) } : {}),
      updatedBy: inventoryItem.updatedBy,
      updatedByName: (inventoryItem.updatedByName || 'Member').slice(0, 100),
      updatedAt: serverTimestamp(),
    };
    if (isNewInventory) {
      batch.set(invRef, {
        ...invPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(invRef, invPayload);
    }

    batch.set(doc(db, 'households', householdId, 'inventoryHistory', historyEntry.id), {
      productId: historyEntry.productId,
      productName: historyEntry.productName.slice(0, 120),
      action: historyEntry.action,
      ...(typeof historyEntry.delta === 'number' ? { delta: historyEntry.delta } : {}),
      ...(typeof historyEntry.previousQty === 'number' ? { previousQty: historyEntry.previousQty } : {}),
      ...(typeof historyEntry.newQty === 'number' ? { newQty: historyEntry.newQty } : {}),
      performedBy: historyEntry.performedBy,
      performedByName: historyEntry.performedByName.slice(0, 100),
      ...(historyEntry.notes ? { notes: historyEntry.notes.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
    });

    if (transaction) {
      batch.set(doc(db, 'households', householdId, 'transactions', transaction.id), {
        title: transaction.title.slice(0, 140),
        amount: transaction.amount,
        type: transaction.type,
        category: transaction.category.slice(0, 60),
        ...(transaction.shoppingPlace ? { shoppingPlace: transaction.shoppingPlace } : {}),
        ...(transaction.receiptId ? { receiptId: transaction.receiptId.slice(0, 128) } : {}),
        date: transaction.date,
        paymentMethod: transaction.paymentMethod.slice(0, 50),
        ...(transaction.description ? { description: transaction.description.slice(0, 500) } : {}),
        ...(transaction.receiptRef ? { receiptRef: transaction.receiptRef.slice(0, 300) } : {}),
        ...(transaction.relatedShoppingItemId ? { relatedShoppingItemId: transaction.relatedShoppingItemId } : {}),
        recordedBy: transaction.recordedBy,
        recordedByName: transaction.recordedByName.slice(0, 100),
        auditTrail: (transaction.auditTrail || []).slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertTransactionCloud(
  householdId: string,
  tx: Transaction,
  isNew: boolean
): Promise<void> {
  const path = `households/${householdId}/transactions/${tx.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'transactions', tx.id), {
        title: tx.title.slice(0, 140),
        amount: tx.amount,
        type: tx.type,
        category: tx.category.slice(0, 60),
        ...(tx.shoppingPlace ? { shoppingPlace: tx.shoppingPlace } : {}),
        ...(tx.receiptId ? { receiptId: tx.receiptId.slice(0, 128) } : {}),
        date: tx.date,
        paymentMethod: tx.paymentMethod.slice(0, 50),
        ...(tx.description ? { description: tx.description.slice(0, 500) } : {}),
        ...(tx.receiptRef ? { receiptRef: tx.receiptRef.slice(0, 300) } : {}),
        ...(tx.relatedShoppingItemId ? { relatedShoppingItemId: tx.relatedShoppingItemId } : {}),
        recordedBy: tx.recordedBy,
        recordedByName: tx.recordedByName.slice(0, 100),
        auditTrail: (tx.auditTrail || []).slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'transactions', tx.id), {
        title: tx.title.slice(0, 140),
        amount: tx.amount,
        type: tx.type,
        category: tx.category.slice(0, 60),
        ...(tx.shoppingPlace ? { shoppingPlace: tx.shoppingPlace } : {}),
        ...(tx.receiptId ? { receiptId: tx.receiptId.slice(0, 128) } : {}),
        date: tx.date,
        paymentMethod: tx.paymentMethod.slice(0, 50),
        ...(tx.description ? { description: tx.description.slice(0, 500) } : {}),
        ...(tx.receiptRef ? { receiptRef: tx.receiptRef.slice(0, 300) } : {}),
        auditTrail: (tx.auditTrail || []).slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTransactionCloud(householdId: string, txId: string): Promise<void> {
  const path = `households/${householdId}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'households', householdId, 'transactions', txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertBudgetCloud(householdId: string, budget: Budget, isNew: boolean): Promise<void> {
  const path = `households/${householdId}/budgets/${budget.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'budgets', budget.id), {
        name: budget.name.slice(0, 100),
        amount: budget.amount,
        period: budget.period,
        category: budget.category.slice(0, 60),
        startDate: budget.startDate,
        endDate: budget.endDate,
        alertThresholds: budget.alertThresholds.slice(0, 6),
        createdBy: budget.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'budgets', budget.id), {
        name: budget.name.slice(0, 100),
        amount: budget.amount,
        period: budget.period,
        category: budget.category.slice(0, 60),
        startDate: budget.startDate,
        endDate: budget.endDate,
        alertThresholds: budget.alertThresholds.slice(0, 6),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteBudgetCloud(householdId: string, budgetId: string): Promise<void> {
  const path = `households/${householdId}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'households', householdId, 'budgets', budgetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertRecurringCloud(
  householdId: string,
  rec: RecurringPayment,
  isNew: boolean
): Promise<void> {
  const path = `households/${householdId}/recurringPayments/${rec.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'recurringPayments', rec.id), {
        title: rec.title.slice(0, 120),
        amount: rec.amount,
        type: rec.type,
        category: rec.category.slice(0, 60),
        frequency: rec.frequency,
        nextDueDate: rec.nextDueDate,
        ...(rec.lastGeneratedPeriod ? { lastGeneratedPeriod: rec.lastGeneratedPeriod } : {}),
        ...(rec.paymentMethod ? { paymentMethod: rec.paymentMethod } : {}),
        isActive: rec.isActive,
        createdBy: rec.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'recurringPayments', rec.id), {
        title: rec.title.slice(0, 120),
        amount: rec.amount,
        type: rec.type,
        category: rec.category.slice(0, 60),
        frequency: rec.frequency,
        nextDueDate: rec.nextDueDate,
        ...(rec.lastGeneratedPeriod ? { lastGeneratedPeriod: rec.lastGeneratedPeriod } : {}),
        ...(rec.paymentMethod ? { paymentMethod: rec.paymentMethod } : {}),
        isActive: rec.isActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function upsertSavingsGoalCloud(
  householdId: string,
  goal: SavingsGoal,
  isNew: boolean
): Promise<void> {
  const path = `households/${householdId}/savingsGoals/${goal.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'households', householdId, 'savingsGoals', goal.id), {
        name: goal.name.slice(0, 120),
        targetAmount: goal.targetAmount,
        currentAmount: goal.currentAmount,
        targetDate: goal.targetDate,
        ...(goal.description ? { description: goal.description.slice(0, 400) } : {}),
        contributions: goal.contributions.slice(-50),
        createdBy: goal.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'households', householdId, 'savingsGoals', goal.id), {
        name: goal.name.slice(0, 120),
        targetAmount: goal.targetAmount,
        currentAmount: goal.currentAmount,
        targetDate: goal.targetDate,
        ...(goal.description ? { description: goal.description.slice(0, 400) } : {}),
        contributions: goal.contributions.slice(-50),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function createInviteAndMemberCloud(
  householdId: string,
  invite: HouseholdInvite
): Promise<void> {
  const path = `households/${householdId}/members/${invite.id}`;
  const cleanEmail = invite.email.trim().toLowerCase().slice(0, 200);
  const safeDisplayName =
    (invite.displayName || cleanEmail.split('@')[0] || 'Invited Member').trim().slice(0, 100) ||
    'Invited Member';
  const safeHouseholdName = (invite.householdName || 'My HomeBase').trim().slice(0, 100) || 'My HomeBase';
  const safePermissions = sanitizeMemberPermissions(invite.permissions, invite.role);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', invite.id), {
      id: invite.id,
      householdId,
      householdName: safeHouseholdName,
      email: cleanEmail,
      displayName: safeDisplayName,
      role: invite.role,
      permissions: safePermissions,
      status: 'pending',
      invitedBy: invite.invitedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'households', householdId, 'members', invite.id), {
      uid: invite.id,
      email: cleanEmail,
      displayName: safeDisplayName,
      role: invite.role,
      permissions: safePermissions,
      status: 'invited',
      invitedBy: invite.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateInviteCloud(
  inviteId: string,
  updates: Partial<Pick<HouseholdInvite, 'role' | 'permissions' | 'displayName' | 'status'>>
): Promise<void> {
  const path = `invites/${inviteId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.role) {
      payload.role = updates.role;
    }
    if (updates.permissions) {
      payload.permissions = sanitizeMemberPermissions(updates.permissions, updates.role || 'member');
    }
    if (typeof updates.displayName === 'string') {
      payload.displayName = updates.displayName.trim().slice(0, 100);
    }
    if (updates.status) {
      payload.status = updates.status;
    }
    await updateDoc(doc(db, 'invites', inviteId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateMemberRoleCloud(
  householdId: string,
  memberId: string,
  updates: {
    role: UserRole;
    permissions: MemberPermissions;
    status: 'active' | 'invited' | 'suspended';
    displayName?: string;
    fallbackMember?: {
      email: string;
      displayName: string;
      invitedBy?: string;
    };
  }
): Promise<void> {
  const path = `households/${householdId}/members/${memberId}`;
  const safePermissions = sanitizeMemberPermissions(updates.permissions, updates.role);
  try {
    const memRef = doc(db, 'households', householdId, 'members', memberId);
    const existing = await getDoc(memRef);
    if (!existing.exists() && updates.fallbackMember) {
      await setDoc(memRef, {
        uid: memberId,
        email: updates.fallbackMember.email.trim().toLowerCase().slice(0, 200),
        displayName: (updates.displayName || updates.fallbackMember.displayName || 'Invited Member')
          .trim()
          .slice(0, 100),
        role: updates.role,
        permissions: safePermissions,
        status: updates.status,
        ...(updates.fallbackMember.invitedBy ? { invitedBy: updates.fallbackMember.invitedBy } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(memRef, {
      role: updates.role,
      permissions: safePermissions,
      status: updates.status,
      ...(updates.displayName ? { displayName: updates.displayName.trim().slice(0, 100) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeMemberCloud(
  householdId: string,
  memberId: string,
  linkedInviteIds: string[] = []
): Promise<void> {
  const path = `households/${householdId}/members/${memberId}`;
  try {
    const batch = writeBatch(db);
    const memberRef = doc(db, 'households', householdId, 'members', memberId);
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists()) {
      batch.delete(memberRef);
    }

    for (const invId of linkedInviteIds) {
      if (!invId) continue;
      const invRef = doc(db, 'invites', invId);
      try {
        const invSnap = await getDoc(invRef);
        if (invSnap.exists()) {
          batch.delete(invRef);
        }
      } catch {
        // Ignore inaccessible or already-removed invite
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function revokeInviteCloud(householdId: string, inviteId: string): Promise<void> {
  const path = `invites/${inviteId}`;
  try {
    const batch = writeBatch(db);
    const invRef = doc(db, 'invites', inviteId);
    const invSnap = await getDoc(invRef);
    if (invSnap.exists()) {
      batch.delete(invRef);
    }

    const memRef = doc(db, 'households', householdId, 'members', inviteId);
    try {
      const memSnap = await getDoc(memRef);
      if (memSnap.exists()) {
        batch.delete(memRef);
      }
    } catch {
      // Ignore if placeholder member doc does not exist
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addNotificationCloud(
  householdId: string,
  notif: HouseholdNotification
): Promise<void> {
  const path = `households/${householdId}/notifications/${notif.id}`;
  try {
    await setDoc(doc(db, 'households', householdId, 'notifications', notif.id), {
      title: notif.title.slice(0, 140),
      message: notif.message.slice(0, 400),
      type: notif.type,
      targetRole: notif.targetRole,
      readBy: notif.readBy.slice(0, 30),
      ...(notif.actionView ? { actionView: notif.actionView } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationReadCloud(
  householdId: string,
  notifId: string,
  readBy: string[]
): Promise<void> {
  const path = `households/${householdId}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'households', householdId, 'notifications', notifId), {
      readBy: readBy.slice(0, 30),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addActivityLogCloud(householdId: string, log: ActivityLog): Promise<void> {
  const path = `households/${householdId}/activityLogs/${log.id}`;
  try {
    await setDoc(doc(db, 'households', householdId, 'activityLogs', log.id), {
      actorUid: log.actorUid,
      actorName: log.actorName.slice(0, 100),
      actorRole: log.actorRole,
      action: log.action.slice(0, 80),
      category: log.category,
      summary: log.summary.slice(0, 300),
      isFinancial: log.isFinancial,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addCustomCategoryCloud(
  householdId: string,
  cat: CustomCategoryRecord
): Promise<void> {
  const path = `households/${householdId}/categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'households', householdId, 'categories', cat.id), {
      name: cat.name.trim().slice(0, 60),
      group: cat.group,
      createdBy: cat.createdBy,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCustomCategoryCloud(householdId: string, categoryId: string): Promise<void> {
  const path = `households/${householdId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'households', householdId, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertCatalogProductCloud(
  householdId: string,
  product: CatalogProduct,
  actorUid: string,
  isNew: boolean
): Promise<void> {
  const path = `households/${householdId}/catalogProducts/${product.id}`;
  try {
    const docRef = doc(db, 'households', householdId, 'catalogProducts', product.id);
    const snap = await getDoc(docRef);
    const existsOnCloud = snap.exists();
    const payload = {
      id: product.id.slice(0, 128),
      name: product.name.trim().slice(0, 120),
      category: product.category.trim().slice(0, 60),
      availablePlaces: (product.availablePlaces.length ? product.availablePlaces : ['MARKET']).slice(0, 2),
      ...(product.brand ? { brand: product.brand.trim().slice(0, 100) } : {}),
      defaultUnit: (product.defaultUnit || 'pieces').slice(0, 30),
      ...(product.alternativeNames?.length
        ? { alternativeNames: product.alternativeNames.slice(0, 20).map((s) => s.slice(0, 80)) }
        : {}),
      ...(product.imageUrl ? { imageUrl: product.imageUrl.slice(0, 500) } : {}),
      ...(typeof product.estimatedPrice === 'number'
        ? { estimatedPrice: Math.max(0, product.estimatedPrice) }
        : {}),
      isActive: Boolean(product.isActive),
      updatedAt: serverTimestamp(),
    };
    if (isNew || !existsOnCloud) {
      await setDoc(docRef, {
        ...payload,
        isCustom: Boolean(product.isCustom),
        createdBy: product.createdBy || actorUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function upsertLearnedMatchCloud(
  householdId: string,
  match: LearnedProductMatch,
  actorUid: string
): Promise<void> {
  const path = `households/${householdId}/learnedMatches/${match.id}`;
  try {
    const ref = doc(db, 'households', householdId, 'learnedMatches', match.id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...(match.productId ? { productId: match.productId.slice(0, 128) } : {}),
        productName: match.productName.slice(0, 120),
        category: match.category.slice(0, 60),
        ...(match.shoppingPlace ? { shoppingPlace: match.shoppingPlace } : {}),
        ...(match.unit ? { unit: match.unit.slice(0, 30) } : {}),
        useCount: Math.max(1, Number(match.useCount) || 1),
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        rawText: match.rawText.slice(0, 160),
        normalizedText: match.normalizedText.slice(0, 160),
        ...(match.productId ? { productId: match.productId.slice(0, 128) } : {}),
        productName: match.productName.slice(0, 120),
        category: match.category.slice(0, 60),
        ...(match.shoppingPlace ? { shoppingPlace: match.shoppingPlace } : {}),
        ...(match.unit ? { unit: match.unit.slice(0, 30) } : {}),
        useCount: Math.max(1, Number(match.useCount) || 1),
        updatedBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveReceiptBundleCloud(
  householdId: string,
  params: {
    receipt: ReceiptRecord;
    assets: ReceiptImageAsset[];
    linkedTx: Transaction;
    isNew: boolean;
  }
): Promise<void> {
  const { receipt, assets, linkedTx, isNew } = params;
  const path = `households/${householdId}/receipts/${receipt.id}`;
  try {
    const batch = writeBatch(db);
    const receiptRef = doc(db, 'households', householdId, 'receipts', receipt.id);
    const receiptPayload = {
      merchant: receipt.merchant.trim().slice(0, 140) || 'Household Receipt',
      receiptDate: receipt.receiptDate.slice(0, 32),
      ...(receipt.receiptTime ? { receiptTime: receipt.receiptTime.slice(0, 20) } : {}),
      ...(receipt.receiptNumber ? { receiptNumber: receipt.receiptNumber.slice(0, 80) } : {}),
      ...(receipt.transactionReference
        ? { transactionReference: receipt.transactionReference.slice(0, 120) }
        : {}),
      documentKind: receipt.documentKind,
      transactionType: receipt.transactionType,
      ...(receipt.shoppingPlace ? { shoppingPlace: receipt.shoppingPlace } : {}),
      currency: receipt.currency,
      paymentMethod: receipt.paymentMethod.slice(0, 50),
      subtotal: Math.max(0, Number(receipt.subtotal) || 0),
      discounts: Math.max(0, Number(receipt.discounts) || 0),
      tax: Math.max(0, Number(receipt.tax) || 0),
      vat: Math.max(0, Number(receipt.vat) || 0),
      deliveryCharges: Math.max(0, Number(receipt.deliveryCharges) || 0),
      serviceCharges: Math.max(0, Number(receipt.serviceCharges) || 0),
      totalAmount: Math.max(0, Number(receipt.totalAmount) || 0),
      calculatedItemsTotal: Math.max(0, Number(receipt.calculatedItemsTotal) || 0),
      reconciliationDelta: Number(receipt.reconciliationDelta) || 0,
      ...(receipt.rawExtractedText
        ? { rawExtractedText: receipt.rawExtractedText.slice(0, 15000) }
        : {}),
      imageHashes: receipt.imageHashes.slice(0, 10),
      pageAssetIds: receipt.pageAssetIds.slice(0, 10),
      linkedTransactionId: linkedTx.id.slice(0, 128),
      items: receipt.items.slice(0, 150),
      ...(receipt.notes ? { notes: receipt.notes.slice(0, 500) } : {}),
      recordedBy: receipt.recordedBy,
      recordedByName: receipt.recordedByName.slice(0, 100),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      batch.set(receiptRef, {
        ...receiptPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(receiptRef, receiptPayload);
    }

    for (const asset of assets.slice(0, 5)) {
      batch.set(doc(db, 'households', householdId, 'receiptAssets', asset.id), {
        receiptId: receipt.id,
        pageIndex: asset.pageIndex,
        mimeType: asset.mimeType,
        dataUrl: asset.dataUrl.slice(0, 750000),
        sha256: asset.sha256.slice(0, 128),
        createdBy: asset.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const txRef = doc(db, 'households', householdId, 'transactions', linkedTx.id);
    const txPayload = {
      title: linkedTx.title.slice(0, 140),
      amount: Math.max(0, Number(linkedTx.amount) || 0),
      type: linkedTx.type,
      category: linkedTx.category.slice(0, 60),
      ...(linkedTx.shoppingPlace ? { shoppingPlace: linkedTx.shoppingPlace } : {}),
      receiptId: receipt.id,
      date: linkedTx.date.slice(0, 32),
      paymentMethod: linkedTx.paymentMethod.slice(0, 50),
      ...(linkedTx.description ? { description: linkedTx.description.slice(0, 500) } : {}),
      ...(linkedTx.receiptRef ? { receiptRef: linkedTx.receiptRef.slice(0, 300) } : {}),
      recordedBy: linkedTx.recordedBy,
      recordedByName: linkedTx.recordedByName.slice(0, 100),
      auditTrail: (linkedTx.auditTrail || []).slice(0, 20),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      batch.set(txRef, {
        ...txPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      const txSnap = await getDoc(txRef);
      if (txSnap.exists()) {
        batch.update(txRef, txPayload);
      } else {
        batch.set(txRef, {
          ...txPayload,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchReceiptAssetsCloud(
  householdId: string,
  assetIds: string[]
): Promise<ReceiptImageAsset[]> {
  const results: ReceiptImageAsset[] = [];
  for (const assetId of assetIds.slice(0, 10)) {
    const path = `households/${householdId}/receiptAssets/${assetId}`;
    try {
      const snap = await getDoc(doc(db, 'households', householdId, 'receiptAssets', assetId));
      if (snap.exists()) {
        const d = snap.data();
        results.push({
          id: snap.id,
          receiptId: d.receiptId,
          pageIndex: d.pageIndex ?? 0,
          mimeType: d.mimeType || 'image/jpeg',
          dataUrl: d.dataUrl,
          sha256: d.sha256,
          createdBy: d.createdBy,
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }
  return results.sort((a, b) => a.pageIndex - b.pageIndex);
}

export async function replaceReceiptAssetCloud(
  householdId: string,
  asset: ReceiptImageAsset
): Promise<void> {
  const path = `households/${householdId}/receiptAssets/${asset.id}`;
  try {
    const ref = doc(db, 'households', householdId, 'receiptAssets', asset.id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        pageIndex: asset.pageIndex,
        mimeType: asset.mimeType,
        dataUrl: asset.dataUrl.slice(0, 750000),
        sha256: asset.sha256.slice(0, 128),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        receiptId: asset.receiptId,
        pageIndex: asset.pageIndex,
        mimeType: asset.mimeType,
        dataUrl: asset.dataUrl.slice(0, 750000),
        sha256: asset.sha256.slice(0, 128),
        createdBy: asset.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteReceiptBundleCloud(
  householdId: string,
  receipt: ReceiptRecord
): Promise<void> {
  const path = `households/${householdId}/receipts/${receipt.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'households', householdId, 'receipts', receipt.id));
    for (const assetId of receipt.pageAssetIds || []) {
      if (!assetId) continue;
      batch.delete(doc(db, 'households', householdId, 'receiptAssets', assetId));
    }
    if (receipt.linkedTransactionId) {
      const txRef = doc(db, 'households', householdId, 'transactions', receipt.linkedTransactionId);
      const txSnap = await getDoc(txRef);
      if (txSnap.exists()) {
        batch.delete(txRef);
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
