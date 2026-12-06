import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Eraser,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  MEASUREMENT_UNITS,
  PRODUCT_CATEGORY_GROUPS,
  type ShoppingListItem,
  type ShoppingPlace,
  type ShoppingPriority,
} from '../../types/homebase';
import { searchCatalogueProducts } from '../../utils/catalogue';
import { formatCurrency, formatDisplayDate } from '../../utils/finance';
import { computeShoppingSummary } from '../../utils/inventory';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const ShoppingListView: React.FC = () => {
  const {
    shoppingList,
    inventory,
    catalogProducts,
    productCategories,
    household,
    isStaff,
    can,
    setActiveView,
    addShoppingItem,
    updateShoppingItem,
    moveShoppingItemPlace,
    bulkMoveShoppingPlace,
    bulkCompleteShoppingPurchase,
    bulkRemoveShoppingItems,
    clearCompletedShopping,
    removeShoppingItem,
    completeShoppingPurchase,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canManage = can('manageShopping');

  const [search, setSearch] = useState('');
  const [placeFilter, setPlaceFilter] = useState<'ALL' | ShoppingPlace>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'low_stock' | 'purchased' | 'unavailable'>('pending');
  const [sortBy, setSortBy] = useState<'priority' | 'category' | 'recent'>('priority');

  // Add Item Modal
  const [addOpen, setAddOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | undefined>(undefined);
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newPlace, setNewPlace] = useState<ShoppingPlace>('MARKET');
  const [newCategory, setNewCategory] = useState<string>(productCategories[0]?.name || 'Grains and Staples');
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState('pieces');
  const [newEstPrice, setNewEstPrice] = useState('2500');
  const [newPriority, setNewPriority] = useState<ShoppingPriority>('normal');
  const [newNotes, setNewNotes] = useState('');

  // Complete Purchase Modal
  const [checkoutItem, setCheckoutItem] = useState<ShoppingListItem | null>(null);
  const [checkoutPlace, setCheckoutPlace] = useState<ShoppingPlace>('SUPERMARKET');
  const [actualQty, setActualQty] = useState('1');
  const [actualPrice, setActualPrice] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  // Bulk Selection & Bulk Checkout Modal
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCheckoutOpen, setBulkCheckoutOpen] = useState(false);
  const [bulkPlace, setBulkPlace] = useState<'KEEP' | ShoppingPlace>('KEEP');
  const [bulkPaymentMethod, setBulkPaymentMethod] = useState('Bank Transfer');
  const [bulkTotalPaid, setBulkTotalPaid] = useState('');
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Inline price quick-edit (non-staff)
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');

  const summary = useMemo(() => computeShoppingSummary(shoppingList), [shoppingList]);

  const priorityRank: Record<ShoppingPriority, number> = { urgent: 0, high: 1, normal: 2 };

  const lowStockCandidates = useMemo(() => {
    if (isStaff) return [];
    const pendingNames = new Set(
      shoppingList.filter((s) => s.status === 'pending').map((s) => s.name.trim().toLowerCase())
    );
    return inventory.filter(
      (inv) =>
        (inv.status === 'running_low' || inv.status === 'out_of_stock') &&
        !pendingNames.has(inv.name.trim().toLowerCase())
    );
  }, [inventory, shoppingList, isStaff]);

  const quickSuggestions = useMemo(() => {
    if (!addOpen || newName.trim().length < 2) return [];
    return searchCatalogueProducts(catalogProducts, { query: newName }).slice(0, 5);
  }, [addOpen, newName, catalogProducts]);

  const filtered = useMemo(() => {
    if (statusFilter === 'low_stock') return [];
    const q = search.trim().toLowerCase();
    return shoppingList
      .filter((item) => {
        const itemPlace = item.shoppingPlace || 'SUPERMARKET';
        if (placeFilter !== 'ALL' && itemPlace !== placeFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (
          q &&
          !item.name.toLowerCase().includes(q) &&
          !item.category.toLowerCase().includes(q) &&
          !(item.brand || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return priorityRank[a.priority] - priorityRank[b.priority];
        if (sortBy === 'category') return a.category.localeCompare(b.category);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [shoppingList, search, placeFilter, statusFilter, sortBy]);

  const openAddModal = () => {
    setSelectedProductId(undefined);
    setNewName('');
    setNewBrand('');
    setNewPlace(placeFilter === 'ALL' ? 'MARKET' : placeFilter);
    setNewCategory(productCategories[0]?.name || 'Grains and Staples');
    setNewQty('1');
    setNewUnit('pieces');
    setNewEstPrice('2500');
    setNewPriority('normal');
    setNewNotes('');
    setAddOpen(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await addShoppingItem({
      productId: selectedProductId,
      name: newName.trim(),
      brand: newBrand.trim() || undefined,
      category: newCategory,
      shoppingPlace: newPlace,
      requiredQuantity: Math.max(0.5, Number(newQty) || 1),
      unit: newUnit.trim() || 'pieces',
      estimatedPrice: Math.max(0, Number(newEstPrice) || 0),
      priority: newPriority,
      source: 'manual',
      notes: newNotes.trim() || undefined,
    });
    setAddOpen(false);
    setSelectedProductId(undefined);
    setNewName('');
    setNewBrand('');
    setNewNotes('');
  };

  const openCheckout = (item: ShoppingListItem) => {
    setCheckoutItem(item);
    setCheckoutPlace(item.shoppingPlace || 'SUPERMARKET');
    setActualQty(String(item.requiredQuantity));
    setActualPrice(String(Math.round(item.estimatedPrice * item.requiredQuantity)));
    setPaymentMethod('Bank Transfer');
    setPurchaseNotes('');
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItem) return;
    setCheckingOut(true);
    try {
      await completeShoppingPurchase({
        itemId: checkoutItem.id,
        actualQuantity: Math.max(0.5, Number(actualQty) || 1),
        actualPrice: Math.max(0, Number(actualPrice) || 0),
        paymentMethod,
        shoppingPlace: checkoutPlace,
        notes: purchaseNotes.trim() || undefined,
      });
      setCheckoutItem(null);
    } finally {
      setCheckingOut(false);
    }
  };

  const selectedPendingItems = useMemo(
    () => filtered.filter((item) => selectedIds.has(item.id) && item.status === 'pending'),
    [filtered, selectedIds]
  );

  const selectedVisibleCount = useMemo(
    () => filtered.filter((item) => selectedIds.has(item.id)).length,
    [filtered, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (filtered.length === 0) return;
    const allSelected = filtered.every((item) => selectedIds.has(item.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((item) => item.id)));
    }
  };

  const openBulkCheckout = () => {
    if (selectedPendingItems.length === 0) return;
    const estSum = selectedPendingItems.reduce(
      (sum, item) => sum + Math.round(item.estimatedPrice * item.requiredQuantity),
      0
    );
    setBulkPlace(placeFilter === 'ALL' ? 'KEEP' : placeFilter);
    setBulkPaymentMethod('Bank Transfer');
    setBulkTotalPaid(String(estSum));
    setBulkNotes('');
    setBulkCheckoutOpen(true);
  };

  const handleBulkCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPendingItems.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkCompleteShoppingPurchase({
        itemIds: selectedPendingItems.map((i) => i.id),
        paymentMethod: bulkPaymentMethod,
        shoppingPlace: bulkPlace === 'KEEP' ? undefined : bulkPlace,
        totalOverride: !isStaff && bulkTotalPaid !== '' ? Math.max(0, Number(bulkTotalPaid) || 0) : undefined,
        notes: bulkNotes.trim() || undefined,
      });
      setBulkCheckoutOpen(false);
      setSelectedIds(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  const handleQueueAllLowStock = async () => {
    for (const inv of lowStockCandidates) {
      await addShoppingItem({
        productId: inv.productId,
        name: inv.name,
        brand: inv.brand,
        category: inv.category,
        shoppingPlace: inv.preferredPlace || inv.availablePlaces?.[0] || 'MARKET',
        requiredQuantity: Math.max(1, inv.minStockLevel),
        unit: inv.unit,
        estimatedPrice: inv.purchasePrice || 2000,
        priority: inv.status === 'out_of_stock' ? 'urgent' : 'high',
        source: 'inventory',
        inventoryItemId: inv.id,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Separated by Place (Market & Supermarket) · Unified Home Pantry
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Household Shopping List
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setActiveView('catalogue')} icon={<Store className="h-4 w-4" />}>
            Browse Catalogue
          </Button>
          {canManage && summary.purchasedItems > 0 && (
            <Button variant="ghost" onClick={clearCompletedShopping} icon={<Eraser className="h-4 w-4" />}>
              Clear Purchased
            </Button>
          )}
          {canManage && (
            <Button onClick={openAddModal} icon={<Plus className="h-4 w-4" />}>
              Add Item
            </Button>
          )}
        </div>
      </div>

      {/* Liquid Glass Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 rounded-[26px] glass-panel p-5">
        <div>
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Pending Total</p>
          <p className="font-mono text-xl font-bold tabular-nums mt-0.5">{summary.remainingItems}</p>
        </div>
        <div>
          <p className="text-xs text-[#9A5B13] dark:text-[#FCD34D]">Market List</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#9A5B13] dark:text-[#FCD34D] mt-0.5">
            {summary.marketPending}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#15614B] dark:text-[#6EE7B7]">Supermarket List</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#15614B] dark:text-[#6EE7B7] mt-0.5">
            {summary.supermarketPending}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Purchased</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[var(--hb-accent)] mt-0.5">
            {summary.purchasedItems}
          </p>
        </div>
        {!isStaff && (
          <>
            <div>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Est. Pending</p>
              <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                <AnimatedNumber value={summary.estimatedTotal} formatter={(v) => formatCurrency(v, currency)} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Actual Spent</p>
              <p className="font-mono text-lg font-bold tabular-nums text-[var(--hb-accent)] mt-0.5">
                <AnimatedNumber value={summary.actualTotal} formatter={(v) => formatCurrency(v, currency)} />
              </p>
            </div>
          </>
        )}
      </div>

      {/* Place & Status Filter Dock */}
      <div className="rounded-[26px] glass-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            layoutId="shopping-place-filter"
            value={placeFilter}
            onChange={setPlaceFilter}
            options={[
              { id: 'ALL', label: `All Places (${summary.remainingItems})` },
              { id: 'MARKET', label: `Market (${summary.marketPending})` },
              { id: 'SUPERMARKET', label: `Supermarket (${summary.supermarketPending})` },
            ]}
          />

          <SegmentedControl
            layoutId="shopping-status-filter"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'pending', label: 'Pending' },
              ...(!isStaff ? [{ id: 'low_stock' as const, label: `Low Stock (${lowStockCandidates.length})` }] : []),
              { id: 'purchased', label: 'Purchased' },
              { id: 'unavailable', label: 'Unavailable' },
              { id: 'all', label: 'All' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search shopping list by item, brand, or category..."
              className="w-full pl-10 pr-4 py-2 rounded-2xl glass-input text-sm"
            />
          </div>

          <select
            aria-label="Sort shopping list"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-2xl glass-input px-3.5 py-2 text-xs"
          >
            <option value="priority">Sort: Priority</option>
            <option value="category">Sort: Category</option>
            <option value="recent">Sort: Recently Added</option>
          </select>
        </div>
      </div>

      {/* Low Stock Candidates View */}
      {statusFilter === 'low_stock' ? (
        lowStockCandidates.length === 0 ? (
          <div className="rounded-[26px] glass-panel p-12 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 mx-auto text-[var(--hb-accent)]" />
            <p className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              All low-stock pantry items are already queued
            </p>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
              Everything running low or out of stock is either restocked or already on your shopping list.
            </p>
          </div>
        ) : (
          <div className="rounded-[26px] glass-panel divide-y glass-divider">
            {canManage && lowStockCandidates.length > 1 && (
              <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-amber-500/8">
                <p className="text-xs font-medium text-[#9A5B13] dark:text-[#FCD34D]">
                  {lowStockCandidates.length} pantry products are running low or out of stock.
                </p>
                <Button size="sm" onClick={handleQueueAllLowStock} icon={<Plus className="h-3.5 w-3.5" />}>
                  Queue All Low Stock
                </Button>
              </div>
            )}
            {lowStockCandidates.map((inv) => (
              <div key={inv.id} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#D97706]" />
                    <span className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                      {inv.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                    {inv.category} · Currently{' '}
                    <span className="font-mono font-semibold">
                      {inv.quantity} {inv.unit}
                    </span>{' '}
                    (Min: {inv.minStockLevel})
                  </p>
                </div>
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        addShoppingItem({
                          productId: inv.productId,
                          name: inv.name,
                          brand: inv.brand,
                          category: inv.category,
                          shoppingPlace: 'MARKET',
                          requiredQuantity: Math.max(1, inv.minStockLevel),
                          unit: inv.unit,
                          estimatedPrice: inv.purchasePrice || 2000,
                          priority: inv.status === 'out_of_stock' ? 'urgent' : 'high',
                          source: 'inventory',
                          inventoryItemId: inv.id,
                        })
                      }
                    >
                      + Market List
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        addShoppingItem({
                          productId: inv.productId,
                          name: inv.name,
                          brand: inv.brand,
                          category: inv.category,
                          shoppingPlace: 'SUPERMARKET',
                          requiredQuantity: Math.max(1, inv.minStockLevel),
                          unit: inv.unit,
                          estimatedPrice: inv.purchasePrice || 2000,
                          priority: inv.status === 'out_of_stock' ? 'urgent' : 'high',
                          source: 'inventory',
                          inventoryItemId: inv.id,
                        })
                      }
                    >
                      + Supermarket List
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="rounded-[26px] glass-panel p-12 text-center space-y-2">
          <ShoppingBag className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
          <p className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            No items in this shopping list view
          </p>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
            Add products from the Market & Supermarket catalogue or confirm missing shelf items from Photo Scanner.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Bulk Action Bar */}
          {canManage && filtered.length > 0 && (
            <div className="rounded-[22px] glass-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && filtered.every((item) => selectedIds.has(item.id))}
                  onChange={toggleSelectAllVisible}
                  className="h-4 w-4 rounded accent-[var(--hb-accent)] cursor-pointer"
                />
                <span>
                  {selectedVisibleCount > 0
                    ? `${selectedVisibleCount} selected`
                    : `Select items (${filtered.length})`}
                </span>
              </label>

              {selectedVisibleCount > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {selectedPendingItems.length > 0 && (
                    <>
                      <Button size="sm" onClick={openBulkCheckout} icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                        Checkout Selected ({selectedPendingItems.length})
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await bulkMoveShoppingPlace(
                            selectedPendingItems.map((i) => i.id),
                            'MARKET'
                          );
                          setSelectedIds(new Set());
                        }}
                      >
                        Move to Market
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await bulkMoveShoppingPlace(
                            selectedPendingItems.map((i) => i.id),
                            'SUPERMARKET'
                          );
                          setSelectedIds(new Set());
                        }}
                      >
                        Move to Supermarket
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      await bulkRemoveShoppingItems(
                        filtered.filter((i) => selectedIds.has(i.id)).map((i) => i.id)
                      );
                      setSelectedIds(new Set());
                    }}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Remove Selected
                  </Button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    aria-label="Clear selection"
                    className="p-1.5 rounded-full text-[#556070] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="rounded-[26px] glass-panel divide-y glass-divider">
            {filtered.map((item) => {
              const place: ShoppingPlace = item.shoppingPlace || 'SUPERMARKET';
              const otherPlace: ShoppingPlace = place === 'MARKET' ? 'SUPERMARKET' : 'MARKET';
              const isSelected = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isSelected
                      ? 'bg-[var(--hb-accent-soft)]/50'
                      : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {canManage && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        aria-label={`Select ${item.name}`}
                        className="mt-1 h-4 w-4 rounded accent-[var(--hb-accent)] cursor-pointer shrink-0"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                            place === 'MARKET'
                              ? 'bg-amber-500/15 text-[#9A5B13] dark:text-[#FCD34D]'
                              : 'bg-emerald-500/15 text-[#15614B] dark:text-[#6EE7B7]'
                          }`}
                        >
                          {place === 'MARKET' ? 'Market' : 'Supermarket'}
                        </span>
                        <span
                          className={`font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] ${
                            item.status === 'purchased' ? 'line-through opacity-55' : ''
                          }`}
                        >
                          {item.name}
                        </span>
                        {item.brand && (
                          <span className="text-xs font-medium text-[var(--hb-accent)]">{item.brand}</span>
                        )}
                        <span
                          className={`text-xs font-semibold capitalize ${
                            item.priority === 'urgent'
                              ? 'text-[#C6382B] dark:text-[#F87171]'
                              : item.priority === 'high'
                                ? 'text-[#D97706] dark:text-[#FBBF24]'
                                : 'text-[#556070] dark:text-[#98A3B3]'
                          }`}
                        >
                          · {item.priority}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#556070] dark:text-[#98A3B3]">
                        <span>{item.category}</span>
                        <span>·</span>
                        {item.status === 'pending' && canManage ? (
                          <span className="inline-flex items-center gap-1 rounded-full glass-subtle px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateShoppingItem({
                                  ...item,
                                  requiredQuantity: Math.max(0.5, Number((item.requiredQuantity - 1).toFixed(2))),
                                })
                              }
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="font-mono font-semibold text-[#0E131B] dark:text-[#F4F6FA] px-1 tabular-nums">
                              {item.requiredQuantity} {item.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateShoppingItem({
                                  ...item,
                                  requiredQuantity: Number((item.requiredQuantity + 1).toFixed(2)),
                                })
                              }
                              aria-label={`Increase quantity of ${item.name}`}
                              className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </span>
                        ) : (
                          <span className="font-mono tabular-nums">
                            Qty: {item.requiredQuantity} {item.unit}
                          </span>
                        )}
                        <span>
                          · Added by {item.addedByName} ({item.source}) · {formatDisplayDate(item.createdAt, dateFormat)}
                        </span>
                      </div>
                      {item.notes && <p className="text-xs text-[#556070] dark:text-[#98A3B3] italic">{item.notes}</p>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {!isStaff && (
                      <div className="text-right mr-1">
                        {editingPriceId === item.id ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const unitVal = Math.max(0, Number(editingPriceValue) || 0);
                              await updateShoppingItem({ ...item, estimatedPrice: unitVal });
                              setEditingPriceId(null);
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="number"
                              min="0"
                              autoFocus
                              aria-label={`Edit estimated unit price for ${item.name}`}
                              value={editingPriceValue}
                              onChange={(e) => setEditingPriceValue(e.target.value)}
                              className="w-24 rounded-xl glass-input px-2 py-1 text-xs font-mono text-right"
                            />
                            <Button size="sm" type="submit">
                              Save
                            </Button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            disabled={item.status !== 'pending' || !canManage}
                            onClick={() => {
                              if (item.status !== 'pending' || !canManage) return;
                              setEditingPriceId(item.id);
                              setEditingPriceValue(String(item.estimatedPrice));
                            }}
                            title={item.status === 'pending' && canManage ? 'Click to edit estimated unit price' : undefined}
                            className={`text-right ${
                              item.status === 'pending' && canManage ? 'cursor-pointer hover:text-[var(--hb-accent)]' : ''
                            }`}
                          >
                            <p className="font-mono text-sm font-semibold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
                              {item.status === 'purchased' && typeof item.actualPrice === 'number'
                                ? formatCurrency(item.actualPrice, currency)
                                : formatCurrency(item.estimatedPrice * item.requiredQuantity, currency)}
                            </p>
                            <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">
                              {item.status === 'purchased'
                                ? 'Actual paid'
                                : `${formatCurrency(item.estimatedPrice, currency)} / ${item.unit}`}
                            </p>
                          </button>
                        )}
                      </div>
                    )}

                    {item.status === 'pending' && canManage && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => openCheckout(item)}
                          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        >
                          Mark Purchased
                        </Button>
                        <button
                          type="button"
                          onClick={() => moveShoppingItemPlace(item.id, otherPlace)}
                          aria-label={`Move ${item.name} to ${otherPlace === 'MARKET' ? 'Market' : 'Supermarket'}`}
                          title={`Move to ${otherPlace === 'MARKET' ? 'Market' : 'Supermarket'}`}
                          className="min-h-[34px] px-2.5 rounded-full glass-subtle text-[11px] font-medium flex items-center gap-1 text-[#556070] dark:text-[#98A3B3] hover:text-[#0E131B] dark:hover:text-white cursor-pointer"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          {otherPlace === 'MARKET' ? 'Market' : 'Supermarket'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateShoppingItem({ ...item, status: 'unavailable' })}
                          aria-label={`Mark ${item.name} unavailable`}
                          title="Mark Unavailable"
                          className="min-h-[34px] min-w-[34px] rounded-full glass-subtle flex items-center justify-center text-[#B45309] dark:text-[#FBBF24] hover:bg-amber-500/12 cursor-pointer transition-colors"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => removeShoppingItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="min-h-[34px] min-w-[34px] rounded-full flex items-center justify-center text-[#C6382B] dark:text-[#F87171] hover:bg-red-500/12 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Manual Add Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Shopping List Item"
        subtitle="Assign a Level 1 Shopping Place (Market or Supermarket) and Level 2 Product Category."
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <span className="block text-xs font-medium mb-1.5">Shopping Place (Level 1)</span>
              <div className="grid grid-cols-2 gap-2.5">
                {(['MARKET', 'SUPERMARKET'] as ShoppingPlace[]).map((place) => (
                  <button
                    key={place}
                    type="button"
                    onClick={() => setNewPlace(place)}
                    className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold cursor-pointer transition-colors ${
                      newPlace === place
                        ? 'bg-[var(--hb-accent)] text-white border-[var(--hb-accent)]'
                        : 'glass-subtle border-transparent text-[#556070] dark:text-[#98A3B3]'
                    }`}
                  >
                    {place === 'MARKET' ? 'Traditional Market' : 'Supermarket'}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2 relative">
              <label htmlFor="shop-name" className="block text-xs font-medium mb-1">
                Product Name (type to search catalogue)
              </label>
              <input
                id="shop-name"
                type="text"
                required
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setSelectedProductId(undefined);
                }}
                placeholder="e.g., Peak milk, Ofada rice, Atarodo, Palm oil..."
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
              {quickSuggestions.length > 0 && !selectedProductId && (
                <div className="mt-1.5 rounded-2xl glass-subtle border glass-divider divide-y glass-divider max-h-40 overflow-y-auto">
                  {quickSuggestions.map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      onClick={() => {
                        setSelectedProductId(sug.id);
                        setNewName(sug.name);
                        setNewBrand(sug.brand || '');
                        setNewCategory(sug.category);
                        setNewUnit(sug.defaultUnit || 'pieces');
                        if (sug.estimatedPrice) setNewEstPrice(String(sug.estimatedPrice));
                        if (!sug.availablePlaces.includes(newPlace)) {
                          setNewPlace(sug.availablePlaces[0]);
                        }
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>
                        <span className="font-semibold">{sug.name}</span>
                        {sug.brand ? ` (${sug.brand})` : ''} · {sug.category}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--hb-accent)]">
                        {sug.availablePlaces.join(' / ')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="shop-cat" className="block text-xs font-medium mb-1">
                Product Category (Level 2)
              </label>
              <select
                id="shop-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {PRODUCT_CATEGORY_GROUPS.map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {productCategories
                      .filter((c) => c.group === grp)
                      .map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="shop-prio" className="block text-xs font-medium mb-1">
                Priority
              </label>
              <select
                id="shop-prio"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as ShoppingPriority)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
              </select>
            </div>

            <div>
              <label htmlFor="shop-qty" className="block text-xs font-medium mb-1">
                Quantity
              </label>
              <input
                id="shop-qty"
                type="number"
                step="0.5"
                min="0.5"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="shop-unit" className="block text-xs font-medium mb-1">
                Unit
              </label>
              <select
                id="shop-unit"
                value={MEASUREMENT_UNITS.includes(newUnit as (typeof MEASUREMENT_UNITS)[number]) ? newUnit : 'pieces'}
                onChange={(e) => setNewUnit(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {MEASUREMENT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {!isStaff && (
              <div>
                <label htmlFor="shop-est" className="block text-xs font-medium mb-1">
                  Est. Unit Price ({currency})
                </label>
                <input
                  id="shop-est"
                  type="number"
                  min="0"
                  value={newEstPrice}
                  onChange={(e) => setNewEstPrice(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            )}

            <div className={!isStaff ? '' : 'sm:col-span-2'}>
              <label htmlFor="shop-brand" className="block text-xs font-medium mb-1">
                Preferred Brand (Optional)
              </label>
              <input
                id="shop-brand"
                type="text"
                value={newBrand}
                onChange={(e) => setNewBrand(e.target.value)}
                placeholder="e.g., Peak, Golden Penny"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="shop-notes" className="block text-xs font-medium mb-1">
                Notes (Optional)
              </label>
              <input
                id="shop-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Market stall or pack size preference"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add to Shopping List</Button>
          </div>
        </form>
      </Modal>

      {/* Complete Purchase Modal */}
      <Modal
        open={Boolean(checkoutItem)}
        onClose={() => setCheckoutItem(null)}
        title={checkoutItem ? `Complete Purchase: ${checkoutItem.name}` : 'Complete Purchase'}
        subtitle="Automatically updates unified household inventory and records the expense under the confirmed shopping place."
      >
        {checkoutItem && (
          <form onSubmit={handleConfirmPurchase} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <span className="block text-xs font-medium mb-1.5">Purchased At (Shopping Place)</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['MARKET', 'SUPERMARKET'] as ShoppingPlace[]).map((pl) => (
                    <button
                      key={pl}
                      type="button"
                      onClick={() => setCheckoutPlace(pl)}
                      className={`px-3.5 py-2 rounded-2xl border text-xs font-semibold cursor-pointer ${
                        checkoutPlace === pl
                          ? 'bg-[var(--hb-accent)] text-white border-[var(--hb-accent)]'
                          : 'glass-subtle border-transparent text-[#556070] dark:text-[#98A3B3]'
                      }`}
                    >
                      {pl === 'MARKET' ? 'Traditional Market' : 'Supermarket'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="buy-qty" className="block text-xs font-medium mb-1">
                  Actual Quantity ({checkoutItem.unit})
                </label>
                <input
                  id="buy-qty"
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={actualQty}
                  onChange={(e) => setActualQty(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="buy-price" className="block text-xs font-medium mb-1">
                  Total Amount Paid ({currency})
                </label>
                <input
                  id="buy-price"
                  type="number"
                  min="0"
                  required
                  value={actualPrice}
                  onChange={(e) => setActualPrice(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="buy-method" className="block text-xs font-medium mb-1">
                  Payment Method
                </label>
                <select
                  id="buy-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Cash">Cash</option>
                  <option value="POS">POS</option>
                  <option value="Mobile Wallet">Mobile Wallet</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="buy-notes" className="block text-xs font-medium mb-1">
                  Receipt / Store Note (Optional)
                </label>
                <input
                  id="buy-notes"
                  type="text"
                  value={purchaseNotes}
                  onChange={(e) => setPurchaseNotes(e.target.value)}
                  placeholder="e.g., Mile 12 Market or Shoprite Ikeja"
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCheckoutItem(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={checkingOut}>
                Confirm Purchase & Sync
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Bulk Checkout Modal */}
      <Modal
        open={bulkCheckoutOpen}
        onClose={() => setBulkCheckoutOpen(false)}
        title={`Bulk Checkout (${selectedPendingItems.length} items)`}
        subtitle="Marks all selected items purchased, restocks unified pantry inventory, and records linked ledger expenses."
      >
        <form onSubmit={handleBulkCheckoutSubmit} className="space-y-4">
          <div className="rounded-2xl glass-subtle p-3.5 max-h-40 overflow-y-auto divide-y glass-divider text-xs">
            {selectedPendingItems.map((item) => (
              <div key={item.id} className="py-1.5 flex items-center justify-between gap-2">
                <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate">
                  {item.name} ({item.requiredQuantity} {item.unit})
                </span>
                {!isStaff && (
                  <span className="font-mono tabular-nums text-[#556070] dark:text-[#98A3B3]">
                    {formatCurrency(Math.round(item.estimatedPrice * item.requiredQuantity), currency)}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="bulk-place" className="block text-xs font-medium mb-1">
                Confirmed Place
              </label>
              <select
                id="bulk-place"
                value={bulkPlace}
                onChange={(e) => setBulkPlace(e.target.value as 'KEEP' | ShoppingPlace)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="KEEP">Keep each item’s assigned place</option>
                <option value="MARKET">Traditional Market</option>
                <option value="SUPERMARKET">Supermarket</option>
              </select>
            </div>

            <div>
              <label htmlFor="bulk-method" className="block text-xs font-medium mb-1">
                Payment Method
              </label>
              <select
                id="bulk-method"
                value={bulkPaymentMethod}
                onChange={(e) => setBulkPaymentMethod(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Debit Card">Debit Card</option>
                <option value="Cash">Cash</option>
                <option value="POS">POS</option>
                <option value="Mobile Wallet">Mobile Wallet</option>
              </select>
            </div>

            {!isStaff && (
              <div className="sm:col-span-2">
                <label htmlFor="bulk-total" className="block text-xs font-medium mb-1">
                  Combined Total Paid ({currency})
                </label>
                <input
                  id="bulk-total"
                  type="number"
                  min="0"
                  required
                  value={bulkTotalPaid}
                  onChange={(e) => setBulkTotalPaid(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="bulk-notes" className="block text-xs font-medium mb-1">
                Store / Receipt Note (Optional)
              </label>
              <input
                id="bulk-notes"
                type="text"
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)}
                placeholder="e.g., Weekly Market & Supermarket trip"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setBulkCheckoutOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={bulkBusy}>
              Checkout {selectedPendingItems.length} Items & Sync
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
