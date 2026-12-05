import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import { KITCHEN_CATEGORIES, type ShoppingListItem, type ShoppingPriority } from '../../types/homebase';
import { formatCurrency, formatDisplayDate } from '../../utils/finance';
import { computeShoppingSummary } from '../../utils/inventory';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const ShoppingListView: React.FC = () => {
  const {
    shoppingList,
    household,
    isStaff,
    can,
    addShoppingItem,
    updateShoppingItem,
    removeShoppingItem,
    completeShoppingPurchase,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canManage = can('manageShopping');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'purchased' | 'unavailable'>('pending');
  const [sortBy, setSortBy] = useState<'priority' | 'category' | 'recent'>('priority');

  // Add Item Modal
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<string>(KITCHEN_CATEGORIES[0]);
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState('units');
  const [newEstPrice, setNewEstPrice] = useState('3500');
  const [newPriority, setNewPriority] = useState<ShoppingPriority>('normal');
  const [newNotes, setNewNotes] = useState('');

  // Complete Purchase Modal
  const [checkoutItem, setCheckoutItem] = useState<ShoppingListItem | null>(null);
  const [actualQty, setActualQty] = useState('1');
  const [actualPrice, setActualPrice] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  const summary = useMemo(() => computeShoppingSummary(shoppingList), [shoppingList]);

  const priorityRank: Record<ShoppingPriority, number> = { urgent: 0, high: 1, normal: 2 };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shoppingList
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return priorityRank[a.priority] - priorityRank[b.priority];
        if (sortBy === 'category') return a.category.localeCompare(b.category);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [shoppingList, search, statusFilter, sortBy]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await addShoppingItem({
      name: newName.trim(),
      category: newCategory,
      requiredQuantity: Math.max(0.5, Number(newQty) || 1),
      unit: newUnit.trim() || 'units',
      estimatedPrice: Math.max(0, Number(newEstPrice) || 0),
      priority: newPriority,
      source: 'manual',
      notes: newNotes.trim() || undefined,
    });
    setAddOpen(false);
    setNewName('');
    setNewNotes('');
  };

  const openCheckout = (item: ShoppingListItem) => {
    setCheckoutItem(item);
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
        notes: purchaseNotes.trim() || undefined,
      });
      setCheckoutItem(null);
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Connected to Kitchen Inventory{!isStaff ? ' & Household Budget' : ''}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Household Shopping List
          </h2>
        </div>
        <Button onClick={() => setAddOpen(true)} icon={<Plus className="h-4 w-4" />}>
          Add Item
        </Button>
      </div>

      {/* Liquid Glass Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 rounded-[26px] glass-panel p-5">
        <div>
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Total Items</p>
          <p className="font-mono text-xl font-bold tabular-nums mt-0.5">{summary.totalItems}</p>
        </div>
        <div>
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Remaining</p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#D97706] mt-0.5">{summary.remainingItems}</p>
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
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Estimated Pending</p>
              <p className="font-mono text-xl font-bold tabular-nums mt-0.5">
                <AnimatedNumber value={summary.estimatedTotal} formatter={(v) => formatCurrency(v, currency)} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Actual Spent</p>
              <p className="font-mono text-xl font-bold tabular-nums text-[var(--hb-accent)] mt-0.5">
                <AnimatedNumber value={summary.actualTotal} formatter={(v) => formatCurrency(v, currency)} />
              </p>
            </div>
          </>
        )}
      </div>

      {/* Search & Filters */}
      <div className="rounded-[26px] glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shopping list..."
            className="w-full pl-10 pr-4 py-2 rounded-2xl glass-input text-sm"
          />
        </div>

        <SegmentedControl
          layoutId="shopping-status-filter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { id: 'pending', label: 'Pending' },
            { id: 'purchased', label: 'Purchased' },
            { id: 'unavailable', label: 'Unavailable' },
            { id: 'all', label: 'All' },
          ]}
        />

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

      {/* Checklist */}
      {filtered.length === 0 ? (
        <div className="rounded-[26px] glass-panel p-12 text-center space-y-2">
          <ShoppingBag className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
          <p className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            No items in this list view
          </p>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
            Missing kitchen items confirmed from the AI Scanner appear here automatically.
          </p>
        </div>
      ) : (
        <div className="rounded-[26px] glass-panel divide-y glass-divider">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] ${
                      item.status === 'purchased' ? 'line-through opacity-55' : ''
                    }`}
                  >
                    {item.name}
                  </span>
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
                <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                  {item.category} · Qty:{' '}
                  <span className="font-mono">
                    {item.requiredQuantity} {item.unit}
                  </span>{' '}
                  · Added by {item.addedByName} ({item.source}) · {formatDisplayDate(item.createdAt, dateFormat)}
                </p>
                {item.notes && (
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3] italic">{item.notes}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {!isStaff && (
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
                      {item.status === 'purchased' && typeof item.actualPrice === 'number'
                        ? formatCurrency(item.actualPrice, currency)
                        : formatCurrency(item.estimatedPrice * item.requiredQuantity, currency)}
                    </p>
                    <p className="text-[11px] text-[#556070] dark:text-[#98A3B3]">
                      {item.status === 'purchased' ? 'Actual paid' : 'Estimated'}
                    </p>
                  </div>
                )}

                {item.status === 'pending' && canManage && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => openCheckout(item)}
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    >
                      Mark Purchased
                    </Button>
                    <button
                      type="button"
                      onClick={() => updateShoppingItem({ ...item, status: 'unavailable' })}
                      aria-label={`Mark ${item.name} unavailable`}
                      title="Mark Unavailable at Market"
                      className="min-h-[36px] min-w-[36px] rounded-full glass-subtle flex items-center justify-center text-[#B45309] dark:text-[#FBBF24] hover:bg-amber-500/12 cursor-pointer transition-colors"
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
                    className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[#C6382B] dark:text-[#F87171] hover:bg-red-500/12 cursor-pointer transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manual Add Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Shopping List Item"
        subtitle="Duplicate pending items are automatically merged to keep your list clean."
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="shop-name" className="block text-xs font-medium mb-1">
                Product Name
              </label>
              <input
                id="shop-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Peak Evaporated Milk"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="shop-cat" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="shop-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {KITCHEN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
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
              <input
                id="shop-unit"
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            {!isStaff && (
              <div className="sm:col-span-2">
                <label htmlFor="shop-est" className="block text-xs font-medium mb-1">
                  Estimated Unit Price ({currency})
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

            <div className="sm:col-span-2">
              <label htmlFor="shop-notes" className="block text-xs font-medium mb-1">
                Notes (Optional)
              </label>
              <input
                id="shop-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Preferred brand or market stall"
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
        subtitle="Automatically restocks kitchen inventory, creates an expense record, and updates your household budget."
      >
        {checkoutItem && (
          <form onSubmit={handleConfirmPurchase} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  placeholder="e.g., Bought at Shoprite Ikeja"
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
    </div>
  );
};
