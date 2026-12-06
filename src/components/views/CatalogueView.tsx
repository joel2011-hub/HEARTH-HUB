import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FolderPlus,
  Layers,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Trash2,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  DEFAULT_PRODUCT_CATEGORIES,
  MEASUREMENT_UNITS,
  PRODUCT_CATEGORY_GROUPS,
  type CatalogProduct,
  type ProductCategoryGroup,
  type ShoppingPlace,
  type ShoppingPriority,
} from '../../types/homebase';
import {
  findPotentialDuplicateProducts,
  normalizeProductToken,
  searchCatalogueProducts,
  validateNewCategoryName,
} from '../../utils/catalogue';
import { formatCurrency } from '../../utils/finance';
import { mapCategoryToDefaultImage } from '../../utils/inventory';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

export const CatalogueView: React.FC = () => {
  const {
    catalogProducts,
    productCategories,
    customCategories,
    inventory,
    shoppingList,
    transactions,
    receipts,
    household,
    isStaff,
    isAdmin,
    can,
    setActiveView,
    addShoppingItem,
    saveCatalogProduct,
    toggleCatalogProductActive,
    addCustomCategory,
    removeCustomCategory,
    pushToast,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const canManageShopping = can('manageShopping');

  const [placeFilter, setPlaceFilter] = useState<ShoppingPlace | 'ALL'>('ALL');
  const [groupFilter, setGroupFilter] = useState<'ALL' | ProductCategoryGroup>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  // Quick Add Place Picker Modal (for dual-place products when placeFilter === 'ALL')
  const [placePickProduct, setPlacePickProduct] = useState<CatalogProduct | null>(null);

  // Customizable Add-to-Shopping-List Modal
  const [customAddProduct, setCustomAddProduct] = useState<CatalogProduct | null>(null);
  const [customPlace, setCustomPlace] = useState<ShoppingPlace>('MARKET');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState('pieces');
  const [customPrice, setCustomPrice] = useState('2500');
  const [customPriority, setCustomPriority] = useState<ShoppingPriority>('normal');
  const [customBrand, setCustomBrand] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [customAdding, setCustomAdding] = useState(false);

  // Add / Edit Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodCategory, setProdCategory] = useState('Grains and Staples');
  const [prodPlaces, setProdPlaces] = useState<ShoppingPlace[]>(['SUPERMARKET']);
  const [prodUnit, setProdUnit] = useState('packs');
  const [prodPrice, setProdPrice] = useState('2500');
  const [prodAliases, setProdAliases] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Admin Category & Catalogue Manager Modal
  const [adminManagerOpen, setAdminManagerOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<ProductCategoryGroup>('Food and Grocery');
  const [addingCat, setAddingCat] = useState(false);

  const visibleCategories = useMemo(() => {
    if (groupFilter === 'ALL') return productCategories;
    return productCategories.filter((c) => c.group === groupFilter);
  }, [productCategories, groupFilter]);

  const filteredProducts = useMemo(() => {
    const base = searchCatalogueProducts(catalogProducts, {
      query: search,
      place: placeFilter,
      category: categoryFilter,
      includeInactive: showInactive && isAdmin,
    });
    if (groupFilter === 'ALL') return base;
    const allowedCats = new Set(visibleCategories.map((c) => c.name.toLowerCase()));
    return base.filter((p) => allowedCats.has(p.category.toLowerCase()));
  }, [catalogProducts, search, placeFilter, categoryFilter, showInactive, isAdmin, groupFilter, visibleCategories]);

  // Index unified household inventory by productId and normalized name
  const inventoryLookup = useMemo(() => {
    const byProdId = new Map<string, typeof inventory[number]>();
    const byName = new Map<string, typeof inventory[number]>();
    for (const item of inventory) {
      if (item.productId) byProdId.set(item.productId, item);
      byName.set(normalizeProductToken(item.name), item);
    }
    return { byProdId, byName };
  }, [inventory]);

  const placeMetrics = useMemo(() => {
    const active = catalogProducts.filter((p) => p.isActive);
    const marketProducts = active.filter((p) => p.availablePlaces.includes('MARKET')).length;
    const supermarketProducts = active.filter((p) => p.availablePlaces.includes('SUPERMARKET')).length;
    const marketPending = shoppingList.filter((s) => s.status === 'pending' && s.shoppingPlace === 'MARKET').length;
    const supermarketPending = shoppingList.filter(
      (s) => s.status === 'pending' && (!s.shoppingPlace || s.shoppingPlace === 'SUPERMARKET')
    ).length;

    const receiptById = new Map(receipts.map((r) => [r.id, r]));
    let marketSpend = 0;
    let supermarketSpend = 0;
    for (const tx of transactions) {
      if (tx.type !== 'expense') continue;
      const place = tx.shoppingPlace || (tx.receiptId ? receiptById.get(tx.receiptId)?.shoppingPlace : undefined);
      if (place === 'MARKET') marketSpend += tx.amount;
      else if (place === 'SUPERMARKET') supermarketSpend += tx.amount;
    }

    return {
      marketProducts,
      supermarketProducts,
      marketPending,
      supermarketPending,
      marketSpend,
      supermarketSpend,
    };
  }, [catalogProducts, shoppingList, transactions, receipts]);

  const potentialDuplicates = useMemo(() => {
    if (!productModalOpen || editingProduct) return [];
    return findPotentialDuplicateProducts(catalogProducts, prodName, prodBrand);
  }, [catalogProducts, prodName, prodBrand, productModalOpen, editingProduct]);

  const catValidation = useMemo(
    () => validateNewCategoryName(newCatName, productCategories),
    [newCatName, productCategories]
  );

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProdName('');
    setProdBrand('');
    setProdCategory(categoryFilter !== 'All' ? categoryFilter : productCategories[0]?.name || 'Grains and Staples');
    setProdPlaces(placeFilter === 'ALL' ? ['MARKET'] : [placeFilter]);
    setProdUnit('packs');
    setProdPrice('2500');
    setProdAliases('');
    setProductModalOpen(true);
  };

  const openEditProduct = (prod: CatalogProduct) => {
    setEditingProduct(prod);
    setProdName(prod.name);
    setProdBrand(prod.brand || '');
    setProdCategory(prod.category);
    setProdPlaces(prod.availablePlaces.length ? prod.availablePlaces : ['SUPERMARKET']);
    setProdUnit(prod.defaultUnit || 'pieces');
    setProdPrice(String(prod.estimatedPrice || 0));
    setProdAliases((prod.alternativeNames || []).join(', '));
    setProductModalOpen(true);
  };

  const handleTogglePlace = (place: ShoppingPlace) => {
    setProdPlaces((prev) => {
      if (prev.includes(place)) {
        if (prev.length === 1) return prev;
        return prev.filter((p) => p !== place);
      }
      return [...prev, place];
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || prodPlaces.length === 0) return;
    setSavingProduct(true);
    try {
      const saved = await saveCatalogProduct({
        id: editingProduct?.id,
        name: prodName.trim(),
        brand: prodBrand.trim() || undefined,
        category: prodCategory,
        availablePlaces: prodPlaces,
        defaultUnit: prodUnit || 'pieces',
        estimatedPrice: Math.max(0, Number(prodPrice) || 0),
        alternativeNames: prodAliases
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        imageUrl: editingProduct?.imageUrl || mapCategoryToDefaultImage(prodCategory),
        isActive: editingProduct ? editingProduct.isActive : true,
        isCustom: editingProduct ? editingProduct.isCustom : true,
      });
      if (saved) setProductModalOpen(false);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickAddToList = async (prod: CatalogProduct, chosenPlace?: ShoppingPlace) => {
    if (!canManageShopping) {
      pushToast('Only household admins and members can add items to the shopping list.', 'warning');
      return;
    }
    const targetPlace =
      chosenPlace ||
      (placeFilter !== 'ALL' && prod.availablePlaces.includes(placeFilter) ? placeFilter : undefined);

    if (!targetPlace && prod.availablePlaces.length > 1) {
      setPlacePickProduct(prod);
      return;
    }

    const finalPlace = targetPlace || prod.availablePlaces[0] || 'SUPERMARKET';
    await addShoppingItem({
      productId: prod.id,
      name: prod.name,
      brand: prod.brand,
      category: prod.category,
      shoppingPlace: finalPlace,
      requiredQuantity: 1,
      unit: prod.defaultUnit || 'pieces',
      estimatedPrice: prod.estimatedPrice || 2000,
      priority: 'normal',
      source: 'catalogue',
    });
    setPlacePickProduct(null);
  };

  const openCustomAddModal = (prod: CatalogProduct) => {
    const preferred =
      placeFilter !== 'ALL' && prod.availablePlaces.includes(placeFilter)
        ? placeFilter
        : prod.availablePlaces[0] || 'MARKET';
    setCustomAddProduct(prod);
    setCustomPlace(preferred);
    setCustomQty('1');
    setCustomUnit(prod.defaultUnit || 'pieces');
    setCustomPrice(String(prod.estimatedPrice || 2000));
    setCustomPriority('normal');
    setCustomBrand(prod.brand || '');
    setCustomNotes('');
  };

  const handleCustomAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customAddProduct) return;
    setCustomAdding(true);
    try {
      await addShoppingItem({
        productId: customAddProduct.id,
        name: customAddProduct.name,
        brand: customBrand.trim() || customAddProduct.brand,
        category: customAddProduct.category,
        shoppingPlace: customPlace,
        requiredQuantity: Math.max(0.5, Number(customQty) || 1),
        unit: customUnit || customAddProduct.defaultUnit || 'pieces',
        estimatedPrice: Math.max(0, Number(customPrice) || 0),
        priority: customPriority,
        source: 'catalogue',
        notes: customNotes.trim() || undefined,
      });
      setCustomAddProduct(null);
    } finally {
      setCustomAdding(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catValidation.valid) return;
    setAddingCat(true);
    try {
      const ok = await addCustomCategory(newCatName.trim(), newCatGroup);
      if (ok) setNewCatName('');
    } finally {
      setAddingCat(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--hb-accent)]">
            Nigerian Household Catalogue · Level 1 Place × Level 2 Category
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Market & Supermarket Storefronts
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setActiveView('shopping')} icon={<ShoppingBag className="h-4 w-4" />}>
            Shopping List ({placeMetrics.marketPending + placeMetrics.supermarketPending})
          </Button>
          {isAdmin && (
            <Button
              variant="secondary"
              onClick={() => setAdminManagerOpen(true)}
              icon={<SlidersHorizontal className="h-4 w-4" />}
            >
              Manage Categories
            </Button>
          )}
          {canManageShopping && (
            <Button onClick={openCreateProduct} icon={<Plus className="h-4 w-4" />}>
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* Level 1 Storefront Dual Hero Cards: MARKET vs SUPERMARKET */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* MARKET Card */}
        <article
          className={`group relative rounded-[28px] glass-panel overflow-hidden transition-all duration-200 ${
            placeFilter === 'MARKET' ? 'ring-2 ring-[var(--hb-accent)]' : ''
          }`}
        >
          <div className="relative h-40 overflow-hidden bg-[#1D2B24]">
            <img
              src="/src/assets/images/market_shopping_banner_1796561956245.jpg"
              alt="Traditional Nigerian Open Market foodstuff stall"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
            <div className="absolute bottom-3.5 left-5 right-5 flex items-end justify-between gap-3 text-white">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-300">Level 1 · Shopping Place</p>
                <h3 className="font-display text-2xl font-bold tracking-tight">Traditional Market</h3>
              </div>
              <span className="font-mono text-xs bg-white/15 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/20 tabular-nums">
                {placeMetrics.marketProducts} items
              </span>
            </div>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <p className="text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
                Local foodstuff sellers, fresh tubers, vegetables, palm oil, grains & traditional spices.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                  Pending list: <span className="font-mono font-bold tabular-nums">{placeMetrics.marketPending}</span>
                </span>
                {!isStaff && (
                  <span className="text-[#556070] dark:text-[#98A3B3]">
                    Recorded spend:{' '}
                    <span className="font-mono font-semibold text-[#0E131B] dark:text-[#F4F6FA] tabular-nums">
                      {formatCurrency(placeMetrics.marketSpend, currency)}
                    </span>
                  </span>
                )}
              </div>
            </div>
            <Button
              size="sm"
              className="shrink-0 self-start sm:self-end"
              variant={placeFilter === 'MARKET' ? 'primary' : 'outline'}
              onClick={() => setPlaceFilter(placeFilter === 'MARKET' ? 'ALL' : 'MARKET')}
            >
              {placeFilter === 'MARKET' ? 'Showing Market' : 'Open Market'}
            </Button>
          </div>
        </article>

        {/* SUPERMARKET Card */}
        <article
          className={`group relative rounded-[28px] glass-panel overflow-hidden transition-all duration-200 ${
            placeFilter === 'SUPERMARKET' ? 'ring-2 ring-[var(--hb-accent)]' : ''
          }`}
        >
          <div className="relative h-40 overflow-hidden bg-[#162230]">
            <img
              src="/src/assets/images/supermarket_shopping_banner_1796561955756.jpg"
              alt="Modern Nigerian Supermarket aisles and packaged staples"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
            <div className="absolute bottom-3.5 left-5 right-5 flex items-end justify-between gap-3 text-white">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-emerald-300">Level 1 · Shopping Place</p>
                <h3 className="font-display text-2xl font-bold tracking-tight">Supermarket</h3>
              </div>
              <span className="font-mono text-xs bg-white/15 backdrop-blur-md px-2.5 py-1 rounded-xl border border-white/20 tabular-nums">
                {placeMetrics.supermarketProducts} items
              </span>
            </div>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <p className="text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
                Packaged staples, dairy, beverages, toiletries, cleaning & laundry brands from retail stores.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                  Pending list: <span className="font-mono font-bold tabular-nums">{placeMetrics.supermarketPending}</span>
                </span>
                {!isStaff && (
                  <span className="text-[#556070] dark:text-[#98A3B3]">
                    Recorded spend:{' '}
                    <span className="font-mono font-semibold text-[#0E131B] dark:text-[#F4F6FA] tabular-nums">
                      {formatCurrency(placeMetrics.supermarketSpend, currency)}
                    </span>
                  </span>
                )}
              </div>
            </div>
            <Button
              size="sm"
              className="shrink-0 self-start sm:self-end"
              variant={placeFilter === 'SUPERMARKET' ? 'primary' : 'outline'}
              onClick={() => setPlaceFilter(placeFilter === 'SUPERMARKET' ? 'ALL' : 'SUPERMARKET')}
            >
              {placeFilter === 'SUPERMARKET' ? 'Showing Supermarket' : 'Open Supermarket'}
            </Button>
          </div>
        </article>
      </div>

      {/* Filter & Search Bar */}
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
              placeholder="Search products, brands, or local names (Oloyin, Atarodo, Ugu)..."
              aria-label="Search Nigerian household catalogue"
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl glass-input text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by category group"
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value as 'ALL' | ProductCategoryGroup);
                setCategoryFilter('All');
              }}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            >
              <option value="ALL">All Category Groups</option>
              {PRODUCT_CATEGORY_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filter by product category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            >
              <option value="All">All Product Categories ({visibleCategories.length})</option>
              {visibleCategories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            layoutId="catalogue-place-filter"
            value={placeFilter}
            onChange={setPlaceFilter}
            options={[
              { id: 'ALL', label: 'All Places' },
              { id: 'MARKET', label: 'Market' },
              { id: 'SUPERMARKET', label: 'Supermarket' },
            ]}
          />

          <div className="flex items-center gap-4 text-xs text-[#556070] dark:text-[#98A3B3]">
            {isAdmin && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="accent-[var(--hb-accent)]"
                />
                <span>Show hidden/inactive</span>
              </label>
            )}
            <span className="font-mono tabular-nums">
              Showing {filteredProducts.length} products
            </span>
          </div>
        </div>
      </div>

      {/* Catalogue Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-[26px] glass-panel p-12 text-center space-y-3">
          <Store className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
          <p className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
            No products match this place or category
          </p>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] max-w-md mx-auto">
            Try clearing your search or switching between Market and Supermarket, or add a custom household product.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((prod) => {
            const matchedInv =
              inventoryLookup.byProdId.get(prod.id) ||
              inventoryLookup.byName.get(normalizeProductToken(prod.name));

            return (
              <article
                key={prod.id}
                className={`rounded-[24px] glass-panel overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5 ${
                  !prod.isActive ? 'opacity-60' : ''
                }`}
              >
                <div>
                  <div className="relative h-28 overflow-hidden bg-black/5 dark:bg-white/5">
                    <img
                      src={prod.imageUrl || mapCategoryToDefaultImage(prod.category)}
                      alt={prod.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#556070] dark:text-[#98A3B3] truncate">{prod.category}</p>
                        <h3 className="font-display text-sm font-semibold text-[#0E131B] dark:text-[#F4F6FA] leading-snug mt-0.5">
                          {prod.name}
                        </h3>
                        {prod.brand && (
                          <p className="text-[11px] text-[var(--hb-accent)] font-medium truncate">{prod.brand}</p>
                        )}
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openEditProduct(prod)}
                          aria-label={`Edit ${prod.name}`}
                          title="Edit product"
                          className="p-1.5 rounded-full text-[#556070] dark:text-[#98A3B3] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Place tags (max 2) */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
                      {prod.availablePlaces.includes('MARKET') && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/12 text-[#9A5B13] dark:text-[#FCD34D]">
                          Market
                        </span>
                      )}
                      {prod.availablePlaces.includes('SUPERMARKET') && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-[#15614B] dark:text-[#6EE7B7]">
                          Supermarket
                        </span>
                      )}
                    </div>

                    {/* Unified Home Inventory Stock Readout */}
                    <div className="pt-2 border-t glass-divider flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#556070] dark:text-[#98A3B3] flex items-center gap-1">
                        <Package className="h-3 w-3" />
                        {matchedInv ? (
                          <span className="font-mono text-[#0E131B] dark:text-[#F4F6FA] font-medium tabular-nums">
                            {matchedInv.quantity} {matchedInv.unit} home
                          </span>
                        ) : (
                          <span>Not in pantry</span>
                        )}
                      </span>
                      {!isStaff && prod.estimatedPrice && prod.estimatedPrice > 0 ? (
                        <span className="font-mono font-semibold text-[#0E131B] dark:text-[#F4F6FA] tabular-nums">
                          {formatCurrency(prod.estimatedPrice, currency)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-[#556070] dark:text-[#98A3B3]">{prod.defaultUnit}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 border-t glass-divider flex items-center justify-between gap-2 bg-black/[0.015] dark:bg-white/[0.02]">
                  {canManageShopping ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => handleQuickAddToList(prod)}
                        icon={<ShoppingBag className="h-3.5 w-3.5" />}
                      >
                        {placeFilter !== 'ALL' && prod.availablePlaces.includes(placeFilter)
                          ? `Add to ${placeFilter === 'MARKET' ? 'Market' : 'Supermarket'}`
                          : prod.availablePlaces.length === 1
                            ? `Add to ${prod.availablePlaces[0] === 'MARKET' ? 'Market' : 'Supermarket'}`
                            : 'Quick Add'}
                      </Button>
                      <button
                        type="button"
                        onClick={() => openCustomAddModal(prod)}
                        aria-label={`Customize quantity and place for ${prod.name}`}
                        title="Customize quantity, unit & price"
                        className="min-h-[34px] min-w-[34px] rounded-full glass-subtle flex items-center justify-center text-[#556070] dark:text-[#98A3B3] hover:text-[#0E131B] dark:hover:text-white cursor-pointer shrink-0 transition-colors"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#556070] dark:text-[#98A3B3] mx-auto">
                      Unit: {prod.defaultUnit}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Dual-Place Quick Add Picker Modal */}
      <Modal
        open={Boolean(placePickProduct)}
        onClose={() => setPlacePickProduct(null)}
        title={placePickProduct ? `Choose Shopping Place: ${placePickProduct.name}` : 'Choose Place'}
        subtitle="This product is stocked in both traditional markets and supermarkets, and updates one unified home inventory."
      >
        {placePickProduct && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleQuickAddToList(placePickProduct, 'MARKET')}
              className="p-4 rounded-2xl glass-subtle border border-amber-500/25 hover:border-amber-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <p className="font-display font-semibold text-sm text-[#9A5B13] dark:text-[#FCD34D]">
                Add to Market List
              </p>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                Purchase from a local Nigerian foodstuff market or open stall.
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleQuickAddToList(placePickProduct, 'SUPERMARKET')}
              className="p-4 rounded-2xl glass-subtle border border-emerald-500/25 hover:border-emerald-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <p className="font-display font-semibold text-sm text-[#15614B] dark:text-[#6EE7B7]">
                Add to Supermarket List
              </p>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                Purchase from a supermarket or modern retail grocery store.
              </p>
            </button>
          </div>
        )}
      </Modal>

      {/* Add / Edit Catalogue Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add Household Catalogue Product'}
        subtitle="Assign a Level 2 Product Category and at least one Level 1 Shopping Place."
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          {potentialDuplicates.length > 0 && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/30 p-3 text-xs text-[#9A5B13] dark:text-[#FCD34D] flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Similar product already exists in your catalogue:</p>
                <p className="mt-0.5">
                  {potentialDuplicates
                    .slice(0, 3)
                    .map((d) => `${d.name}${d.brand ? ` (${d.brand})` : ''} [${d.availablePlaces.join(' & ')}]`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cat-prod-name" className="block text-xs font-medium mb-1">
                Product Name
              </label>
              <input
                id="cat-prod-name"
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="e.g., Golden Penny Semovita"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-prod-brand" className="block text-xs font-medium mb-1">
                Brand (Optional)
              </label>
              <input
                id="cat-prod-brand"
                type="text"
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="e.g., Golden Penny, Peak, Ariel"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-prod-category" className="block text-xs font-medium mb-1">
                Product Category (Level 2)
              </label>
              <select
                id="cat-prod-category"
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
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
              <label htmlFor="cat-prod-unit" className="block text-xs font-medium mb-1">
                Default Unit
              </label>
              <select
                id="cat-prod-unit"
                value={prodUnit}
                onChange={(e) => setProdUnit(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {MEASUREMENT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <span className="block text-xs font-medium mb-1.5">Available Shopping Places (Level 1)</span>
              <div className="grid grid-cols-2 gap-2.5">
                {(['MARKET', 'SUPERMARKET'] as ShoppingPlace[]).map((place) => {
                  const selected = prodPlaces.includes(place);
                  return (
                    <button
                      key={place}
                      type="button"
                      onClick={() => handleTogglePlace(place)}
                      className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--hb-accent-soft)] border-[var(--hb-accent)] text-[var(--hb-accent)]'
                          : 'glass-subtle border-transparent text-[#556070] dark:text-[#98A3B3]'
                      }`}
                    >
                      <span>{place === 'MARKET' ? 'Traditional Market' : 'Supermarket'}</span>
                      {selected && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {!isStaff && (
              <div>
                <label htmlFor="cat-prod-price" className="block text-xs font-medium mb-1">
                  Est. Unit Price ({currency})
                </label>
                <input
                  id="cat-prod-price"
                  type="number"
                  min="0"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            )}

            <div className={!isStaff ? '' : 'sm:col-span-2'}>
              <label htmlFor="cat-prod-aliases" className="block text-xs font-medium mb-1">
                Local / Receipt Aliases (Optional)
              </label>
              <input
                id="cat-prod-aliases"
                type="text"
                value={prodAliases}
                onChange={(e) => setProdAliases(e.target.value)}
                placeholder="Comma-separated, e.g., Semo, Golden Penny Semo"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
            {editingProduct && isAdmin ? (
              <Button
                type="button"
                variant="ghost"
                onClick={async () => {
                  await toggleCatalogProductActive(editingProduct.id, !editingProduct.isActive);
                  setProductModalOpen(false);
                }}
              >
                {editingProduct.isActive ? 'Hide from Active Catalogue' : 'Restore to Active Catalogue'}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setProductModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingProduct}>
                {editingProduct ? 'Save Product' : 'Add to Catalogue'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Admin Category Manager Modal */}
      <Modal
        open={adminManagerOpen}
        onClose={() => setAdminManagerOpen(false)}
        title="Manage Household Product Categories"
        subtitle="Level 2 product categories describe what an item is. Market & Supermarket are handled separately as Shopping Places."
      >
        <div className="space-y-5">
          <form onSubmit={handleAddCategory} className="rounded-2xl glass-subtle p-4 space-y-3">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <FolderPlus className="h-4 w-4 text-[var(--hb-accent)]" />
              Add Custom Product Category
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g., Baby Formula, Pet Care"
                aria-label="New product category name"
                className="rounded-2xl glass-input px-3.5 py-2 text-sm"
              />
              <select
                value={newCatGroup}
                onChange={(e) => setNewCatGroup(e.target.value as ProductCategoryGroup)}
                aria-label="Category group"
                className="rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                {PRODUCT_CATEGORY_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            {newCatName.trim().length > 0 && !catValidation.valid && (
              <p className="text-xs text-[#C6382B] dark:text-[#FCA5A5]">{catValidation.error}</p>
            )}
            <div className="flex justify-end">
              <Button type="submit" size="sm" loading={addingCat} disabled={!catValidation.valid}>
                Create Category
              </Button>
            </div>
          </form>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold flex items-center gap-1.5 text-[#556070] dark:text-[#98A3B3]">
              <Layers className="h-3.5 w-3.5" />
              Custom Household Categories ({customCategories.length})
            </p>
            {customCategories.length === 0 ? (
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                No custom categories added yet. All {DEFAULT_PRODUCT_CATEGORIES.length} standard household categories are active.
              </p>
            ) : (
              <div className="divide-y glass-divider rounded-2xl glass-subtle px-3.5">
                {customCategories.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{c.name}</p>
                      <p className="text-[#556070] dark:text-[#98A3B3]">{c.group}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCustomCategory(c.id)}
                      aria-label={`Delete category ${c.name}`}
                      className="p-2 rounded-full text-[#C6382B] hover:bg-red-500/12 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Customizable Add-to-Shopping-List Modal */}
      <Modal
        open={Boolean(customAddProduct)}
        onClose={() => setCustomAddProduct(null)}
        title={customAddProduct ? `Add ${customAddProduct.name} to List` : 'Customize Shopping Item'}
        subtitle="Specify exact quantity, unit, shopping place, and priority before queuing."
      >
        {customAddProduct && (
          <form onSubmit={handleCustomAddSubmit} className="space-y-4">
            <div>
              <span className="block text-xs font-medium mb-1.5">Shopping Place (Level 1)</span>
              <div className="grid grid-cols-2 gap-2.5">
                {(['MARKET', 'SUPERMARKET'] as ShoppingPlace[]).map((pl) => (
                  <button
                    key={pl}
                    type="button"
                    onClick={() => setCustomPlace(pl)}
                    className={`px-3.5 py-2 rounded-2xl border text-xs font-semibold cursor-pointer transition-colors ${
                      customPlace === pl
                        ? 'bg-[var(--hb-accent)] text-white border-[var(--hb-accent)]'
                        : 'glass-subtle border-transparent text-[#556070] dark:text-[#98A3B3]'
                    }`}
                  >
                    {pl === 'MARKET' ? 'Traditional Market' : 'Supermarket'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cust-add-qty" className="block text-xs font-medium mb-1">
                  Quantity
                </label>
                <input
                  id="cust-add-qty"
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="cust-add-unit" className="block text-xs font-medium mb-1">
                  Unit
                </label>
                <select
                  id="cust-add-unit"
                  value={MEASUREMENT_UNITS.includes(customUnit as (typeof MEASUREMENT_UNITS)[number]) ? customUnit : 'pieces'}
                  onChange={(e) => setCustomUnit(e.target.value)}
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
                  <label htmlFor="cust-add-price" className="block text-xs font-medium mb-1">
                    Est. Unit Price ({currency})
                  </label>
                  <input
                    id="cust-add-price"
                    type="number"
                    min="0"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              )}
              <div>
                <label htmlFor="cust-add-prio" className="block text-xs font-medium mb-1">
                  Priority
                </label>
                <select
                  id="cust-add-prio"
                  value={customPriority}
                  onChange={(e) => setCustomPriority(e.target.value as ShoppingPriority)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                </select>
              </div>
              <div>
                <label htmlFor="cust-add-brand" className="block text-xs font-medium mb-1">
                  Preferred Brand
                </label>
                <input
                  id="cust-add-brand"
                  type="text"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cust-add-notes" className="block text-xs font-medium mb-1">
                  Notes
                </label>
                <input
                  id="cust-add-notes"
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Pack size or vendor tip"
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCustomAddProduct(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={customAdding}>
                Add to Shopping List
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
