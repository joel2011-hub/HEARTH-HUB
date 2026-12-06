import { DEFAULT_CATALOGUE_PRODUCTS } from '../data/productCatalogue';
import {
  DEFAULT_PRODUCT_CATEGORIES,
  type CatalogProduct,
  type CustomCategoryRecord,
  type LearnedProductMatch,
  type ProductCategoryMeta,
  type ReceiptLineItem,
  type ReceiptRecord,
  type ShoppingPlace,
} from '../types/homebase';

export function normalizeProductToken(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function mergeProductCategories(customCategories: CustomCategoryRecord[] = []): ProductCategoryMeta[] {
  const seen = new Set<string>();
  const merged: ProductCategoryMeta[] = [];

  for (const cat of DEFAULT_PRODUCT_CATEGORIES) {
    const key = normalizeProductToken(cat.name);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(cat);
    }
  }

  for (const custom of customCategories) {
    const key = normalizeProductToken(custom.name);
    if (!key || seen.has(key)) continue;
    // Enforce Part 1 constraint: never auto-create a Meat and Poultry category
    if (key === 'meat and poultry' || key === 'meat poultry') continue;
    seen.add(key);
    merged.push({
      name: custom.name.trim(),
      group: custom.group,
      isDefault: false,
    });
  }

  return merged;
}

export function validateNewCategoryName(
  candidateName: string,
  existingCategories: ProductCategoryMeta[]
): { valid: boolean; error?: string } {
  const trimmed = candidateName.trim();
  if (trimmed.length < 2) {
    return { valid: false, error: 'Category name must be at least 2 characters.' };
  }
  const normalized = normalizeProductToken(trimmed);
  if (normalized === 'market' || normalized === 'supermarket') {
    return {
      valid: false,
      error: 'Market and Supermarket are Shopping Places (Level 1), not Product Categories.',
    };
  }
  if (normalized === 'meat and poultry' || normalized === 'meat poultry') {
    return {
      valid: false,
      error: 'Meat and Poultry is excluded by household catalogue policy.',
    };
  }
  const dup = existingCategories.find((c) => normalizeProductToken(c.name) === normalized);
  if (dup) {
    return { valid: false, error: `Category "${dup.name}" already exists.` };
  }
  return { valid: true };
}

export function mergeCatalogueProducts(cloudProducts: CatalogProduct[] = []): CatalogProduct[] {
  const byId = new Map<string, CatalogProduct>();
  for (const item of DEFAULT_CATALOGUE_PRODUCTS) {
    byId.set(item.id, item);
  }
  for (const override of cloudProducts) {
    const existing = byId.get(override.id);
    if (existing) {
      byId.set(override.id, {
        ...existing,
        ...override,
        availablePlaces: override.availablePlaces?.length ? override.availablePlaces : existing.availablePlaces,
      });
    } else {
      byId.set(override.id, override);
    }
  }
  return Array.from(byId.values());
}

export function findPotentialDuplicateProducts(
  products: CatalogProduct[],
  candidateName: string,
  candidateBrand?: string
): CatalogProduct[] {
  const normName = normalizeProductToken(candidateName);
  const normBrand = normalizeProductToken(candidateBrand || '');
  if (!normName || normName.length < 2) return [];

  const tokens = normName.split(' ').filter((t) => t.length >= 2);
  return products.filter((p) => {
    const pName = normalizeProductToken(p.name);
    const pBrand = normalizeProductToken(p.brand || '');
    if (pName === normName) return true;
    if (normBrand && pName === `${normBrand} ${normName}`) return true;
    if (p.alternativeNames?.some((alt) => normalizeProductToken(alt) === normName)) return true;
    if (tokens.length >= 1 && (pName.includes(normName) || normName.includes(pName))) {
      if (!normBrand || !pBrand || normBrand === pBrand) return true;
    }
    return false;
  });
}

export function searchCatalogueProducts(
  products: CatalogProduct[],
  filters: {
    query?: string;
    place?: ShoppingPlace | 'ALL';
    category?: string;
    includeInactive?: boolean;
  }
): CatalogProduct[] {
  const q = normalizeProductToken(filters.query || '');
  const qTokens = q ? q.split(' ').filter(Boolean) : [];
  const place = filters.place || 'ALL';
  const cat = filters.category || 'All';

  return products.filter((prod) => {
    if (!filters.includeInactive && !prod.isActive) return false;
    if (place !== 'ALL' && !prod.availablePlaces.includes(place)) return false;
    if (cat !== 'All' && prod.category.toLowerCase() !== cat.toLowerCase()) return false;
    if (qTokens.length === 0) return true;

    const haystack = normalizeProductToken(
      [prod.name, prod.brand || '', prod.category, ...(prod.alternativeNames || [])].join(' ')
    );
    return qTokens.every((tok) => haystack.includes(tok));
  });
}

export interface ReceiptMatchResult {
  product?: CatalogProduct;
  matchedBy: 'learned' | 'exact' | 'alias' | 'fuzzy' | 'unmatched';
  confidence: 'high' | 'medium' | 'low';
  confidenceScore: number;
  suggestedCategory: string;
  suggestedPlace?: ShoppingPlace;
  suggestedUnit: string;
}

export function matchReceiptLineToCatalogue(
  rawLine: string,
  products: CatalogProduct[],
  learnedMatches: LearnedProductMatch[] = [],
  inferredPlace?: ShoppingPlace,
  aiSuggestedCategory?: string
): ReceiptMatchResult {
  const norm = normalizeProductToken(rawLine);
  if (!norm) {
    return {
      matchedBy: 'unmatched',
      confidence: 'low',
      confidenceScore: 25,
      suggestedCategory: aiSuggestedCategory || 'Needs Review',
      suggestedPlace: inferredPlace,
      suggestedUnit: 'pieces',
    };
  }

  // 1. Check household learned matches first
  const learned = learnedMatches.find(
    (m) => m.normalizedText === norm || norm.includes(m.normalizedText) || m.normalizedText.includes(norm)
  );
  if (learned) {
    const prod = learned.productId
      ? products.find((p) => p.id === learned.productId)
      : products.find((p) => normalizeProductToken(p.name) === normalizeProductToken(learned.productName));
    return {
      product: prod,
      matchedBy: 'learned',
      confidence: 'high',
      confidenceScore: 98,
      suggestedCategory: prod?.category || learned.category || aiSuggestedCategory || 'Needs Review',
      suggestedPlace: learned.shoppingPlace || inferredPlace || prod?.availablePlaces[0],
      suggestedUnit: learned.unit || prod?.defaultUnit || 'pieces',
    };
  }

  // 2. Exact name or brand+name match
  for (const prod of products) {
    if (!prod.isActive) continue;
    const pName = normalizeProductToken(prod.name);
    const fullWithBrand = normalizeProductToken(`${prod.brand || ''} ${prod.name}`);
    if (pName === norm || (prod.brand && fullWithBrand === norm)) {
      return {
        product: prod,
        matchedBy: 'exact',
        confidence: 'high',
        confidenceScore: 95,
        suggestedCategory: prod.category,
        suggestedPlace: inferredPlace || prod.availablePlaces[0],
        suggestedUnit: prod.defaultUnit,
      };
    }
  }

  // 3. Alternative/local Nigerian alias match
  for (const prod of products) {
    if (!prod.isActive) continue;
    for (const alt of prod.alternativeNames || []) {
      const nAlt = normalizeProductToken(alt);
      if (nAlt && (norm === nAlt || norm.includes(nAlt) || (norm.length >= 4 && nAlt.includes(norm)))) {
        return {
          product: prod,
          matchedBy: 'alias',
          confidence: 'high',
          confidenceScore: 90,
          suggestedCategory: prod.category,
          suggestedPlace: inferredPlace || prod.availablePlaces[0],
          suggestedUnit: prod.defaultUnit,
        };
      }
    }
  }

  // 4. Token overlap scoring across catalogue
  const rawTokens = norm.split(' ').filter((t) => t.length >= 2);
  let bestProd: CatalogProduct | undefined;
  let bestScore = 0;

  for (const prod of products) {
    if (!prod.isActive) continue;
    const candTokens = normalizeProductToken(`${prod.name} ${prod.brand || ''}`).split(' ').filter((t) => t.length >= 2);
    if (candTokens.length === 0) continue;
    const hits = candTokens.filter((ct) => rawTokens.some((rt) => rt === ct || (rt.length >= 4 && ct.startsWith(rt))));
    let score = (hits.length / Math.max(candTokens.length, 1)) * 80;
    if (inferredPlace && prod.availablePlaces.includes(inferredPlace)) {
      score += 10;
    }
    if (score > bestScore && hits.length >= 1) {
      bestScore = score;
      bestProd = prod;
    }
  }

  if (bestProd && bestScore >= 55) {
    const conf: 'high' | 'medium' | 'low' = bestScore >= 80 ? 'high' : 'medium';
    return {
      product: bestProd,
      matchedBy: 'fuzzy',
      confidence: conf,
      confidenceScore: Math.round(Math.min(92, bestScore)),
      suggestedCategory: bestProd.category,
      suggestedPlace: inferredPlace || bestProd.availablePlaces[0],
      suggestedUnit: bestProd.defaultUnit,
    };
  }

  return {
    matchedBy: 'unmatched',
    confidence: 'low',
    confidenceScore: 35,
    suggestedCategory: aiSuggestedCategory || 'Needs Review',
    suggestedPlace: inferredPlace,
    suggestedUnit: 'pieces',
  };
}

export interface DuplicateReceiptMatch {
  receipt: ReceiptRecord;
  reason: string;
}

export function detectDuplicateReceipts(
  candidate: {
    merchant: string;
    receiptDate: string;
    totalAmount: number;
    receiptNumber?: string;
    transactionReference?: string;
    imageHashes?: string[];
  },
  existingReceipts: ReceiptRecord[]
): DuplicateReceiptMatch | null {
  const normMerchant = normalizeProductToken(candidate.merchant);
  const normNum = normalizeProductToken(candidate.receiptNumber || '');
  const normRef = normalizeProductToken(candidate.transactionReference || '');
  const hashes = new Set((candidate.imageHashes || []).filter(Boolean));

  for (const rec of existingReceipts) {
    if (hashes.size > 0 && rec.imageHashes?.some((h) => hashes.has(h))) {
      return { receipt: rec, reason: 'Identical receipt image already uploaded.' };
    }
    if (normRef && normalizeProductToken(rec.transactionReference || '') === normRef) {
      return {
        receipt: rec,
        reason: `Matching transaction reference (${candidate.transactionReference}) already exists.`,
      };
    }
    if (
      normNum &&
      normalizeProductToken(rec.receiptNumber || '') === normNum &&
      normalizeProductToken(rec.merchant) === normMerchant
    ) {
      return {
        receipt: rec,
        reason: `Receipt #${candidate.receiptNumber} from ${rec.merchant} was already recorded.`,
      };
    }
    const sameAmount = Math.abs(rec.totalAmount - candidate.totalAmount) < 1;
    if (
      normMerchant &&
      normalizeProductToken(rec.merchant) === normMerchant &&
      rec.receiptDate === candidate.receiptDate &&
      sameAmount &&
      candidate.totalAmount > 0
    ) {
      return {
        receipt: rec,
        reason: `Same merchant (${rec.merchant}), date (${rec.receiptDate}), and total already saved.`,
      };
    }
  }

  return null;
}

export function reconcileReceiptTotals(params: {
  items: Pick<ReceiptLineItem, 'totalPrice'>[];
  discounts?: number;
  tax?: number;
  vat?: number;
  deliveryCharges?: number;
  serviceCharges?: number;
  finalTotal: number;
}) {
  const calculatedItemsTotal = Number(
    params.items.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0).toFixed(2)
  );
  const discounts = Math.max(0, Number(params.discounts) || 0);
  const tax = Math.max(0, Number(params.tax) || 0);
  const vat = Math.max(0, Number(params.vat) || 0);
  const deliveryCharges = Math.max(0, Number(params.deliveryCharges) || 0);
  const serviceCharges = Math.max(0, Number(params.serviceCharges) || 0);

  const expectedWithAdjustments = Number(
    (calculatedItemsTotal - discounts + tax + vat + deliveryCharges + serviceCharges).toFixed(2)
  );
  const finalTotal = Math.max(0, Number(params.finalTotal) || 0);
  const delta = Number((finalTotal - expectedWithAdjustments).toFixed(2));

  return {
    calculatedItemsTotal,
    expectedWithAdjustments,
    reconciliationDelta: delta,
    hasMismatch: Math.abs(delta) > 1,
  };
}
