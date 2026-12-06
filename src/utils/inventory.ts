import type { InventoryItem, InventoryStatus, ShoppingListItem, ShoppingPlace } from '../types/homebase';

export function computeInventoryStatus(
  item: Pick<InventoryItem, 'quantity' | 'minStockLevel' | 'expiryDate'>,
  referenceDate: Date = new Date()
): InventoryStatus {
  if (item.quantity <= 0) {
    return 'out_of_stock';
  }

  if (item.expiryDate) {
    const today = new Date(referenceDate.toISOString().slice(0, 10) + 'T00:00:00');
    const exp = new Date(item.expiryDate.slice(0, 10) + 'T00:00:00');
    if (!Number.isNaN(exp.getTime())) {
      const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) return 'expired';
      if (diffDays <= 7) return 'expiring_soon';
    }
  }

  if (item.quantity <= item.minStockLevel) {
    return 'running_low';
  }

  return 'available';
}

export const INVENTORY_STATUS_META: Record<
  InventoryStatus,
  { label: string; textClass: string; bgClass: string }
> = {
  available: {
    label: 'Available',
    textClass: 'text-[#1F4E3D] dark:text-[#6EE7B7]',
    bgClass: 'bg-[#E6F2EC] dark:bg-[#163126]',
  },
  running_low: {
    label: 'Running Low',
    textClass: 'text-[#9A5B13] dark:text-[#FBBF24]',
    bgClass: 'bg-[#F9EFE0] dark:bg-[#332410]',
  },
  out_of_stock: {
    label: 'Out of Stock',
    textClass: 'text-[#9E2A1F] dark:text-[#FCA5A5]',
    bgClass: 'bg-[#FCEAE8] dark:bg-[#381815]',
  },
  expiring_soon: {
    label: 'Expiring Soon',
    textClass: 'text-[#9A5B13] dark:text-[#FBBF24]',
    bgClass: 'bg-[#F9EFE0] dark:bg-[#332410]',
  },
  expired: {
    label: 'Expired',
    textClass: 'text-[#9E2A1F] dark:text-[#FCA5A5]',
    bgClass: 'bg-[#FCEAE8] dark:bg-[#381815]',
  },
};

export function mapCategoryToDefaultImage(category: string): string {
  const c = category.toLowerCase();
  if (
    c.includes('rice') ||
    c.includes('grain') ||
    c.includes('bean') ||
    c.includes('flour') ||
    c.includes('oil') ||
    c.includes('pasta') ||
    c.includes('cereal') ||
    c.includes('breakfast')
  ) {
    return '/src/assets/images/cat_grains_oil_1796509582558.jpg';
  }
  if (c.includes('fruit') || c.includes('vegetable') || c.includes('tuber') || c.includes('root')) {
    return '/src/assets/images/cat_produce_fresh_1796509582999.jpg';
  }
  if (
    c.includes('dairy') ||
    c.includes('egg') ||
    c.includes('bread') ||
    c.includes('bakery') ||
    c.includes('beverage') ||
    c.includes('water') ||
    c.includes('drink') ||
    c.includes('juice') ||
    c.includes('malt') ||
    c.includes('tea') ||
    c.includes('coffee') ||
    c.includes('snack') ||
    c.includes('biscuit')
  ) {
    return '/src/assets/images/cat_dairy_bakery_1796509583540.jpg';
  }
  return '/src/assets/images/cat_spices_canned_1796509583193.jpg';
}

export function findDuplicateShoppingItem(
  items: ShoppingListItem[],
  candidateName: string,
  shoppingPlace?: ShoppingPlace
): ShoppingListItem | undefined {
  const normalized = candidateName.trim().toLowerCase();
  return items.find((item) => {
    if (item.status !== 'pending') return false;
    if (item.name.trim().toLowerCase() !== normalized) return false;
    if (shoppingPlace && item.shoppingPlace && item.shoppingPlace !== shoppingPlace) return false;
    return true;
  });
}

export function computeShoppingSummary(items: ShoppingListItem[]) {
  const totalItems = items.length;
  const purchasedItems = items.filter((i) => i.status === 'purchased').length;
  const remainingItems = items.filter((i) => i.status === 'pending').length;
  const marketPending = items.filter((i) => i.status === 'pending' && i.shoppingPlace === 'MARKET').length;
  const supermarketPending = items.filter(
    (i) => i.status === 'pending' && (!i.shoppingPlace || i.shoppingPlace === 'SUPERMARKET')
  ).length;
  const estimatedTotal = items
    .filter((i) => i.status === 'pending')
    .reduce((sum, i) => sum + i.estimatedPrice * i.requiredQuantity, 0);
  const actualTotal = items
    .filter((i) => i.status === 'purchased')
    .reduce((sum, i) => sum + (i.actualPrice ?? i.estimatedPrice * i.requiredQuantity), 0);

  return {
    totalItems,
    purchasedItems,
    remainingItems,
    marketPending,
    supermarketPending,
    estimatedTotal,
    actualTotal,
  };
}
