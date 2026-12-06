import {
  type CatalogProduct,
  type InventoryItem,
  type LearnedProductMatch,
  type ReceiptDocumentKind,
  type ScanDetectedItem,
  type ScanPartialItem,
  type ScanSuspectedMissing,
  type ScanUncertainItem,
  type ShoppingPlace,
} from '../types/homebase';
import { matchReceiptLineToCatalogue, normalizeProductToken } from './catalogue';

export interface OfflineKitchenScanResult {
  canAnalyze: boolean;
  cannotAnalyzeReason?: string;
  summary: string;
  rawOcrText: string;
  detectedItems: ScanDetectedItem[];
  partiallyHidden: ScanPartialItem[];
  uncertainItems: ScanUncertainItem[];
  suspectedMissing: ScanSuspectedMissing[];
}

export interface OfflineParsedReceiptLine {
  originalDescription: string;
  productName: string;
  brand?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  category: string;
  confidenceScore: number;
}

export interface OfflineReceiptParseResult {
  canAnalyze: boolean;
  cannotAnalyzeReason?: string;
  summary: string;
  rawExtractedText: string;
  documentKind: ReceiptDocumentKind;
  transactionType: 'income' | 'expense';
  shoppingPlace: ShoppingPlace | '';
  merchant: string;
  receiptDate: string;
  receiptTime: string;
  receiptNumber: string;
  transactionReference: string;
  paymentMethod: string;
  subtotal: number;
  discounts: number;
  tax: number;
  vat: number;
  deliveryCharges: number;
  serviceCharges: number;
  finalTotal: number;
  items: OfflineParsedReceiptLine[];
}

export interface OfflineBankSlipParseResult {
  canAnalyze: boolean;
  cannotAnalyzeReason?: string;
  summary: string;
  detectedTransactions: Array<{
    title: string;
    amount: number;
    type: 'income' | 'expense';
    category: string;
    date: string;
    paymentMethod: string;
    description: string;
    confidence: number;
  }>;
}

const GENERIC_TOKENS = new Set([
  'fresh',
  'white',
  'brown',
  'local',
  'foreign',
  'dried',
  'green',
  'yellow',
  'pure',
  'natural',
  'mini',
  'large',
  'small',
  'medium',
  'extra',
  'super',
  'pack',
  'packs',
  'bottle',
  'bottles',
  'tin',
  'tins',
  'bag',
  'bags',
  'water',
  'food',
  'mix',
  'powder',
  'cream',
  'oil',
  'sauce',
  'drink',
  'juice',
  'clean',
]);

const KNOWN_SUPERMARKETS = [
  'shoprite',
  'spar',
  'justrite',
  'ebeano',
  'prince ebeano',
  'bokku',
  'jendol',
  'hubmart',
  'addide',
  'market square',
  'foodco',
  'renny',
  'blenco',
  'hartleys',
  'superstore',
  'supermarket',
  'mart',
  'mall',
  'pharmacy',
];

const KNOWN_MARKETS = [
  'mile 12',
  'bodija',
  'oyingbo',
  'mushin',
  'balogun',
  'wuse',
  'ogbete',
  'ariaria',
  'oil mill',
  'foodstuff',
  'traditional market',
  'open market',
  'ikotun market',
  'daleko',
  'ketu',
];

const KNOWN_UNITS = [
  'kg',
  'g',
  'ml',
  'l',
  'liters',
  'litres',
  'pieces',
  'pcs',
  'pc',
  'packs',
  'pack',
  'pkt',
  'cartons',
  'carton',
  'ctn',
  'bottles',
  'bottle',
  'btl',
  'sachets',
  'sachet',
  'bags',
  'bag',
  'dozens',
  'dozen',
  'crates',
  'crate',
  'bunches',
  'bunch',
  'rolls',
  'roll',
  'tins',
  'tin',
  'tubes',
  'tube',
];

function normalizeUnit(raw: string): string {
  const lower = raw.toLowerCase().trim();
  if (lower === 'pcs' || lower === 'pc') return 'pieces';
  if (lower === 'pack' || lower === 'pkt') return 'packs';
  if (lower === 'carton' || lower === 'ctn') return 'cartons';
  if (lower === 'bottle' || lower === 'btl') return 'bottles';
  if (lower === 'sachet') return 'sachets';
  if (lower === 'bag') return 'bags';
  if (lower === 'dozen') return 'dozens';
  if (lower === 'crate') return 'crates';
  if (lower === 'bunch') return 'bunches';
  if (lower === 'roll') return 'rolls';
  if (lower === 'tin') return 'tins';
  if (lower === 'tube') return 'tubes';
  if (lower === 'l' || lower === 'liters' || lower === 'litres') return 'L';
  return lower;
}

/**
 * Pure non-AI analysis of OCR text captured from a kitchen shelf photograph.
 * Matches visible printed package labels & Nigerian brands against both
 * current pantry inventory and the household product catalogue.
 */
export function analyzeKitchenOcrText(
  rawOcrText: string,
  catalogProducts: CatalogProduct[],
  inventory: InventoryItem[]
): OfflineKitchenScanResult {
  const cleanedRaw = rawOcrText.trim();
  const normText = normalizeProductToken(cleanedRaw);
  const words = normText.split(' ').filter((w) => w.length >= 3);
  const wordSet = new Set(words);

  const invByNormName = new Map<string, InventoryItem>();
  const invByProductId = new Map<string, InventoryItem>();
  for (const inv of inventory) {
    invByNormName.set(normalizeProductToken(inv.name), inv);
    if (inv.productId) invByProductId.set(inv.productId, inv);
  }

  const detectedItems: ScanDetectedItem[] = [];
  const uncertainItems: ScanUncertainItem[] = [];
  const seenKeys = new Set<string>();

  const findMatchedInv = (prod?: CatalogProduct, name?: string): InventoryItem | undefined => {
    if (prod?.id && invByProductId.has(prod.id)) return invByProductId.get(prod.id);
    const n = normalizeProductToken(name || prod?.name || '');
    return invByNormName.get(n);
  };

  if (words.length > 0) {
    // Pass 1: Match household inventory items directly first
    for (const inv of inventory) {
      const invNorm = normalizeProductToken(inv.name);
      const tokens = invNorm.split(' ').filter((t) => t.length >= 3 && !GENERIC_TOKENS.has(t));
      if (!invNorm) continue;

      if (normText.includes(invNorm)) {
        seenKeys.add(invNorm);
        detectedItems.push({
          name: inv.name,
          category: inv.category,
          confidence: 92,
          matchesInventory: true,
          note: 'Matched visible label directly to pantry inventory',
        });
        continue;
      }

      if (tokens.length > 0) {
        const hits = tokens.filter((t) => wordSet.has(t) || words.some((w) => w.length >= 4 && (w.includes(t) || t.includes(w))));
        if (hits.length === tokens.length && hits.length >= 1) {
          seenKeys.add(invNorm);
          detectedItems.push({
            name: inv.name,
            category: inv.category,
            confidence: 86,
            matchesInventory: true,
            note: `Matched label keywords (${hits.join(', ')})`,
          });
        } else if (hits.length >= 1 && tokens.length >= 2) {
          seenKeys.add(invNorm);
          uncertainItems.push({
            name: inv.name,
            category: inv.category,
            confidence: 65,
            reason: `Partial label match ("${hits.join(', ')}") — confirm if clearly visible`,
          });
        }
      }
    }

    // Pass 2: Match Nigerian catalogue products & brands (Peak, Indomie, Golden Penny, Milo, Ariel, etc.)
    for (const prod of catalogProducts) {
      if (!prod.isActive) continue;
      const pNorm = normalizeProductToken(prod.name);
      if (!pNorm || seenKeys.has(pNorm)) continue;

      const brandNorm = normalizeProductToken(prod.brand || '');
      const aliases = (prod.alternativeNames || []).map((a) => normalizeProductToken(a)).filter(Boolean);
      const invMatch = findMatchedInv(prod, prod.name);

      const exactPhraseHit =
        normText.includes(pNorm) ||
        aliases.some((al) => al.length >= 4 && normText.includes(al));

      if (exactPhraseHit) {
        seenKeys.add(pNorm);
        detectedItems.push({
          name: prod.name,
          category: prod.category,
          confidence: 90,
          matchesInventory: Boolean(invMatch),
          note: prod.brand ? `Detected ${prod.brand} label in photo` : 'Matched catalogue label text',
        });
        continue;
      }

      // Brand + distinctive product token
      const pTokens = pNorm.split(' ').filter((t) => t.length >= 4 && !GENERIC_TOKENS.has(t));
      const brandHit = brandNorm && brandNorm.length >= 4 && normText.includes(brandNorm);
      const tokenHits = pTokens.filter((t) => wordSet.has(t));

      if (brandHit && tokenHits.length >= 1) {
        seenKeys.add(pNorm);
        detectedItems.push({
          name: prod.name,
          category: prod.category,
          confidence: 84,
          matchesInventory: Boolean(invMatch),
          note: `Matched brand "${prod.brand}" + "${tokenHits[0]}"`,
        });
      } else if (brandHit && pTokens.length === 0) {
        seenKeys.add(pNorm);
        uncertainItems.push({
          name: prod.name,
          category: prod.category,
          confidence: 64,
          reason: `Brand "${prod.brand}" label detected — confirm exact variant`,
        });
      }
    }
  }

  // Pass 3: Inventory items not observed in visible printed labels
  const detectedLower = new Set(
    [...detectedItems, ...uncertainItems].map((x) => normalizeProductToken(x.name))
  );
  const suspectedMissing: ScanSuspectedMissing[] = inventory
    .filter((inv) => !detectedLower.has(normalizeProductToken(inv.name)))
    .sort((a, b) => {
      const rank = (s: string) => (s === 'out_of_stock' ? 0 : s === 'running_low' ? 1 : 2);
      return rank(a.status) - rank(b.status);
    })
    .slice(0, 10)
    .map((inv) => ({
      name: inv.name,
      category: inv.category,
      confidence: inv.status === 'out_of_stock' ? 88 : inv.status === 'running_low' ? 74 : 55,
      reason:
        inv.status === 'out_of_stock'
          ? 'Currently out of stock in pantry and not read in this photo'
          : 'Printed label not detected in this photo (may be unlabelled fresh food or stored elsewhere)',
      estimatedPrice: inv.purchasePrice > 0 ? inv.purchasePrice : undefined,
    }));

  if (words.length === 0) {
    return {
      canAnalyze: true,
      summary:
        'Photo captured cleanly. No printed packaging text was legible (common for fresh vegetables, unlabelled containers, or handwritten bins) — confirm any missing items from the checklist alongside your photo.',
      rawOcrText: cleanedRaw,
      detectedItems: [],
      partiallyHidden: [],
      uncertainItems: [],
      suspectedMissing,
    };
  }

  const summary =
    detectedItems.length > 0
      ? `Read ${detectedItems.length} printed item(s) directly from your photo via offline OCR${
          uncertainItems.length > 0 ? ` (${uncertainItems.length} partial match needs confirmation)` : ''
        }.`
      : `Read ${words.length} text token(s) from photo, with ${uncertainItems.length} possible label match(es). Review your photo and confirm any missing items below.`;

  return {
    canAnalyze: true,
    summary,
    rawOcrText: cleanedRaw,
    detectedItems: detectedItems.slice(0, 24),
    partiallyHidden: [],
    uncertainItems: uncertainItems.slice(0, 12),
    suspectedMissing,
  };
}

function parseAmountNumber(raw: string): number {
  const cleaned = raw.replace(/[,₦NGN\s]/gi, '');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function extractDateIso(text: string, fallbackIso: string): string {
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${isoMatch[1]}-${m}-${d}`;
  }

  const dmyMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmyMatch) {
    const a = Number(dmyMatch[1]);
    const b = Number(dmyMatch[2]);
    // DD/MM/YYYY default in Nigeria
    const day = (a > 12 || b <= 12 ? a : b).toString().padStart(2, '0');
    const month = (a > 12 || b <= 12 ? b : a).toString().padStart(2, '0');
    return `${dmyMatch[3]}-${month}-${day}`;
  }

  return fallbackIso;
}

function detectShoppingPlaceAndMerchant(
  lines: string[],
  fullLower: string
): { merchant: string; place: ShoppingPlace | ''; kind: ReceiptDocumentKind } {
  const hasMarketHit = KNOWN_MARKETS.some((kw) => fullLower.includes(kw));
  const hasSuperHit = KNOWN_SUPERMARKETS.some((kw) => fullLower.includes(kw));

  const place: ShoppingPlace | '' =
    hasSuperHit && !hasMarketHit
      ? 'SUPERMARKET'
      : hasMarketHit && !hasSuperHit
        ? 'MARKET'
        : hasSuperHit
          ? 'SUPERMARKET'
          : /\b(credit|cr:|salary|nip|transfer|inflow|ekedc|ikeja electric|internet|airtime)\b/i.test(fullLower)
            ? ''
            : 'SUPERMARKET';

  let merchant = '';
  for (const line of lines.slice(0, 5)) {
    const trimmed = line.replace(/[|*_#]+/g, ' ').trim();
    if (
      trimmed.length >= 3 &&
      !/^(receipt|invoice|date|time|qty|item|desc|tel|phone|welcome|thank you|\d+[/-]\d+)/i.test(trimmed)
    ) {
      merchant = trimmed.split(/[·|]/)[0].trim().slice(0, 80);
      break;
    }
  }
  if (!merchant) {
    merchant = place === 'MARKET' ? 'Local Market Purchase' : place === 'SUPERMARKET' ? 'Supermarket Receipt' : 'Household Slip';
  }

  const isIncome = /\b(credit alert|cr:|salary|inflow|credited|payment received|refund received)\b/i.test(fullLower);
  const kind: ReceiptDocumentKind = isIncome
    ? 'income_receipt'
    : /\b(nip|bank transfer|transfer slip|acct|iban|session id)\b/i.test(fullLower)
      ? 'bank_transfer'
      : /\binvoice\b/i.test(fullLower)
        ? 'invoice'
        : place === 'MARKET'
          ? 'market_receipt'
          : place === 'SUPERMARKET'
            ? 'supermarket_receipt'
            : 'general_expense';

  return { merchant, place, kind };
}

function isSummaryOrMetaLine(lower: string): boolean {
  return /\b(sub[\s-]?total|total|grand total|final total|amount paid|balance|change|cash|card|transfer|vat|tax|discount|delivery|service charge|thank you|cashier|pos|terminal|receipt\s*#|date:|time:|ref:)\b/i.test(
    lower
  );
}

/**
 * Deterministic non-AI parser for multi-page Nigerian receipt OCR or pasted e-receipt text.
 */
export function parseOfflineReceiptText(
  rawText: string,
  opts: {
    defaultDate: string;
    catalogProducts: CatalogProduct[];
    learnedMatches: LearnedProductMatch[];
  }
): OfflineReceiptParseResult {
  const cleaned = rawText.trim();
  if (cleaned.length < 4) {
    return {
      canAnalyze: false,
      cannotAnalyzeReason: 'No legible receipt text was found. Upload a sharper photo, paste receipt text, or enter items manually below.',
      summary: '',
      rawExtractedText: cleaned,
      documentKind: 'supermarket_receipt',
      transactionType: 'expense',
      shoppingPlace: 'SUPERMARKET',
      merchant: '',
      receiptDate: opts.defaultDate,
      receiptTime: '',
      receiptNumber: '',
      transactionReference: '',
      paymentMethod: 'Cash',
      subtotal: 0,
      discounts: 0,
      tax: 0,
      vat: 0,
      deliveryCharges: 0,
      serviceCharges: 0,
      finalTotal: 0,
      items: [],
    };
  }

  // Split lines (and semicolons if user pasted compact single-line breakdown)
  const rawLines = cleaned
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const fullLower = cleaned.toLowerCase();

  const { merchant, place, kind } = detectShoppingPlaceAndMerchant(rawLines, fullLower);
  const receiptDate = extractDateIso(cleaned, opts.defaultDate);
  const txType: 'income' | 'expense' = kind === 'income_receipt' ? 'income' : 'expense';

  const timeMatch = cleaned.match(/\b(\d{1,2}:\d{2}(?:\s?[APap][Mm])?)\b/);
  const receiptTime = timeMatch ? timeMatch[1] : '';

  const recNumMatch = cleaned.match(/(?:receipt|inv(?:oice)?|bill)\s*(?:no|num|#|:)?\s*[:#-]?\s*([A-Z0-9-]{3,24})/i);
  const receiptNumber = recNumMatch ? recNumMatch[1] : '';

  const refMatch = cleaned.match(/(?:ref(?:erence)?|rrn|stan|tx\s*id)\s*[:#-]?\s*([A-Z0-9-]{4,32})/i);
  const transactionReference = refMatch ? refMatch[1] : '';

  let paymentMethod = 'Cash';
  if (/\b(debit card|pos|mastercard|visa|verve|card)\b/i.test(fullLower)) paymentMethod = 'Debit Card';
  else if (/\b(transfer|nip|opay|palmpay|moniepoint|kuda|bank)\b/i.test(fullLower)) paymentMethod = 'Bank Transfer';
  else if (/\b(wallet|ussd)\b/i.test(fullLower)) paymentMethod = 'Mobile Wallet';

  let subtotal = 0;
  let discounts = 0;
  let vat = 0;
  let tax = 0;
  let deliveryCharges = 0;
  let serviceCharges = 0;
  let finalTotal = 0;

  const items: OfflineParsedReceiptLine[] = [];

  for (const line of rawLines) {
    const lower = line.toLowerCase();

    // Summary amounts
    const tailNumMatch = line.match(/(?:₦|ngn)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)\s*$/i);
    const tailVal = tailNumMatch ? parseAmountNumber(tailNumMatch[1]) : 0;

    if (/\bsub[\s-]?total\b/i.test(lower) && tailVal > 0) {
      subtotal = tailVal;
      continue;
    }
    if (/\bdiscount\b/i.test(lower) && tailVal > 0) {
      discounts += tailVal;
      continue;
    }
    if (/\bvat\b/i.test(lower) && tailVal > 0) {
      vat += tailVal;
      continue;
    }
    if (/\btax\b/i.test(lower) && tailVal > 0) {
      tax += tailVal;
      continue;
    }
    if (/\bdelivery\b/i.test(lower) && tailVal > 0) {
      deliveryCharges += tailVal;
      continue;
    }
    if (/\bservice\s*(?:charge|fee)\b/i.test(lower) && tailVal > 0) {
      serviceCharges += tailVal;
      continue;
    }
    if (/\b(final total|grand total|total amount|amount paid|total\s*:|total\b)/i.test(lower) && tailVal > 0) {
      finalTotal = Math.max(finalTotal, tailVal);
      continue;
    }

    if (isSummaryOrMetaLine(lower)) continue;

    // Try matching item patterns:
    // Pattern A: "<name> x <qty> <unit?> @ <unitPrice> = <total>" or "<name> x <qty> <unit?> = <total>"
    const patA = line.match(
      /^(.+?)\s+[x*×]\s*(\d+(?:\.\d+)?)\s*([A-Za-z]+)?(?:\s*@\s*(?:₦|ngn)?\s*([0-9][0-9,]*(?:\.\d{1,2})?))?\s*(?:=|\s)\s*(?:₦|ngn)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)$/i
    );
    // Pattern B: "<qty> x? <unit?> <name>  <total>"
    const patB = !patA
      ? line.match(
          /^(\d+(?:\.\d+)?)\s*(?:[x*×]\s*)?(kg|g|ml|l|pcs|pc|packs?|tins?|bottles?|bags?|sachets?|rolls?|crates?|cartons?|dozens?|bunches?|tubes?)?\s+([A-Za-z][A-Za-z0-9\s()'&/.-]{2,}?)\s+(?:₦|ngn)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)$/i
        )
      : null;
    // Pattern C: "<name>   <total>"
    const patC = !patA && !patB
      ? line.match(/^([A-Za-z][A-Za-z0-9\s()'&/.-]{2,}?)\s+(?:=|[-–])?\s*(?:₦|ngn)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)$/i)
      : null;

    let rawName = '';
    let qty = 1;
    let rawUnit = '';
    let unitPrice = 0;
    let totalPrice = 0;

    if (patA) {
      rawName = patA[1].trim();
      qty = Math.max(0.1, Number(patA[2]) || 1);
      if (patA[3] && KNOWN_UNITS.includes(patA[3].toLowerCase())) {
        rawUnit = normalizeUnit(patA[3]);
      }
      unitPrice = patA[4] ? parseAmountNumber(patA[4]) : 0;
      totalPrice = parseAmountNumber(patA[5]);
      if (unitPrice === 0 && totalPrice > 0) unitPrice = Math.round(totalPrice / qty);
    } else if (patB) {
      qty = Math.max(0.1, Number(patB[1]) || 1);
      rawUnit = patB[2] ? normalizeUnit(patB[2]) : '';
      rawName = patB[3].trim();
      totalPrice = parseAmountNumber(patB[4]);
      unitPrice = qty > 0 ? Math.round(totalPrice / qty) : totalPrice;
    } else if (patC) {
      rawName = patC[1].trim();
      totalPrice = parseAmountNumber(patC[2]);
      unitPrice = totalPrice;
    }

    if (!rawName || totalPrice <= 0 || rawName.length < 2) continue;
    // Avoid parsing lone dates/phones as product names
    if (/^\d+$/.test(rawName)) continue;

    const match = matchReceiptLineToCatalogue(
      rawName,
      opts.catalogProducts,
      opts.learnedMatches,
      place || undefined
    );

    items.push({
      originalDescription: rawName,
      productName: match.product?.name || rawName,
      brand: match.product?.brand,
      quantity: qty,
      unit: rawUnit || match.suggestedUnit || 'pieces',
      unitPrice,
      totalPrice,
      category: match.matchedBy !== 'unmatched' ? match.suggestedCategory : 'Needs Review',
      confidenceScore: match.confidenceScore,
    });
  }

  const itemsSum = items.reduce((s, i) => s + i.totalPrice, 0);
  if (finalTotal === 0) {
    finalTotal = Math.max(0, itemsSum - discounts + vat + tax + deliveryCharges + serviceCharges);
  }
  if (finalTotal === 0) {
    // Fallback: largest Naira figure mentioned in text
    const allNums = [...cleaned.matchAll(/(?:₦|ngn|amt[:\s]*)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi)]
      .map((m) => parseAmountNumber(m[1]))
      .filter((n) => n > 0);
    if (allNums.length > 0) finalTotal = Math.max(...allNums);
  }

  return {
    canAnalyze: true,
    summary:
      items.length > 0
        ? `Offline OCR parsed ${items.length} item(s) from ${merchant} (${finalTotal > 0 ? `total ${finalTotal.toLocaleString()}` : 'review total below'}).`
        : `Read receipt text from ${merchant}. Review or add item lines below before saving.`,
    rawExtractedText: cleaned,
    documentKind: kind,
    transactionType: txType,
    shoppingPlace: place,
    merchant,
    receiptDate,
    receiptTime,
    receiptNumber,
    transactionReference,
    paymentMethod,
    subtotal: subtotal || itemsSum,
    discounts,
    tax,
    vat,
    deliveryCharges,
    serviceCharges,
    finalTotal,
    items,
  };
}

/**
 * Deterministic non-AI parser for bank alerts, POS slips, or pasted income/expense notes.
 */
function parseSingleBankAlertBlock(
  blockText: string,
  defaultDate: string
): OfflineBankSlipParseResult['detectedTransactions'][number] | null {
  const lower = blockText.toLowerCase();
  const isCredit = /\b(credit|cr:|cr\b|credited|salary|inflow|deposit|refund|received)\b/i.test(lower);
  const type: 'income' | 'expense' = isCredit ? 'income' : 'expense';

  const amtMatch =
    blockText.match(/(?:amt|amount|total|paid|sum)\s*[:=]?\s*(?:₦|ngn)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) ||
    blockText.match(/(?:₦|ngn)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) ||
    blockText.match(/\b([0-9]{1,3}(?:,[0-9]{3})+(?:\.\d{1,2})?)\b/);
  const amount = amtMatch ? parseAmountNumber(amtMatch[1]) : 0;
  if (amount <= 0) return null;

  let paymentMethod = 'Bank Transfer';
  if (/\b(pos|card|mastercard|visa|verve)\b/i.test(lower)) paymentMethod = 'Debit Card';
  else if (/\bcash\b/i.test(lower)) paymentMethod = 'Cash';
  else if (/\b(opay|palmpay|moniepoint|wallet)\b/i.test(lower)) paymentMethod = 'Mobile Wallet';

  let category = type === 'income' ? 'Other Income' : 'Household Shopping';
  if (type === 'income') {
    if (/\b(salary|payroll|wages)\b/i.test(lower)) category = 'Salary & Wages';
    else if (/\b(business|sales|client|invoice)\b/i.test(lower)) category = 'Business Revenue';
    else if (/\b(allowance|upkeep)\b/i.test(lower)) category = 'Household Allowance';
    else if (/\b(dividend|interest|investment)\b/i.test(lower)) category = 'Investments & Dividends';
  } else {
    if (/\b(ekedc|ikeja electric|aedc|power|electricity|nepa|internet|fiber|dstv|gotv|airtime|data)\b/i.test(lower))
      category = 'Utilities';
    else if (/\b(shoprite|spar|justrite|ebeano|bokku|freshmart|market|grocery|groceries|rice|tomato|milk)\b/i.test(lower))
      category = 'Groceries';
    else if (/\b(uber|bolt|fuel|petrol|diesel|transport|fare)\b/i.test(lower)) category = 'Transportation';
    else if (/\b(pharmacy|hospital|clinic|med|drug|health)\b/i.test(lower)) category = 'Healthcare';
    else if (/\b(ariel|omo|hypo|detergent|laundry|soap)\b/i.test(lower)) category = 'Cleaning & Laundry';
  }

  const lines = blockText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const descLine =
    lines.find((l) => /(?:desc|narration|merchant|from|to|remark)\s*:/i.test(l)) ||
    lines.find((l) => l.length >= 4 && !/^(acct|bal)/i.test(l)) ||
    lines[0];
  const title = descLine
    .replace(/^(?:desc(?:ription)?|narration|merchant|remark)\s*:\s*/i, '')
    .slice(0, 90);

  const date = extractDateIso(blockText, defaultDate);

  return {
    title: title || (type === 'income' ? 'Bank Credit Alert' : 'Scanned Expense Slip'),
    amount,
    type,
    category,
    date,
    paymentMethod,
    description: blockText.slice(0, 200),
    confidence: 88,
  };
}

export function parseOfflineBankSlip(
  rawText: string,
  defaultDate: string
): OfflineBankSlipParseResult {
  const cleaned = rawText.trim();
  if (cleaned.length < 4) {
    return {
      canAnalyze: false,
      cannotAnalyzeReason: 'No legible slip or alert text detected. Upload a sharper photo or type the entry manually.',
      summary: '',
      detectedTransactions: [],
    };
  }

  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const alertLines = lines.filter(
    (l) => /\b(credit|debit|alert|pos|transfer|salary|paid|received)\b/i.test(l) && /(?:₦|ngn|[0-9],[0-9]{3})/i.test(l)
  );

  const detected =
    alertLines.length >= 2
      ? alertLines
          .map((line) => parseSingleBankAlertBlock(line, defaultDate))
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      : [parseSingleBankAlertBlock(cleaned, defaultDate)].filter((x): x is NonNullable<typeof x> => Boolean(x));

  if (detected.length === 0) {
    return {
      canAnalyze: false,
      cannotAnalyzeReason: 'Could not detect a Naira amount in this image or text. Enter the amount manually below.',
      summary: '',
      detectedTransactions: [],
    };
  }

  return {
    canAnalyze: true,
    summary: `Offline OCR detected ${detected.length} transaction entry(s) without AI.`,
    detectedTransactions: detected,
  };
}
