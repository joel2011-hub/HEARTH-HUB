import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  History,
  LayoutGrid,
  List,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  MEASUREMENT_UNITS,
  PRODUCT_CATEGORY_GROUPS,
  type InventoryItem,
  type InventoryStatus,
  type ShoppingPlace,
} from '../../types/homebase';
import { searchCatalogueProducts } from '../../utils/catalogue';
import { formatCurrency, formatDisplayDate } from '../../utils/finance';
import { INVENTORY_STATUS_META, mapCategoryToDefaultImage } from '../../utils/inventory';
import { areUnitsConvertible, computeConsumptionDeduction, normalizeUnitString } from '../../utils/units';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const InventoryView: React.FC = () => {
  const {
    inventory,
    inventoryHistory,
    catalogProducts,
    productCategories,
    household,
    can,
    saveInventoryItem,
    adjustInventoryQuantity,
    recordInventoryConsumption,
    markInventoryUnavailable,
    deleteInventoryItem,
    addShoppingItem,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canEdit = can('editInventory');

  const [search, setSearch] = useState('');
  const [placeFilter, setPlaceFilter] = useState<'ALL' | ShoppingPlace>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | InventoryStatus>('all');
  const [sortBy, setSortBy] = useState<'name' | 'quantity' | 'expiry'>('name');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Dedicated Kitchen Consumption Tracking
  const [consumptionItem, setConsumptionItem] = useState<InventoryItem | null>(null);
  const [consumedQuantity, setConsumedQuantity] = useState('1');
  const [consumedUnit, setConsumedUnit] = useState('kg');
  const [consumptionNotes, setConsumptionNotes] = useState('');
  const [consumptionSubmitting, setConsumptionSubmitting] = useState(false);
  const [consumptionError, setConsumptionError] = useState('');

  // Form State
  const [productId, setProductId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<string>(productCategories[0]?.name || 'Grains and Staples');
  const [availablePlaces, setAvailablePlaces] = useState<ShoppingPlace[]>(['MARKET', 'SUPERMARKET']);
  const [preferredPlace, setPreferredPlace] = useState<ShoppingPlace>('SUPERMARKET');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('kg');
  const [minStockLevel, setMinStockLevel] = useState('1');
  const [purchasePrice, setPurchasePrice] = useState('2500');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [barcode, setBarcode] = useState('');
  const [notes, setNotes] = useState('');
  const [lastChangeReason, setLastChangeReason] = useState('Restocked');
  const [formError, setFormError] = useState('');

  const quickFillSuggestions = useMemo(() => {
    if (!formOpen || editingItem || name.trim().length < 2) return [];
    return searchCatalogueProducts(catalogProducts, { query: name }).slice(0, 5);
  }, [formOpen, editingItem, name, catalogProducts]);

  const kpiStats = useMemo(() => {
    const available = inventory.filter((i) => i.status === 'available').length;
    const runningLow = inventory.filter((i) => i.status === 'running_low').length;
    const outOfStock = inventory.filter((i) => i.status === 'out_of_stock').length;
    const expiring = inventory.filter((i) => i.status === 'expiring_soon' || i.status === 'expired').length;
    return { total: inventory.length, available, runningLow, outOfStock, expiring };
  }, [inventory]);

  const openAddModal = () => {
    setEditingItem(null);
    setProductId(undefined);
    setName('');
    setBrand('');
    setCategory(productCategories[0]?.name || 'Grains and Staples');
    setAvailablePlaces(['MARKET', 'SUPERMARKET']);
    setPreferredPlace('SUPERMARKET');
    setQuantity('1');
    setUnit('kg');
    setMinStockLevel('1');
    setPurchasePrice('2500');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setExpiryDate('');
    setBarcode('');
    setNotes('');
    setLastChangeReason('Restocked');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setProductId(item.productId);
    setName(item.name);
    setBrand(item.brand || '');
    setCategory(item.category);
    setAvailablePlaces(item.availablePlaces?.length ? item.availablePlaces : ['SUPERMARKET']);
    setPreferredPlace(item.preferredPlace || item.availablePlaces?.[0] || 'SUPERMARKET');
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setMinStockLevel(String(item.minStockLevel));
    setPurchasePrice(String(item.purchasePrice));
    setPurchaseDate(item.purchaseDate || new Date().toISOString().slice(0, 10));
    setExpiryDate(item.expiryDate || '');
    setBarcode(item.barcode || '');
    setNotes(item.notes || '');
    setLastChangeReason(item.lastChangeReason || 'Count Correction');
    setFormError('');
    setFormOpen(true);
  };

  const openConsumptionModal = (item: InventoryItem) => {
    setConsumptionItem(item);
    setConsumedQuantity('1');
    setConsumedUnit(item.unit);
    setConsumptionNotes('');
    setConsumptionError('');
  };

  const compatibleConsumptionUnits = useMemo(() => {
    if (!consumptionItem) return MEASUREMENT_UNITS;
    const base = normalizeUnitString(consumptionItem.unit);
    const compatible = MEASUREMENT_UNITS.filter((u) => areUnitsConvertible(base, u));
    return compatible.length > 0 ? compatible : [consumptionItem.unit as (typeof MEASUREMENT_UNITS)[number]];
  }, [consumptionItem]);

  const consumptionPreview = useMemo(() => {
    if (!consumptionItem || !consumedQuantity) return null;
    const num = Number(consumedQuantity);
    if (!Number.isFinite(num) || num <= 0) return null;
    return computeConsumptionDeduction({
      currentQuantity: consumptionItem.quantity,
      currentUnit: consumptionItem.unit,
      consumedQuantity: num,
      consumedUnit,
    });
  }, [consumptionItem, consumedQuantity, consumedUnit]);

  const handleConsumptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consumptionItem) return;
    const qty = Number(consumedQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setConsumptionError('Please enter an amount greater than 0.');
      return;
    }
    setConsumptionSubmitting(true);
    setConsumptionError('');
    try {
      const res = await recordInventoryConsumption({
        itemId: consumptionItem.id,
        consumedQuantity: qty,
        consumedUnit,
        notes: consumptionNotes.trim() || undefined,
      });
      if (res.success) {
        setConsumptionItem(null);
      } else if (res.error) {
        setConsumptionError(res.error);
      }
    } finally {
      setConsumptionSubmitting(false);
    }
  };

  const handleBulkReorderLowStock = async () => {
    const needy = inventory.filter((i) => i.status === 'out_of_stock' || i.status === 'running_low');
    for (const item of needy) {
      const targetPlace: ShoppingPlace = item.preferredPlace || item.availablePlaces?.[0] || 'SUPERMARKET';
      await addShoppingItem({
        productId: item.productId,
        name: item.name,
        brand: item.brand,
        category: item.category,
        shoppingPlace: targetPlace,
        requiredQuantity: Math.max(1, item.minStockLevel),
        unit: item.unit,
        estimatedPrice: item.purchasePrice || 2500,
        priority: item.status === 'out_of_stock' ? 'urgent' : 'high',
        source: 'inventory',
        inventoryItemId: item.id,
      });
    }
  };

  const handleTogglePlace = (place: ShoppingPlace) => {
    setAvailablePlaces((prev) => {
      if (prev.includes(place)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((p) => p !== place);
        if (!next.includes(preferredPlace)) setPreferredPlace(next[0]);
        return next;
      }
      return [...prev, place];
    });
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
        productId,
        name: name.trim(),
        brand: brand.trim() || undefined,
        category,
        availablePlaces,
        preferredPlace: availablePlaces.includes(preferredPlace) ? preferredPlace : availablePlaces[0],
        quantity: qtyNum,
        unit: unit.trim() || 'pieces',
        minStockLevel: minNum,
        purchasePrice: priceNum,
        estimatedValue: Number((qtyNum * priceNum).toFixed(2)),
        purchaseDate: purchaseDate || undefined,
        expiryDate: expiryDate || undefined,
        barcode: barcode.trim() || undefined,
        notes: notes.trim() || undefined,
        lastChangeReason: editingItem ? lastChangeReason : 'Initial Stock Added',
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
        if (placeFilter !== 'ALL') {
          const places = item.availablePlaces?.length ? item.availablePlaces : item.preferredPlace ? [item.preferredPlace] : [];
          if (places.length > 0 && !places.includes(placeFilter)) return false;
          if (places.length === 0) return false;
        }
        if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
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
        if (sortBy === 'quantity') return a.quantity - b.quantity;
        if (sortBy === 'expiry') return (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31');
        return a.name.localeCompare(b.name);
      });
  }, [inventory, search, placeFilter, categoryFilter, statusFilter, sortBy]);

  const totalValue = inventory.reduce((s, i) => s + i.estimatedValue, 0);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Unified Household Stock · Est. pantry value{' '}
            <AnimatedNumber value={totalValue} formatter={(v) => formatCurrency(v, currency)} />
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Household Inventory & Pantry
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (kpiStats.runningLow > 0 || kpiStats.outOfStock > 0) && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleBulkReorderLowStock}
              icon={<ShoppingBag className="h-4 w-4 text-[#D97706]" />}
            >
              Restock Needed ({kpiStats.runningLow + kpiStats.outOfStock})
            </Button>
          )}
          {canEdit && (
            <Button onClick={openAddModal} icon={<PackagePlus className="h-4 w-4" />}>
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* Stock Dashboard Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-[22px] glass-panel p-4 text-left cursor-pointer transition-all ${
            statusFilter === 'all' ? 'ring-2 ring-[var(--hb-accent)]' : ''
          }`}
        >
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Total Tracked</p>
          <p className="font-mono text-2xl font-bold tabular-nums mt-0.5">{kpiStats.total}</p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('available')}
          className={`rounded-[22px] glass-panel p-4 text-left cursor-pointer transition-all ${
            statusFilter === 'available' ? 'ring-2 ring-[var(--hb-accent)]' : ''
          }`}
        >
          <p className="text-xs text-[#1F4E3D] dark:text-[#6EE7B7]">In Stock</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-[var(--hb-accent)] mt-0.5">{kpiStats.available}</p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('running_low')}
          className={`rounded-[22px] glass-panel p-4 text-left cursor-pointer transition-all ${
            statusFilter === 'running_low' ? 'ring-2 ring-[#D97706]' : ''
          }`}
        >
          <p className="text-xs text-[#9A5B13] dark:text-[#FBBF24]">Running Low</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#D97706] mt-0.5">{kpiStats.runningLow}</p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('out_of_stock')}
          className={`rounded-[22px] glass-panel p-4 text-left cursor-pointer transition-all ${
            statusFilter === 'out_of_stock' ? 'ring-2 ring-[#C6382B]' : ''
          }`}
        >
          <p className="text-xs text-[#9E2A1F] dark:text-[#FCA5A5]">Out of Stock</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#C6382B] mt-0.5">{kpiStats.outOfStock}</p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('expiring_soon')}
          className={`rounded-[22px] glass-panel p-4 text-left cursor-pointer transition-all ${
            statusFilter === 'expiring_soon' || statusFilter === 'expired' ? 'ring-2 ring-[#D97706]' : ''
          }`}
        >
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Expiring / Expired</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#D97706] mt-0.5">{kpiStats.expiring}</p>
        </button>
      </div>

      {/* Liquid Glass Filter Dock */}
      <div className="rounded-[26px] glass-panel p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative">
            <Search
              className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rice, oil, detergent..."
              aria-label="Search kitchen inventory"
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl glass-input text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by product category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            >
              <option value="All">All Product Categories</option>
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

          <div className="md:col-span-2">
            <select
              aria-label="Filter by shopping place"
              value={placeFilter}
              onChange={(e) => setPlaceFilter(e.target.value as 'ALL' | ShoppingPlace)}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            >
              <option value="ALL">All Places</option>
              <option value="MARKET">Market</option>
              <option value="SUPERMARKET">Supermarket</option>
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

          <div className="md:col-span-1 flex items-center justify-end gap-1.5">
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
            No household products match this filter
          </p>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] max-w-md mx-auto">
            Add groceries, toiletries, or cleaning supplies, or scan a purchase receipt to restock automatically.
          </p>
          {canEdit && (
            <div className="pt-2">
              <Button onClick={openAddModal} icon={<PackagePlus className="h-4 w-4" />}>
                Add Household Item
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
            const targetPlace: ShoppingPlace =
              item.preferredPlace || item.availablePlaces?.[0] || 'SUPERMARKET';

            return (
              <article
                key={item.id}
                className="rounded-[26px] glass-panel overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <div className="relative h-36 overflow-hidden bg-black/5 dark:bg-white/5">
                    <img
                      src={item.imageUrl || mapCategoryToDefaultImage(item.category)}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-[#556070] dark:text-[#98A3B3] truncate">{item.category}</p>
                        <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate mt-0.5">
                          {item.name}
                        </h3>
                        {item.brand && (
                          <p className="text-xs text-[var(--hb-accent)] font-medium truncate">{item.brand}</p>
                        )}
                      </div>
                      <span className={`text-xs font-semibold whitespace-nowrap ${meta.textClass}`}>
                        {meta.label}
                      </span>
                    </div>

                    {item.availablePlaces && item.availablePlaces.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
                        {item.availablePlaces.includes('MARKET') && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/12 text-[#9A5B13] dark:text-[#FCD34D]">
                            Market
                          </span>
                        )}
                        {item.availablePlaces.includes('SUPERMARKET') && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-[#15614B] dark:text-[#6EE7B7]">
                            Supermarket
                          </span>
                        )}
                      </div>
                    )}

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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {item.quantity > 0 && (
                        <button
                          type="button"
                          onClick={() => openConsumptionModal(item)}
                          aria-label={`Record consumption of ${item.name}`}
                          title="Record Kitchen Consumption"
                          className="min-h-[34px] px-2.5 rounded-full text-xs font-semibold bg-[var(--hb-accent-soft)] text-[var(--hb-accent)] hover:bg-[var(--hb-accent)] hover:text-white cursor-pointer transition-all flex items-center gap-1 active:scale-95"
                        >
                          <Utensils className="h-3 w-3" />
                          <span>Use</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => adjustInventoryQuantity(item.id, -1, undefined, 'Used in kitchen')}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="min-h-[34px] min-w-[34px] rounded-full glass-subtle flex items-center justify-center hover:bg-white dark:hover:bg-white/15 cursor-pointer transition-colors active:scale-95"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustInventoryQuantity(item.id, 1, undefined, 'Restocked')}
                        aria-label={`Increase ${item.name} quantity`}
                        className="min-h-[34px] min-w-[34px] rounded-full glass-subtle flex items-center justify-center hover:bg-white dark:hover:bg-white/15 cursor-pointer transition-colors active:scale-95"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      {item.quantity > 0 && (
                        <button
                          type="button"
                          onClick={() => markInventoryUnavailable(item.id, 'Finished')}
                          aria-label={`Mark ${item.name} finished`}
                          title="Mark Finished / Missing"
                          className="min-h-[34px] px-2 rounded-full text-xs font-medium text-[#B45309] dark:text-[#FBBF24] hover:bg-amber-500/12 cursor-pointer transition-colors"
                        >
                          Finished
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
                          productId: item.productId,
                          name: item.name,
                          brand: item.brand,
                          category: item.category,
                          shoppingPlace: targetPlace,
                          requiredQuantity: Math.max(1, item.minStockLevel),
                          unit: item.unit,
                          estimatedPrice: item.purchasePrice || 2500,
                          priority: item.status === 'out_of_stock' ? 'urgent' : 'normal',
                          source: 'inventory',
                          inventoryItemId: item.id,
                        })
                      }
                      aria-label={`Add ${item.name} to ${targetPlace === 'MARKET' ? 'Market' : 'Supermarket'} shopping list`}
                      title={`Send to ${targetPlace === 'MARKET' ? 'Market' : 'Supermarket'} Shopping List`}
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
                          <Trash2 className="h-4 w-4" />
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
                <th className="py-3.5 px-4 font-medium">Where Bought</th>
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
                    <td className="py-3.5 px-5 font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                      <div>{item.name}</div>
                      {item.brand && <div className="text-xs text-[var(--hb-accent)]">{item.brand}</div>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">{item.category}</td>
                    <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">
                      {item.availablePlaces?.join(' / ') || item.preferredPlace || 'Supermarket'}
                    </td>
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
                            {item.quantity > 0 && (
                              <button
                                type="button"
                                onClick={() => openConsumptionModal(item)}
                                aria-label={`Record consumption of ${item.name}`}
                                title="Record Kitchen Consumption"
                                className="p-2 rounded-full text-[var(--hb-accent)] hover:bg-[var(--hb-accent-soft)] cursor-pointer transition-colors"
                              >
                                <Utensils className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => adjustInventoryQuantity(item.id, -1, undefined, 'Used in kitchen')}
                              aria-label={`Decrease ${item.name} quantity`}
                              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustInventoryQuantity(item.id, 1, undefined, 'Restocked')}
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

      {/* Kitchen Consumption Modal */}
      <Modal
        open={Boolean(consumptionItem)}
        onClose={() => setConsumptionItem(null)}
        title={consumptionItem ? `Record Consumption — ${consumptionItem.name}` : 'Record Consumption'}
        subtitle="Log pantry usage accurately to keep inventory and reorder alerts synchronized."
      >
        {consumptionItem && (
          <form onSubmit={handleConsumptionSubmit} className="space-y-4">
            <div className="p-3.5 rounded-2xl glass-subtle flex items-center justify-between text-xs">
              <div>
                <span className="text-[#556070] dark:text-[#98A3B3] block">Current Stock</span>
                <span className="font-mono text-base font-bold text-[#0E131B] dark:text-[#F4F6FA]">
                  {consumptionItem.quantity} {consumptionItem.unit}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[#556070] dark:text-[#98A3B3] block">Min Alert Level</span>
                <span className="font-mono text-xs font-semibold text-[#556070] dark:text-[#98A3B3]">
                  {consumptionItem.minStockLevel} {consumptionItem.unit}
                </span>
              </div>
            </div>

            {consumptionError && (
              <div className="p-3 rounded-xl bg-red-500/10 text-[#C6382B] dark:text-[#F87171] text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{consumptionError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="consume-qty" className="block text-xs font-medium mb-1">
                  Amount Used / Cooked
                </label>
                <input
                  id="consume-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={consumedQuantity}
                  onChange={(e) => setConsumedQuantity(e.target.value)}
                  placeholder="e.g. 2"
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                  autoFocus
                />
              </div>

              <div>
                <label htmlFor="consume-unit" className="block text-xs font-medium mb-1">
                  Unit
                </label>
                <select
                  id="consume-unit"
                  value={consumedUnit}
                  onChange={(e) => setConsumedUnit(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  {compatibleConsumptionUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Calculation Preview */}
            {consumptionPreview && (
              <div
                className={`p-3 rounded-2xl border text-xs space-y-1 transition-all ${
                  consumptionPreview.remainingQuantity <= 0
                    ? 'bg-red-500/10 border-red-500/25 text-[#A8271C] dark:text-[#FCA5A5]'
                    : consumptionPreview.remainingQuantity <= consumptionItem.minStockLevel
                      ? 'bg-amber-500/10 border-amber-500/25 text-[#9A5B13] dark:text-[#FCD34D]'
                      : 'bg-emerald-500/10 border-emerald-500/25 text-[#15614B] dark:text-[#6EE7B7]'
                }`}
              >
                <div className="flex items-center justify-between font-medium">
                  <span>Deduction Preview:</span>
                  <span className="font-mono font-bold">
                    {consumptionItem.quantity} {consumptionItem.unit} →{' '}
                    {consumptionPreview.remainingQuantity} {consumptionPreview.remainingUnit}
                  </span>
                </div>
                <p className="text-[11px] opacity-90">
                  {consumptionPreview.remainingQuantity <= 0
                    ? '⚠️ This will deplete this product entirely (Out of Stock).'
                    : consumptionPreview.remainingQuantity <= consumptionItem.minStockLevel
                      ? '⚠️ Stock will drop below minimum threshold (Running Low).'
                      : '✓ Stock remains within safe inventory levels.'}
                </p>
              </div>
            )}

            <div>
              <label htmlFor="consume-notes" className="block text-xs font-medium mb-1">
                Context / Meal / Notes (Optional)
              </label>
              <input
                id="consume-notes"
                type="text"
                value={consumptionNotes}
                onChange={(e) => setConsumptionNotes(e.target.value)}
                placeholder="e.g. Sunday family Jollof rice, Dinner, Baking"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConsumptionItem(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={consumptionSubmitting} icon={<Utensils className="h-4 w-4" />}>
                Confirm & Deduct
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingItem ? `Edit ${editingItem.name}` : 'Add Household Product'}
        subtitle="Unified inventory prevents duplicates whether bought at a Market or Supermarket."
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
                Product Name (type to link catalogue item)
              </label>
              <input
                id="inv-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setProductId(undefined);
                }}
                placeholder="e.g., Palm oil, Golden Penny rice, Peak milk"
                required
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
              {quickFillSuggestions.length > 0 && !productId && (
                <div className="mt-1.5 rounded-2xl glass-subtle border glass-divider divide-y glass-divider max-h-36 overflow-y-auto">
                  {quickFillSuggestions.map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      onClick={() => {
                        setProductId(sug.id);
                        setName(sug.name);
                        setBrand(sug.brand || '');
                        setCategory(sug.category);
                        setUnit(sug.defaultUnit || 'pieces');
                        setAvailablePlaces(sug.availablePlaces);
                        setPreferredPlace(sug.availablePlaces[0]);
                        if (sug.estimatedPrice) setPurchasePrice(String(sug.estimatedPrice));
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>
                        <span className="font-semibold">{sug.name}</span>
                        {sug.brand ? ` (${sug.brand})` : ''} · {sug.category}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--hb-accent)]">Link</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="inv-brand" className="block text-xs font-medium mb-1">
                Brand (Optional)
              </label>
              <input
                id="inv-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g., Peak, Ariel, Mama Gold"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="inv-category" className="block text-xs font-medium mb-1">
                Product Category (Level 2)
              </label>
              <select
                id="inv-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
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
              <span className="block text-xs font-medium mb-1.5">Available Places</span>
              <div className="grid grid-cols-2 gap-2">
                {(['MARKET', 'SUPERMARKET'] as ShoppingPlace[]).map((pl) => {
                  const selected = availablePlaces.includes(pl);
                  return (
                    <button
                      key={pl}
                      type="button"
                      onClick={() => handleTogglePlace(pl)}
                      className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                        selected
                          ? 'bg-[var(--hb-accent-soft)] border-[var(--hb-accent)] text-[var(--hb-accent)]'
                          : 'glass-subtle border-transparent text-[#556070] dark:text-[#98A3B3]'
                      }`}
                    >
                      <span>{pl === 'MARKET' ? 'Market' : 'Supermarket'}</span>
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="inv-pref-place" className="block text-xs font-medium mb-1">
                Preferred Restock Place
              </label>
              <select
                id="inv-pref-place"
                value={preferredPlace}
                onChange={(e) => setPreferredPlace(e.target.value as ShoppingPlace)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {availablePlaces.map((pl) => (
                  <option key={pl} value={pl}>
                    {pl === 'MARKET' ? 'Traditional Market' : 'Supermarket'}
                  </option>
                ))}
              </select>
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
              <label htmlFor="inv-unit" className="block text-xs font-medium mb-1">
                Measurement Unit
              </label>
              <select
                id="inv-unit"
                value={MEASUREMENT_UNITS.includes(unit as (typeof MEASUREMENT_UNITS)[number]) ? unit : 'pieces'}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {MEASUREMENT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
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

            {editingItem && (
              <div>
                <label htmlFor="inv-reason" className="block text-xs font-medium mb-1">
                  Change Reason
                </label>
                <select
                  id="inv-reason"
                  value={lastChangeReason}
                  onChange={(e) => setLastChangeReason(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  <option value="Restocked">Restocked</option>
                  <option value="Used / Finished">Used / Finished</option>
                  <option value="Damaged">Damaged</option>
                  <option value="Discarded">Discarded</option>
                  <option value="Count Correction">Count Correction</option>
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="inv-notes" className="block text-xs font-medium mb-1">
                Notes (Optional)
              </label>
              <textarea
                id="inv-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shelf location or pack preference"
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
        subtitle="Audit log of restocks, deductions, and audit notes."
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
        title="Remove Household Product?"
        subtitle="This removes the item from your active household inventory."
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
