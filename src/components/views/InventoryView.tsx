import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  History,
  LayoutGrid,
  List,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import { KITCHEN_CATEGORIES, type InventoryItem, type InventoryStatus } from '../../types/homebase';
import { formatCurrency, formatDisplayDate } from '../../utils/finance';
import { INVENTORY_STATUS_META, mapCategoryToDefaultImage } from '../../utils/inventory';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const InventoryView: React.FC = () => {
  const {
    inventory,
    inventoryHistory,
    household,
    can,
    saveInventoryItem,
    adjustInventoryQuantity,
    markInventoryUnavailable,
    deleteInventoryItem,
    addShoppingItem,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canEdit = can('editInventory');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | InventoryStatus>('all');
  const [sortBy, setSortBy] = useState<'name' | 'quantity' | 'expiry'>('name');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(KITCHEN_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('units');
  const [minStockLevel, setMinStockLevel] = useState('1');
  const [purchasePrice, setPurchasePrice] = useState('2500');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [barcode, setBarcode] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const openAddModal = () => {
    setEditingItem(null);
    setName('');
    setCategory(KITCHEN_CATEGORIES[0]);
    setQuantity('1');
    setUnit('units');
    setMinStockLevel('1');
    setPurchasePrice('2500');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setExpiryDate('');
    setBarcode('');
    setNotes('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setMinStockLevel(String(item.minStockLevel));
    setPurchasePrice(String(item.purchasePrice));
    setPurchaseDate(item.purchaseDate || new Date().toISOString().slice(0, 10));
    setExpiryDate(item.expiryDate || '');
    setBarcode(item.barcode || '');
    setNotes(item.notes || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    const qtyNum = Number(quantity);
    const minNum = Number(minStockLevel);
    const priceNum = Number(purchasePrice);
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      setFormError('Quantity must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(minNum) || minNum < 0) {
      setFormError('Minimum stock level must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setFormError('Purchase price must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      await saveInventoryItem({
        id: editingItem?.id,
        name: name.trim(),
        category,
        quantity: qtyNum,
        unit: unit.trim() || 'units',
        minStockLevel: minNum,
        purchasePrice: priceNum,
        estimatedValue: Number((qtyNum * priceNum).toFixed(2)),
        purchaseDate: purchaseDate || undefined,
        expiryDate: expiryDate || undefined,
        barcode: barcode.trim() || undefined,
        notes: notes.trim() || undefined,
        imageUrl: editingItem?.imageUrl || mapCategoryToDefaultImage(category),
      });
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory
      .filter((item) => {
        if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'quantity') return a.quantity - b.quantity;
        if (sortBy === 'expiry') return (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31');
        return a.name.localeCompare(b.name);
      });
  }, [inventory, search, categoryFilter, statusFilter, sortBy]);

  const totalValue = inventory.reduce((s, i) => s + i.estimatedValue, 0);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            {inventory.length} products · Est. stock value{' '}
            <AnimatedNumber value={totalValue} formatter={(v) => formatCurrency(v, currency)} />
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Kitchen Pantry & Supplies
          </h2>
        </div>
        {canEdit && (
          <Button onClick={openAddModal} icon={<PackagePlus className="h-4 w-4" />}>
            Add Product
          </Button>
        )}
      </div>

      {/* Liquid Glass Filter Dock */}
      <div className="rounded-[26px] glass-panel p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search
              className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rice, oil, spices..."
              aria-label="Search kitchen inventory"
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl glass-input text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            >
              <option value="All">All Categories</option>
              {KITCHEN_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Sort inventory"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            >
              <option value="name">Sort: Name</option>
              <option value="quantity">Sort: Quantity</option>
              <option value="expiry">Sort: Expiry Date</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`min-h-[40px] min-w-[40px] rounded-2xl flex items-center justify-center cursor-pointer transition-all ${
                viewMode === 'grid'
                  ? 'bg-[var(--hb-accent)] text-white shadow-[0_6px_16px_-6px_var(--hb-accent)]'
                  : 'glass-subtle text-[#556070] dark:text-[#98A3B3] hover:text-[#0E131B] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`min-h-[40px] min-w-[40px] rounded-2xl flex items-center justify-center cursor-pointer transition-all ${
                viewMode === 'list'
                  ? 'bg-[var(--hb-accent)] text-white shadow-[0_6px_16px_-6px_var(--hb-accent)]'
                  : 'glass-subtle text-[#556070] dark:text-[#98A3B3] hover:text-[#0E131B] dark:hover:text-white'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        <SegmentedControl
          layoutId="inv-status-filter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { id: 'all', label: 'All Items' },
            { id: 'available', label: 'Available' },
            { id: 'running_low', label: 'Running Low' },
            { id: 'out_of_stock', label: 'Out of Stock' },
            { id: 'expiring_soon', label: 'Expiring Soon' },
            { id: 'expired', label: 'Expired' },
          ]}
        />
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-[26px] glass-panel p-12 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            No kitchen products match this filter
          </p>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] max-w-md mx-auto">
            Add groceries, cooking oils, spices, or cleaning supplies to track stock levels and expiry dates automatically.
          </p>
          {canEdit && (
            <div className="pt-2">
              <Button onClick={openAddModal} icon={<PackagePlus className="h-4 w-4" />}>
                Add First Kitchen Item
              </Button>
            </div>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const meta = INVENTORY_STATUS_META[item.status];
            const ratioTarget = Math.max(1, item.minStockLevel * 2);
            const stockBarPct = Math.min(100, Math.round((item.quantity / ratioTarget) * 100));

            return (
              <article
                key={item.id}
                className="rounded-[26px] glass-panel overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <div className="relative h-40 overflow-hidden bg-black/5 dark:bg-white/5">
                    <img
                      src={item.imageUrl || mapCategoryToDefaultImage(item.category)}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-[#556070] dark:text-[#98A3B3] truncate">{item.category}</p>
                        <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate mt-0.5">
                          {item.name}
                        </h3>
                      </div>
                      <span className={`text-xs font-semibold whitespace-nowrap ${meta.textClass}`}>
                        {meta.label}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width] duration-400"
                          style={{
                            width: `${stockBarPct}%`,
                            backgroundColor:
                              item.status === 'out_of_stock' || item.status === 'expired'
                                ? '#C6382B'
                                : item.status === 'running_low' || item.status === 'expiring_soon'
                                  ? '#D97706'
                                  : 'var(--hb-accent)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t glass-divider text-xs">
                      <div>
                        <span className="text-[#556070] dark:text-[#98A3B3] block">Quantity</span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
                          {item.quantity} {item.unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#556070] dark:text-[#98A3B3] block">Unit Price</span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#0E131B] dark:text-[#F4F6FA]">
                          {formatCurrency(item.purchasePrice, currency)}
                        </span>
                      </div>
                    </div>

                    {item.expiryDate && (
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                        Expires {formatDisplayDate(item.expiryDate, dateFormat)} · Min {item.minStockLevel} {item.unit}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3 border-t glass-divider flex items-center justify-between gap-2 bg-black/[0.015] dark:bg-white/[0.02]">
                  {canEdit ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustInventoryQuantity(item.id, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="min-h-[36px] min-w-[36px] rounded-full glass-subtle flex items-center justify-center hover:bg-white dark:hover:bg-white/15 cursor-pointer transition-colors"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustInventoryQuantity(item.id, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="min-h-[36px] min-w-[36px] rounded-full glass-subtle flex items-center justify-center hover:bg-white dark:hover:bg-white/15 cursor-pointer transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      {item.quantity > 0 && (
                        <button
                          type="button"
                          onClick={() => markInventoryUnavailable(item.id)}
                          aria-label={`Mark ${item.name} unavailable`}
                          title="Mark Unavailable"
                          className="min-h-[36px] px-2.5 rounded-full text-xs font-medium text-[#B45309] dark:text-[#FBBF24] hover:bg-amber-500/12 cursor-pointer transition-colors"
                        >
                          Missing
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-[#556070] dark:text-[#98A3B3]">View only</span>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        addShoppingItem({
                          name: item.name,
                          category: item.category,
                          requiredQuantity: Math.max(1, item.minStockLevel),
                          unit: item.unit,
                          estimatedPrice: item.purchasePrice || 2500,
                          priority: item.status === 'out_of_stock' ? 'urgent' : 'normal',
                          source: 'inventory',
                          inventoryItemId: item.id,
                        })
                      }
                      aria-label={`Add ${item.name} to shopping list`}
                      title="Add to Shopping List"
                      className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--hb-accent)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryItem(item)}
                      aria-label={`View history for ${item.name}`}
                      title="History"
                      className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[#556070] dark:text-[#98A3B3] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.name}`}
                          title="Edit"
                          className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[#556070] dark:text-[#98A3B3] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item)}
                          aria-label={`Delete ${item.name}`}
                          title="Remove"
                          className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[#C6382B] dark:text-[#F87171] hover:bg-red-500/12 cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[26px] glass-panel overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b glass-divider text-xs text-[#556070] dark:text-[#98A3B3]">
                <th className="py-3.5 px-5 font-medium">Product</th>
                <th className="py-3.5 px-4 font-medium">Category</th>
                <th className="py-3.5 px-4 font-medium text-right">Quantity</th>
                <th className="py-3.5 px-4 font-medium text-right">Est. Value</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y glass-divider text-sm">
              {filtered.map((item) => {
                const meta = INVENTORY_STATUS_META[item.status];
                return (
                  <tr key={item.id} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors">
                    <td className="py-3.5 px-5 font-medium text-[#0E131B] dark:text-[#F4F6FA]">{item.name}</td>
                    <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">{item.category}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(item.estimatedValue, currency)}
                    </td>
                    <td className={`py-3.5 px-4 text-xs font-semibold ${meta.textClass}`}>{meta.label}</td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => adjustInventoryQuantity(item.id, -1)}
                              aria-label={`Decrease ${item.name} quantity`}
                              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustInventoryQuantity(item.id, 1)}
                              aria-label={`Increase ${item.name} quantity`}
                              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Edit ${item.name}`}
                              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingItem ? `Edit ${editingItem.name}` : 'Add Kitchen Product'}
        subtitle="Track stock levels, purchase costs, and expiry dates."
      >
        <form onSubmit={handleSaveForm} className="space-y-4">
          {formError && (
            <div className="rounded-2xl bg-red-500/10 text-[#A8271C] dark:text-[#FCA5A5] px-3.5 py-2.5 text-xs font-medium">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="inv-name" className="block text-xs font-medium mb-1">
                Product Name
              </label>
              <input
                id="inv-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Golden Penny Semovita"
                required
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="inv-category" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="inv-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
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
              <label htmlFor="inv-unit" className="block text-xs font-medium mb-1">
                Unit of Measurement
              </label>
              <input
                id="inv-unit"
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="bags, bottles, kg, tins"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="inv-qty" className="block text-xs font-medium mb-1">
                Current Quantity
              </label>
              <input
                id="inv-qty"
                type="number"
                step="0.5"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="inv-min" className="block text-xs font-medium mb-1">
                Minimum Stock Alert Level
              </label>
              <input
                id="inv-min"
                type="number"
                step="0.5"
                min="0"
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="inv-price" className="block text-xs font-medium mb-1">
                Unit Purchase Price ({currency})
              </label>
              <input
                id="inv-price"
                type="number"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="inv-expiry" className="block text-xs font-medium mb-1">
                Expiry Date (Optional)
              </label>
              <input
                id="inv-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="inv-notes" className="block text-xs font-medium mb-1">
                Notes (Optional)
              </label>
              <textarea
                id="inv-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shelf location or brand preference"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingItem ? 'Save Changes' : 'Add Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product History Drawer Modal */}
      <Modal
        open={Boolean(historyItem)}
        onClose={() => setHistoryItem(null)}
        title={historyItem ? `${historyItem.name} History` : 'Product History'}
        subtitle="Audit log of quantity changes, restocks, and missing reports."
      >
        {historyItem && (
          <div className="space-y-3">
            {inventoryHistory.filter((h) => h.productId === historyItem.id).length === 0 ? (
              <p className="text-sm text-[#556070] dark:text-[#98A3B3] py-4">
                No recorded history events for this product yet.
              </p>
            ) : (
              <div className="divide-y glass-divider">
                {inventoryHistory
                  .filter((h) => h.productId === historyItem.id)
                  .map((h) => (
                    <div key={h.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold capitalize">{h.action.replace('_', ' ')}</p>
                        <p className="text-[#556070] dark:text-[#98A3B3]">
                          By {h.performedByName} {h.notes ? `· ${h.notes}` : ''}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        {typeof h.newQty === 'number' && <p>Qty: {h.newQty}</p>}
                        <p className="text-[#556070] dark:text-[#98A3B3]">
                          {formatDisplayDate(h.createdAt, dateFormat)}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Remove Kitchen Product?"
        subtitle="This removes the item from your active kitchen inventory."
      >
        {confirmDelete && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-red-500/10 text-[#A8271C] dark:text-[#FCA5A5] text-xs">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>Are you sure you want to remove “{confirmDelete.name}” from inventory?</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await deleteInventoryItem(confirmDelete.id);
                  setConfirmDelete(null);
                }}
              >
                Remove Product
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
