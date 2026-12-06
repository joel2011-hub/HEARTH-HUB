import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Upload,
  VideoOff,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  MEASUREMENT_UNITS,
  PRODUCT_CATEGORY_GROUPS,
  type ReceiptDocumentKind,
  type ReceiptLineItem,
  type ShoppingPlace,
} from '../../types/homebase';
import { runLocalOcrOnImages } from '../../utils/browserOcr';
import {
  detectDuplicateReceipts,
  matchReceiptLineToCatalogue,
  reconcileReceiptTotals,
  searchCatalogueProducts,
} from '../../utils/catalogue';
import { formatCurrency } from '../../utils/finance';
import { parseOfflineBankSlip, parseOfflineReceiptText } from '../../utils/offlineScanner';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

interface DetectedFinanceDraft {
  id: string;
  selected: boolean;
  title: string;
  amount: string;
  type: 'income' | 'expense';
  category: string;
  date: string;
  paymentMethod: string;
  description: string;
  confidence?: number;
}

interface StagedPage {
  id: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  sha256: string;
  name: string;
}

interface FinanceScannerModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate?: string;
}

async function compressReceiptFile(
  source: File | HTMLCanvasElement,
  fileName: string
): Promise<StagedPage> {
  let canvas: HTMLCanvasElement;
  if (source instanceof HTMLCanvasElement) {
    canvas = source;
  } else {
    const imgUrl = URL.createObjectURL(source);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image file'));
        el.src = imgUrl;
      });
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  let sha256 = '';
  try {
    const raw = atob(dataUrl.split(',')[1] || '');
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    sha256 = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    sha256 = `len-${dataUrl.length}-${Date.now()}`;
  }

  return {
    id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mimeType: 'image/jpeg',
    dataUrl,
    sha256,
    name: fileName,
  };
}

export const FinanceScannerModal: React.FC<FinanceScannerModalProps> = ({
  open,
  onClose,
  defaultDate,
}) => {
  const {
    household,
    receipts,
    catalogProducts,
    productCategories,
    learnedMatches,
    saveTransaction,
    saveScannedReceipt,
    pushToast,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const todayIso = defaultDate || new Date().toISOString().slice(0, 10);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const receiptFileRef = useRef<HTMLInputElement | null>(null);
  const slipFileRef = useRef<HTMLInputElement | null>(null);

  const [scannerTab, setScannerTab] = useState<'receipt' | 'quick_slip'>('receipt');

  // Camera shared
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  // Itemized Multi-Page Receipt State
  const [pages, setPages] = useState<StagedPage[]>([]);
  const [receiptTextInput, setReceiptTextInput] = useState('');
  const [scanStage, setScanStage] = useState('');
  const [analyzingReceipt, setAnalyzingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState('');
  const [receiptSummary, setReceiptSummary] = useState('');
  const [reviewReady, setReviewReady] = useState(false);
  const [showRawText, setShowRawText] = useState(false);

  // Editable Receipt Form State
  const [docKind, setDocKind] = useState<ReceiptDocumentKind>('supermarket_receipt');
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [shoppingPlace, setShoppingPlace] = useState<ShoppingPlace | ''>('SUPERMARKET');
  const [merchant, setMerchant] = useState('');
  const [receiptDate, setReceiptDate] = useState(todayIso);
  const [receiptTime, setReceiptTime] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [txReference, setTxReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [discounts, setDiscounts] = useState('0');
  const [tax, setTax] = useState('0');
  const [vat, setVat] = useState('0');
  const [deliveryCharges, setDeliveryCharges] = useState('0');
  const [serviceCharges, setServiceCharges] = useState('0');
  const [finalTotal, setFinalTotal] = useState('0');
  const [rawExtractedText, setRawExtractedText] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');
  const [restockToInventory, setRestockToInventory] = useState(true);
  const [lineItems, setLineItems] = useState<ReceiptLineItem[]>([]);
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [activeLineSearchId, setActiveLineSearchId] = useState<string | null>(null);

  // Quick Bank-Alert / Multi-Slip Mode State
  const [slipInputMode, setSlipInputMode] = useState<'image' | 'text'>('text');
  const [slipPreviewUrl, setSlipPreviewUrl] = useState<string | null>(null);
  const [slipMime, setSlipMime] = useState('image/jpeg');
  const [slipRawText, setSlipRawText] = useState('');
  const [analyzingSlip, setAnalyzingSlip] = useState(false);
  const [slipSummary, setSlipSummary] = useState('');
  const [slipError, setSlipError] = useState('');
  const [drafts, setDrafts] = useState<DetectedFinanceDraft[]>([]);
  const [savingSlip, setSavingSlip] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
    } else if (defaultDate) {
      setReceiptDate(defaultDate);
    }
    return () => stopCamera();
  }, [open, defaultDate]);

  const validCategoryNames = useMemo(() => productCategories.map((c) => c.name), [productCategories]);

  const reconciliation = useMemo(
    () =>
      reconcileReceiptTotals({
        items: lineItems,
        discounts: Number(discounts) || 0,
        tax: Number(tax) || 0,
        vat: Number(vat) || 0,
        deliveryCharges: Number(deliveryCharges) || 0,
        serviceCharges: Number(serviceCharges) || 0,
        finalTotal: Number(finalTotal) || 0,
      }),
    [lineItems, discounts, tax, vat, deliveryCharges, serviceCharges, finalTotal]
  );

  const duplicateMatch = useMemo(() => {
    if (!reviewReady) return null;
    return detectDuplicateReceipts(
      {
        merchant: merchant.trim(),
        receiptDate,
        totalAmount: Number(finalTotal) || 0,
        receiptNumber: receiptNumber.trim() || undefined,
        transactionReference: txReference.trim() || undefined,
        imageHashes: pages.map((p) => p.sha256),
      },
      receipts
    );
  }, [reviewReady, merchant, receiptDate, finalTotal, receiptNumber, txReference, pages, receipts]);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is unavailable here. Upload receipt photos or paste receipt text instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera access was declined. Upload receipt photos or paste text below.');
    }
  };

  const capturePageFromCamera = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const maxW = 1400;
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = Math.min(1, maxW / vw);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (scannerTab === 'quick_slip') {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      setSlipPreviewUrl(dataUrl);
      setSlipMime('image/jpeg');
      stopCamera();
      await runSlipScan({ dataUrl, mimeType: 'image/jpeg' });
      return;
    }

    if (pages.length >= 5) {
      pushToast('Maximum of 5 pages per receipt reached.', 'warning');
      stopCamera();
      return;
    }

    const page = await compressReceiptFile(canvas, `camera-page-${pages.length + 1}.jpg`);
    setPages((prev) => [...prev, page].slice(0, 5));
    stopCamera();
    pushToast(`Added receipt page ${pages.length + 1}.`, 'info');
  };

  const handleReceiptFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setScanStage('Compressing receipt page(s)...');
    try {
      const remainingSlots = Math.max(0, 5 - pages.length);
      const selectedFiles = files.slice(0, remainingSlots);
      const compressed: StagedPage[] = [];
      for (const f of selectedFiles) {
        compressed.push(await compressReceiptFile(f, f.name));
      }
      setPages((prev) => [...prev, ...compressed].slice(0, 5));
    } catch {
      pushToast('Could not read one of the selected image files.', 'error');
    } finally {
      setScanStage('');
      e.target.value = '';
    }
  };

  const makeBlankLine = (): ReceiptLineItem => ({
    id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    originalDescription: '',
    productName: '',
    quantity: 1,
    unit: 'pieces',
    unitPrice: 0,
    totalPrice: 0,
    category: productCategories[0]?.name || 'Grains and Staples',
    shoppingPlace: shoppingPlace || undefined,
    confidence: 'medium',
    confidenceScore: 100,
    syncToInventory: true,
  });

  const startManualBlankReceipt = () => {
    setReceiptError('');
    setReceiptSummary('');
    setDocKind('market_receipt');
    setTxType('expense');
    setShoppingPlace('MARKET');
    setMerchant('');
    setReceiptDate(todayIso);
    setReceiptTime('');
    setReceiptNumber('');
    setTxReference('');
    setPaymentMethod('Cash');
    setDiscounts('0');
    setTax('0');
    setVat('0');
    setDeliveryCharges('0');
    setServiceCharges('0');
    setFinalTotal('0');
    setRawExtractedText('');
    setLineItems([makeBlankLine()]);
    setReviewReady(true);
  };

  const runReceiptScan = async () => {
    if (pages.length === 0 && receiptTextInput.trim().length < 4) {
      pushToast('Add at least 1 receipt photo or paste receipt text first.', 'warning');
      return;
    }

    setAnalyzingReceipt(true);
    setReceiptError('');
    setReceiptSummary('');
    setScanStage(
      pages.length > 0
        ? `Analyzing ${pages.length} receipt photo(s) with AI Vision...`
        : 'Analyzing receipt text...'
    );

    try {
      type NormalizedScanPayload = ReturnType<typeof parseOfflineReceiptText>;
      let data: NormalizedScanPayload | null = null;
      let usedAiVision = false;

      // 1. Try Hybrid AI Vision (/api/scan-receipt) first when available
      try {
        const res = await fetch('/api/scan-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images: pages.map((p) => ({
              imageBase64: p.dataUrl.split(',')[1] || '',
              mimeType: p.mimeType,
            })),
            rawText: receiptTextInput.trim(),
            currency,
            today: todayIso,
            validCategories: validCategoryNames,
            learnedHints: learnedMatches.slice(0, 40).map((m) => ({
              rawText: m.rawText,
              productName: m.productName,
              category: m.category,
            })),
          }),
        });

        if (res.ok) {
          const aiJson = (await res.json()) as Record<string, unknown>;
          if (aiJson && typeof aiJson.canAnalyze === 'boolean') {
            if (!aiJson.canAnalyze) {
              setReceiptError(
                String(aiJson.cannotAnalyzeReason || '') ||
                  'Photo text was faint or unreadable. Photos stay attached—complete the item rows manually below.'
              );
              if (!reviewReady) startManualBlankReceipt();
              return;
            }
            const rawItems = Array.isArray(aiJson.items) ? aiJson.items : [];
            const rawPlace = String(aiJson.shoppingPlace || '').toUpperCase();
            const normalizedPlace: ShoppingPlace | '' =
              rawPlace === 'MARKET' || rawPlace === 'SUPERMARKET' ? (rawPlace as ShoppingPlace) : '';
            const rawKind = String(aiJson.documentKind || '');
            const validKinds: ReceiptDocumentKind[] = [
              'supermarket_receipt',
              'market_receipt',
              'general_expense',
              'invoice',
              'bank_transfer',
              'income_receipt',
              'other',
            ];
            const docKindVal = validKinds.includes(rawKind as ReceiptDocumentKind)
              ? (rawKind as ReceiptDocumentKind)
              : normalizedPlace === 'MARKET'
                ? 'market_receipt'
                : 'supermarket_receipt';

            data = {
              canAnalyze: true,
              cannotAnalyzeReason: '',
              summary:
                String(aiJson.summary || '') ||
                `Analyzed with AI Vision (${rawItems.length} item${rawItems.length === 1 ? '' : 's'}).`,
              rawExtractedText: String(aiJson.rawExtractedText || receiptTextInput.trim() || ''),
              documentKind: docKindVal,
              transactionType: aiJson.transactionType === 'income' ? 'income' : 'expense',
              shoppingPlace: normalizedPlace,
              merchant: String(aiJson.merchant || (normalizedPlace === 'MARKET' ? 'Local Market' : 'Supermarket')),
              receiptDate: String(aiJson.receiptDate || todayIso),
              receiptTime: String(aiJson.receiptTime || ''),
              receiptNumber: String(aiJson.receiptNumber || ''),
              transactionReference: String(aiJson.transactionReference || ''),
              paymentMethod: String(aiJson.paymentMethod || 'Bank Transfer'),
              subtotal: Math.max(0, Number(aiJson.subtotal) || 0),
              discounts: Math.max(0, Number(aiJson.discounts) || 0),
              tax: Math.max(0, Number(aiJson.tax) || 0),
              vat: Math.max(0, Number(aiJson.vat) || 0),
              deliveryCharges: Math.max(0, Number(aiJson.deliveryCharges) || 0),
              serviceCharges: Math.max(0, Number(aiJson.serviceCharges) || 0),
              finalTotal: Math.max(0, Number(aiJson.finalTotal) || 0),
              items: rawItems.map((it: Record<string, unknown>) => ({
                originalDescription: String(it.originalDescription || it.productName || ''),
                productName: String(it.productName || it.originalDescription || ''),
                brand: it.brand ? String(it.brand) : undefined,
                quantity: Math.max(0.1, Number(it.quantity) || 1),
                unit: String(it.unit || 'pieces'),
                unitPrice: Math.max(0, Number(it.unitPrice) || 0),
                totalPrice: Math.max(0, Number(it.totalPrice) || 0),
                category: String(it.category || 'Needs Review'),
                confidenceScore: typeof it.confidenceScore === 'number' ? it.confidenceScore : 90,
              })),
            };
            usedAiVision = true;
          }
        }
      } catch {
        // Fall through to offline OCR fallback seamlessly
      }

      // 2. Fallback to Local Tesseract OCR + Deterministic Parser
      if (!data) {
        let ocrText = '';
        if (pages.length > 0) {
          setScanStage(`Reading ${pages.length} receipt photo(s) with offline OCR...`);
          ocrText = await runLocalOcrOnImages(
            pages.map((p) => p.dataUrl),
            ({ page, totalPages, progress }) => {
              setScanStage(`Reading page ${page} of ${totalPages} offline (${progress}%)...`);
            }
          );
        }

        const combinedText = [ocrText, receiptTextInput.trim()].filter(Boolean).join('\n');
        setScanStage('Matching items against Nigerian catalogue & learned abbreviations...');

        data = parseOfflineReceiptText(combinedText, {
          defaultDate: todayIso,
          catalogProducts,
          learnedMatches,
        });
      }

      if (!data.canAnalyze) {
        setReceiptError(
          data.cannotAnalyzeReason ||
            'Photo text was faint or handwritten. Photos stay attached—complete the item rows manually below.'
        );
        if (!reviewReady) startManualBlankReceipt();
        return;
      }

      setDocKind(data.documentKind);
      setTxType(data.transactionType);
      setShoppingPlace(data.shoppingPlace);
      setMerchant(data.merchant);
      setReceiptDate(data.receiptDate || todayIso);
      setReceiptTime(data.receiptTime);
      setReceiptNumber(data.receiptNumber);
      setTxReference(data.transactionReference);
      setPaymentMethod(data.paymentMethod);
      setDiscounts(String(Math.max(0, data.discounts)));
      setTax(String(Math.max(0, data.tax)));
      setVat(String(Math.max(0, data.vat)));
      setDeliveryCharges(String(Math.max(0, data.deliveryCharges)));
      setServiceCharges(String(Math.max(0, data.serviceCharges)));
      setRawExtractedText(data.rawExtractedText || receiptTextInput || '');
      setRestockToInventory(
        data.transactionType === 'expense' &&
          (data.shoppingPlace === 'MARKET' || data.shoppingPlace === 'SUPERMARKET' || data.items.length > 0)
      );

      const matchedItems: ReceiptLineItem[] = data.items.map((raw, idx) => {
        const desc = String(raw.originalDescription || raw.productName || `Item ${idx + 1}`).trim();
        const match = matchReceiptLineToCatalogue(
          desc,
          catalogProducts,
          learnedMatches,
          data.shoppingPlace || undefined,
          raw.category
        );
        const qty = Math.max(0.1, Number(raw.quantity) || 1);
        const total = Math.max(0, Number(raw.totalPrice) || 0);
        const unitPrice = Math.max(0, Number(raw.unitPrice) || (qty > 0 ? Math.round(total / qty) : 0));

        const chosenCategory =
          match.matchedBy !== 'unmatched'
            ? match.suggestedCategory
            : validCategoryNames.find((c) => c.toLowerCase() === String(raw.category || '').toLowerCase()) ||
              'Needs Review';

        const chosenUnit =
          MEASUREMENT_UNITS.includes(String(raw.unit || '').toLowerCase() as (typeof MEASUREMENT_UNITS)[number])
            ? String(raw.unit).toLowerCase()
            : match.suggestedUnit || 'pieces';

        return {
          id: `line-${Date.now()}-${idx}`,
          originalDescription: desc,
          productId: match.product?.id,
          productName: match.product?.name || String(raw.productName || desc),
          brand: match.product?.brand || raw.brand || undefined,
          quantity: qty,
          unit: chosenUnit,
          unitPrice,
          totalPrice: total > 0 ? total : Number((qty * unitPrice).toFixed(2)),
          category: chosenCategory,
          shoppingPlace: data.shoppingPlace || match.suggestedPlace,
          confidence: usedAiVision && match.confidence === 'low' ? 'medium' : match.confidence,
          confidenceScore: raw.confidenceScore ?? match.confidenceScore,
          syncToInventory: data.transactionType === 'expense',
        };
      });

      const itemsSum = matchedItems.reduce((s, i) => s + i.totalPrice, 0);
      const computedFinal = Math.max(0, Number(data.finalTotal) || itemsSum);
      setFinalTotal(String(computedFinal));
      setLineItems(matchedItems.length > 0 ? matchedItems : [makeBlankLine()]);
      setReceiptSummary(
        usedAiVision ? data.summary : `${data.summary} (Extracted via offline OCR fallback)`
      );
      setReviewReady(true);
    } catch {
      setReceiptError('Could not complete receipt extraction. Photos are still attached—complete items manually below.');
      if (!reviewReady) startManualBlankReceipt();
    } finally {
      setAnalyzingReceipt(false);
      setScanStage('');
    }
  };

  const updateLineItem = (id: string, patch: Partial<ReceiptLineItem>) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
          if (patch.totalPrice === undefined) {
            next.totalPrice = Number(((Number(next.quantity) || 0) * (Number(next.unitPrice) || 0)).toFixed(2));
          }
        }
        return next;
      })
    );
  };

  const handleSaveReceipt = async () => {
    if (!merchant.trim()) {
      pushToast('Please enter a merchant, market seller, or payer name.', 'warning');
      return;
    }
    const validItems = lineItems.filter((i) => i.productName.trim());
    const finalAmt = Math.max(0, Number(finalTotal) || reconciliation.expectedWithAdjustments);
    if (finalAmt <= 0) {
      pushToast('Final total amount must be greater than zero.', 'warning');
      return;
    }

    setSavingReceipt(true);
    try {
      const saved = await saveScannedReceipt({
        receipt: {
          merchant: merchant.trim(),
          receiptDate: receiptDate || todayIso,
          receiptTime: receiptTime.trim() || undefined,
          receiptNumber: receiptNumber.trim() || undefined,
          transactionReference: txReference.trim() || undefined,
          documentKind: docKind,
          transactionType: txType,
          shoppingPlace: shoppingPlace || undefined,
          currency,
          paymentMethod,
          subtotal: reconciliation.calculatedItemsTotal,
          discounts: Math.max(0, Number(discounts) || 0),
          tax: Math.max(0, Number(tax) || 0),
          vat: Math.max(0, Number(vat) || 0),
          deliveryCharges: Math.max(0, Number(deliveryCharges) || 0),
          serviceCharges: Math.max(0, Number(serviceCharges) || 0),
          totalAmount: finalAmt,
          calculatedItemsTotal: reconciliation.calculatedItemsTotal,
          reconciliationDelta: reconciliation.reconciliationDelta,
          rawExtractedText: rawExtractedText.trim() || undefined,
          imageHashes: pages.map((p) => p.sha256),
          items: validItems.map((it) => ({
            ...it,
            shoppingPlace: shoppingPlace || it.shoppingPlace,
          })),
          notes: receiptNotes.trim() || undefined,
        },
        pages: pages.map((p) => ({ mimeType: p.mimeType, dataUrl: p.dataUrl, sha256: p.sha256 })),
        restockToInventory: txType === 'expense' && restockToInventory,
      });

      if (saved) {
        setPages([]);
        setReceiptTextInput('');
        setReviewReady(false);
        setLineItems([]);
        setReceiptSummary('');
        setReceiptError('');
        onClose();
      }
    } finally {
      setSavingReceipt(false);
    }
  };

  // --- Quick Slip Mode (/api/scan-finance) ---
  const makeBlankDraft = (t: 'income' | 'expense' = 'expense'): DetectedFinanceDraft => ({
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    selected: true,
    title: '',
    amount: '',
    type: t,
    category: t === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
    date: todayIso,
    paymentMethod: 'Bank Transfer',
    description: '',
  });

  const handleSlipFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mime = file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setSlipPreviewUrl(dataUrl);
      setSlipMime(mime);
      stopCamera();
      await runSlipScan({ dataUrl, mimeType: mime });
    };
    reader.readAsDataURL(file);
  };

  const runSlipScan = async (opts: { dataUrl?: string; mimeType?: string; text?: string }) => {
    setAnalyzingSlip(true);
    setSlipError('');
    setSlipSummary('');
    try {
      let data: ReturnType<typeof parseOfflineBankSlip> | null = null;
      let usedAiVision = false;

      try {
        const res = await fetch('/api/scan-finance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: opts.dataUrl ? opts.dataUrl.split(',')[1] || '' : undefined,
            mimeType: opts.mimeType || 'image/jpeg',
            rawText: (opts.text || '').trim(),
            currency,
            today: todayIso,
          }),
        });
        if (res.ok) {
          const aiJson = (await res.json()) as Record<string, unknown>;
          if (aiJson && typeof aiJson.canAnalyze === 'boolean') {
            if (!aiJson.canAnalyze) {
              setSlipError(
                String(aiJson.cannotAnalyzeReason || '') ||
                  'Could not detect clear transactions. Add or edit entries manually below.'
              );
              if (drafts.length === 0) setDrafts([makeBlankDraft('expense')]);
              return;
            }
            const txs = Array.isArray(aiJson.detectedTransactions) ? aiJson.detectedTransactions : [];
            data = {
              canAnalyze: true,
              cannotAnalyzeReason: '',
              summary: String(aiJson.summary || `Detected ${txs.length} transaction(s) via AI Vision.`),
              detectedTransactions: txs.map((t: Record<string, unknown>) => ({
                title: String(t.title || 'Scanned Entry'),
                amount: Math.max(0, Number(t.amount) || 0),
                type: t.type === 'income' ? 'income' : 'expense',
                category: String(t.category || 'Other'),
                date: String(t.date || todayIso),
                paymentMethod: String(t.paymentMethod || 'Bank Transfer'),
                description: String(t.description || ''),
                confidence: typeof t.confidence === 'number' ? t.confidence : 90,
              })),
            };
            usedAiVision = true;
          }
        }
      } catch {
        // Fall through to offline OCR fallback
      }

      if (!data) {
        let textToParse = (opts.text || '').trim();
        if (opts.dataUrl) {
          const ocr = await runLocalOcrOnImages([opts.dataUrl]);
          textToParse = [ocr, textToParse].filter(Boolean).join('\n');
        }
        data = parseOfflineBankSlip(textToParse, todayIso);
      }

      if (!data.canAnalyze) {
        setSlipError(
          data.cannotAnalyzeReason ||
            'Could not detect clear transactions. Add or edit entries manually below.'
        );
        if (drafts.length === 0) setDrafts([makeBlankDraft('expense')]);
        return;
      }

      const detected: DetectedFinanceDraft[] = data.detectedTransactions.map((item, idx) => {
        const rowType = item.type;
        const validCats = rowType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
        const matchedCat =
          validCats.find((c) => c.toLowerCase() === item.category.toLowerCase()) || validCats[0];
        return {
          id: `slip-row-${Date.now()}-${idx}`,
          selected: true,
          title: item.title.slice(0, 120) || 'Scanned Entry',
          amount: item.amount > 0 ? String(item.amount) : '',
          type: rowType,
          category: matchedCat,
          date: item.date || todayIso,
          paymentMethod: item.paymentMethod || 'Bank Transfer',
          description: item.description || '',
          confidence: item.confidence,
        };
      });

      setSlipSummary(usedAiVision ? data.summary : `${data.summary} (Offline OCR fallback)`);
      setDrafts(detected.length > 0 ? detected : [makeBlankDraft('expense')]);
    } catch {
      setSlipError('Could not read slip photo text. Enter rows manually below.');
      if (drafts.length === 0) setDrafts([makeBlankDraft('expense')]);
    } finally {
      setAnalyzingSlip(false);
    }
  };

  const handleSaveSelectedSlips = async () => {
    const selected = drafts.filter((d) => d.selected);
    if (selected.length === 0) {
      pushToast('Select at least one row to save.', 'warning');
      return;
    }
    for (const row of selected) {
      if (!row.title.trim() || !(Number(row.amount) > 0)) {
        pushToast('Each selected row needs a title and valid positive amount.', 'warning');
        return;
      }
    }
    setSavingSlip(true);
    try {
      for (const row of selected) {
        await saveTransaction({
          title: row.title.trim(),
          amount: Number(row.amount),
          type: row.type,
          category: row.category,
          date: row.date || todayIso,
          paymentMethod: row.paymentMethod,
          description: row.description.trim() || 'Scanned financial slip',
          receiptRef: slipPreviewUrl ? 'Scanned slip image' : 'Scanned bank alert',
        });
      }
      pushToast(`Saved ${selected.length} transaction(s) to ledger.`, 'success');
      setDrafts([]);
      setSlipPreviewUrl(null);
      setSlipRawText('');
      onClose();
    } finally {
      setSavingSlip(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Photo Receipt & Financial Scanner"
      subtitle="Capture up to 5 Market or Supermarket receipt photos with Hybrid AI Vision & instant offline OCR fallback, or extract Bank Alerts."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            layoutId="scanner-top-mode"
            value={scannerTab}
            onChange={(m) => {
              setScannerTab(m);
              stopCamera();
            }}
            options={[
              { id: 'receipt', label: 'Itemized Receipt Scanner (Up to 5 Pages)' },
              { id: 'quick_slip', label: 'Bank Alert / Quick Income & Expense Slip' },
            ]}
          />
          {scannerTab === 'receipt' && (
            <Button size="sm" variant="ghost" onClick={startManualBlankReceipt}>
              Start Blank Receipt
            </Button>
          )}
        </div>

        {scannerTab === 'receipt' ? (
          <div className="space-y-5">
            {/* Capture / Multi-Page Upload / Text Paste Panel */}
            <div className="rounded-2xl glass-subtle p-4 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 space-y-3">
                  <div className="relative rounded-2xl overflow-hidden bg-[#0A0E14] aspect-[16/10] flex items-center justify-center">
                    {cameraActive ? (
                      <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                    ) : pages.length > 0 ? (
                      <img
                        src={pages[pages.length - 1].dataUrl}
                        alt={`Staged receipt page ${pages.length}`}
                        className="w-full h-full object-contain bg-black/50"
                      />
                    ) : (
                      <div className="text-center p-5 text-white/85 space-y-2">
                        <Receipt className="h-7 w-7 mx-auto opacity-85" />
                        <p className="font-display text-sm font-semibold">
                          Upload 1–5 receipt photos or capture live
                        </p>
                        <p className="text-[11px] text-white/65 max-w-xs mx-auto">
                          Works with long multi-page Shoprite / Spar / Ebeano receipts and handwritten Nigerian market lists.
                        </p>
                      </div>
                    )}

                    {analyzingReceipt && (
                      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center text-white gap-2 p-4 text-center">
                        <Loader2 className="h-7 w-7 animate-spin" />
                        <p className="text-xs font-medium">{scanStage || 'Extracting line items...'}</p>
                      </div>
                    )}
                  </div>

                  {cameraError && (
                    <div className="rounded-xl bg-amber-500/12 text-[#9A5B13] dark:text-[#FCD34D] px-3 py-2 text-xs flex items-start gap-2">
                      <VideoOff className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{cameraError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {!cameraActive ? (
                      <Button size="sm" variant="outline" onClick={startCamera} icon={<Camera className="h-4 w-4" />}>
                        Camera
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" onClick={capturePageFromCamera} icon={<Camera className="h-4 w-4" />}>
                          Capture Page {pages.length + 1}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={stopCamera}>
                          Stop
                        </Button>
                      </>
                    )}

                    <input
                      ref={receiptFileRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleReceiptFilesChange}
                      className="hidden"
                      aria-label="Upload up to 5 receipt images"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => receiptFileRef.current?.click()}
                      icon={<ImagePlus className="h-4 w-4" />}
                      disabled={pages.length >= 5 || analyzingReceipt}
                    >
                      Add Pages ({pages.length}/5)
                    </Button>
                  </div>

                  {pages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {pages.map((pg, idx) => (
                        <div
                          key={pg.id}
                          className="relative w-16 h-16 rounded-xl overflow-hidden border glass-divider group"
                        >
                          <img src={pg.dataUrl} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/70 text-white text-[9px] font-mono">
                            P{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPages((prev) => prev.filter((x) => x.id !== pg.id))}
                            aria-label={`Remove page ${idx + 1}`}
                            className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-black/70 text-white flex items-center justify-center opacity-85 hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <label htmlFor="receipt-raw-paste" className="block text-xs font-medium">
                      Optional: Paste Receipt Text or Handwritten List Summary
                    </label>
                    <textarea
                      id="receipt-raw-paste"
                      rows={5}
                      value={receiptTextInput}
                      onChange={(e) => setReceiptTextInput(e.target.value)}
                      placeholder="Paste receipt text or e-receipt breakdown here (e.g., Shoprite Ikeja: Peak Milk 6 tins @ 950 = 5,700; Golden Penny Semovita 5kg x1 = 7,800; Ariel 2kg x1 = 4,600; VAT = 1,357.50; Total = 19,457.50)"
                      className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-xs leading-relaxed"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setReceiptTextInput(
                          `Justrite Superstore Lagos · Receipt #JR-${todayIso.replace(/-/g, '')}\nDate: ${todayIso}\nPeak Evaporated Milk x 6 tins @ 950 = 5,700\nGolden Penny Semovita 5kg x 1 bag = 7,800\nAriel Detergent 2kg x 1 pack = 4,600\nSubtotal: 18,100\nVAT (7.5%): 1,357.50\nFinal Total: 19,457.50\nPaid by Debit Card`
                        )
                      }
                      className="text-xs font-medium text-[var(--hb-accent)] hover:underline cursor-pointer"
                    >
                      Fill sample Nigerian supermarket receipt
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      onClick={runReceiptScan}
                      loading={analyzingReceipt}
                      disabled={pages.length === 0 && receiptTextInput.trim().length < 4}
                      icon={<Sparkles className="h-4 w-4" />}
                    >
                      Analyze Receipt & Match Catalogue
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {receiptError && (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-[#9A5B13] dark:text-[#FCD34D] flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{receiptError}</span>
              </div>
            )}

            {receiptSummary && (
              <div className="rounded-2xl glass-subtle p-3.5 text-xs flex items-start gap-2">
                <Check className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                <span>{receiptSummary}</span>
              </div>
            )}

            {/* Duplicate Receipt Guard Alert */}
            {duplicateMatch && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 p-3.5 text-xs text-[#9A5B13] dark:text-[#FCD34D] flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Possible Duplicate Receipt Detected</p>
                  <p className="mt-0.5">
                    {duplicateMatch.reason} (Existing: {duplicateMatch.receipt.merchant} on{' '}
                    {duplicateMatch.receipt.receiptDate}). Verify before saving to avoid duplicate entries.
                  </p>
                </div>
              </div>
            )}

            {/* Full Review & Reconciliation Workbench */}
            {reviewReady && (
              <div className="space-y-4 pt-2 border-t glass-divider">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label htmlFor="rec-merchant" className="block font-medium mb-1">
                      Merchant / Market Seller
                    </label>
                    <input
                      id="rec-merchant"
                      type="text"
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      placeholder="e.g., Mile 12 Market or Justrite"
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label htmlFor="rec-place" className="block font-medium mb-1">
                      Shopping Place (Level 1)
                    </label>
                    <select
                      id="rec-place"
                      value={shoppingPlace}
                      onChange={(e) => setShoppingPlace(e.target.value as ShoppingPlace | '')}
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs font-semibold"
                    >
                      <option value="MARKET">Traditional Market</option>
                      <option value="SUPERMARKET">Supermarket</option>
                      <option value="">Non-Shopping / Other</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="rec-kind" className="block font-medium mb-1">
                      Document Type
                    </label>
                    <select
                      id="rec-kind"
                      value={docKind}
                      onChange={(e) => setDocKind(e.target.value as ReceiptDocumentKind)}
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs"
                    >
                      <option value="supermarket_receipt">Supermarket Receipt</option>
                      <option value="market_receipt">Market Receipt / Bill</option>
                      <option value="general_expense">General Expense Slip</option>
                      <option value="invoice">Invoice</option>
                      <option value="bank_transfer">Bank Transfer Slip</option>
                      <option value="income_receipt">Income Slip / Payslip</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="rec-tx-type" className="block font-medium mb-1">
                      Ledger Flow
                    </label>
                    <select
                      id="rec-tx-type"
                      value={txType}
                      onChange={(e) => setTxType(e.target.value as 'income' | 'expense')}
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs"
                    >
                      <option value="expense">Expense (Debit)</option>
                      <option value="income">Income (Credit)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="rec-date" className="block font-medium mb-1">
                      Receipt Date
                    </label>
                    <input
                      id="rec-date"
                      type="date"
                      value={receiptDate}
                      onChange={(e) => setReceiptDate(e.target.value)}
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="rec-method" className="block font-medium mb-1">
                      Payment Method
                    </label>
                    <select
                      id="rec-method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Debit Card">Debit Card</option>
                      <option value="POS">POS</option>
                      <option value="Cash">Cash</option>
                      <option value="Mobile Wallet">Mobile Wallet</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="rec-num" className="block font-medium mb-1">
                      Receipt # (Optional)
                    </label>
                    <input
                      id="rec-num"
                      type="text"
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                      placeholder="Receipt No."
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="rec-ref" className="block font-medium mb-1">
                      Transaction Ref (Optional)
                    </label>
                    <input
                      id="rec-ref"
                      type="text"
                      value={txReference}
                      onChange={(e) => setTxReference(e.target.value)}
                      placeholder="POS / Transfer Ref"
                      className="w-full rounded-xl glass-input px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                {rawExtractedText && (
                  <div className="rounded-xl glass-subtle px-3.5 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowRawText((v) => !v)}
                      className="w-full flex items-center justify-between font-medium text-[#556070] dark:text-[#98A3B3] cursor-pointer"
                    >
                      <span>Raw Extracted Receipt Text</span>
                      {showRawText ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    {showRawText && (
                      <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-[#0E131B] dark:text-[#F4F6FA] max-h-36 overflow-y-auto">
                        {rawExtractedText}
                      </pre>
                    )}
                  </div>
                )}

                {/* Itemized Line Items Review Table */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
                      Extracted Receipt Products ({lineItems.length})
                    </h4>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setLineItems((prev) => [...prev, makeBlankLine()])}
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Add Item Row
                    </Button>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {lineItems.map((line) => {
                      const sugProducts =
                        activeLineSearchId === line.id && line.productName.trim().length >= 2
                          ? searchCatalogueProducts(catalogProducts, { query: line.productName }).slice(0, 4)
                          : [];

                      return (
                        <div key={line.id} className="rounded-2xl glass-subtle p-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                                  line.confidence === 'high'
                                    ? 'bg-emerald-500/15 text-[#15614B] dark:text-[#6EE7B7]'
                                    : line.confidence === 'medium'
                                      ? 'bg-amber-500/15 text-[#9A5B13] dark:text-[#FCD34D]'
                                      : 'bg-red-500/15 text-[#C6382B] dark:text-[#FCA5A5]'
                                }`}
                              >
                                {line.confidence} match
                              </span>
                              {line.originalDescription && line.originalDescription !== line.productName && (
                                <span className="text-[11px] text-[#556070] dark:text-[#98A3B3] truncate">
                                  Receipt line: “{line.originalDescription}”
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              {txType === 'expense' && (
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={line.syncToInventory !== false}
                                    onChange={(e) => updateLineItem(line.id, { syncToInventory: e.target.checked })}
                                    className="accent-[var(--hb-accent)]"
                                  />
                                  <span className="text-[11px]">Sync to Pantry</span>
                                </label>
                              )}
                              <button
                                type="button"
                                onClick={() => setLineItems((prev) => prev.filter((x) => x.id !== line.id))}
                                aria-label="Remove item row"
                                className="p-1 text-[#C6382B] hover:opacity-80 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-4 relative">
                              <input
                                type="text"
                                value={line.productName}
                                onFocus={() => setActiveLineSearchId(line.id)}
                                onBlur={() => setTimeout(() => setActiveLineSearchId(null), 180)}
                                onChange={(e) =>
                                  updateLineItem(line.id, { productName: e.target.value, productId: undefined })
                                }
                                placeholder="Standard product name"
                                aria-label="Product name"
                                className="w-full rounded-xl glass-input px-2.5 py-1.5 text-xs font-medium"
                              />
                              {sugProducts.length > 0 && (
                                <div className="absolute left-0 right-0 z-20 mt-1 rounded-xl glass-dock border glass-divider divide-y glass-divider shadow-lg">
                                  {sugProducts.map((sp) => (
                                    <button
                                      key={sp.id}
                                      type="button"
                                      onMouseDown={() =>
                                        updateLineItem(line.id, {
                                          productId: sp.id,
                                          productName: sp.name,
                                          brand: sp.brand,
                                          category: sp.category,
                                          unit: sp.defaultUnit || line.unit,
                                          confidence: 'high',
                                          confidenceScore: 100,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-left text-[11px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer flex justify-between"
                                    >
                                      <span className="font-medium truncate">{sp.name}</span>
                                      <span className="text-[#556070] dark:text-[#98A3B3] shrink-0 ml-2">{sp.category}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="sm:col-span-3">
                              <select
                                aria-label="Line product category"
                                value={line.category}
                                onChange={(e) => updateLineItem(line.id, { category: e.target.value })}
                                className="w-full rounded-xl glass-input px-2 py-1.5 text-xs"
                              >
                                <option value="Needs Review">Needs Review</option>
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

                            <div className="sm:col-span-1">
                              <input
                                type="number"
                                step="0.5"
                                min="0.1"
                                aria-label="Line quantity"
                                value={line.quantity}
                                onChange={(e) => updateLineItem(line.id, { quantity: Number(e.target.value) || 0 })}
                                className="w-full rounded-xl glass-input px-2 py-1.5 text-xs font-mono"
                              />
                            </div>

                            <div className="sm:col-span-1">
                              <select
                                aria-label="Line unit"
                                value={
                                  MEASUREMENT_UNITS.includes(line.unit as (typeof MEASUREMENT_UNITS)[number])
                                    ? line.unit
                                    : 'pieces'
                                }
                                onChange={(e) => updateLineItem(line.id, { unit: e.target.value })}
                                className="w-full rounded-xl glass-input px-1.5 py-1.5 text-xs"
                              >
                                {MEASUREMENT_UNITS.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-1">
                              <input
                                type="number"
                                min="0"
                                aria-label="Unit price"
                                value={line.unitPrice}
                                onChange={(e) => updateLineItem(line.id, { unitPrice: Number(e.target.value) || 0 })}
                                className="w-full rounded-xl glass-input px-2 py-1.5 text-xs font-mono"
                                title="Unit Price"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <input
                                type="number"
                                min="0"
                                aria-label="Line total price"
                                value={line.totalPrice}
                                onChange={(e) => updateLineItem(line.id, { totalPrice: Number(e.target.value) || 0 })}
                                className="w-full rounded-xl glass-input px-2 py-1.5 text-xs font-mono font-semibold"
                                title="Line Total"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Charges & Reconciliation Panel */}
                <div className="rounded-2xl glass-subtle p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    <div>
                      <label htmlFor="rec-disc" className="block text-[11px] mb-1 text-[#556070] dark:text-[#98A3B3]">
                        Discounts (-)
                      </label>
                      <input
                        id="rec-disc"
                        type="number"
                        min="0"
                        value={discounts}
                        onChange={(e) => setDiscounts(e.target.value)}
                        className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="rec-vat" className="block text-[11px] mb-1 text-[#556070] dark:text-[#98A3B3]">
                        VAT (+)
                      </label>
                      <input
                        id="rec-vat"
                        type="number"
                        min="0"
                        value={vat}
                        onChange={(e) => setVat(e.target.value)}
                        className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="rec-tax" className="block text-[11px] mb-1 text-[#556070] dark:text-[#98A3B3]">
                        Tax (+)
                      </label>
                      <input
                        id="rec-tax"
                        type="number"
                        min="0"
                        value={tax}
                        onChange={(e) => setTax(e.target.value)}
                        className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="rec-deliv" className="block text-[11px] mb-1 text-[#556070] dark:text-[#98A3B3]">
                        Delivery (+)
                      </label>
                      <input
                        id="rec-deliv"
                        type="number"
                        min="0"
                        value={deliveryCharges}
                        onChange={(e) => setDeliveryCharges(e.target.value)}
                        className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="rec-serv" className="block text-[11px] mb-1 text-[#556070] dark:text-[#98A3B3]">
                        Service (+)
                      </label>
                      <input
                        id="rec-serv"
                        type="number"
                        min="0"
                        value={serviceCharges}
                        onChange={(e) => setServiceCharges(e.target.value)}
                        className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="rec-final" className="block text-[11px] mb-1 font-semibold">
                        Final Total ({currency})
                      </label>
                      <input
                        id="rec-final"
                        type="number"
                        min="0"
                        value={finalTotal}
                        onChange={(e) => setFinalTotal(e.target.value)}
                        className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t glass-divider flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                      <span>
                        Items sum: <strong>{formatCurrency(reconciliation.calculatedItemsTotal, currency)}</strong>
                      </span>
                      <span>
                        Expected total:{' '}
                        <strong>{formatCurrency(reconciliation.expectedWithAdjustments, currency)}</strong>
                      </span>
                      {reconciliation.hasMismatch ? (
                        <span className="text-[#D97706] font-semibold">
                          Variance: {reconciliation.reconciliationDelta > 0 ? '+' : ''}
                          {formatCurrency(reconciliation.reconciliationDelta, currency)}
                        </span>
                      ) : (
                        <span className="text-[var(--hb-accent)] font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Totals Reconciled
                        </span>
                      )}
                    </div>

                    {reconciliation.hasMismatch && (
                      <button
                        type="button"
                        onClick={() => setFinalTotal(String(reconciliation.expectedWithAdjustments))}
                        className="text-xs font-semibold text-[var(--hb-accent)] hover:underline cursor-pointer"
                      >
                        Match Final Total to Expected
                      </button>
                    )}
                  </div>
                </div>

                {txType === 'expense' && (
                  <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={restockToInventory}
                      onChange={(e) => setRestockToInventory(e.target.checked)}
                      className="accent-[var(--hb-accent)]"
                    />
                    <span className="font-medium">
                      Sync checked receipt products to unified Household Inventory automatically
                    </span>
                  </label>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  <Button variant="ghost" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button loading={savingReceipt} onClick={handleSaveReceipt}>
                    Save Receipt & Update Ledger
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Quick Bank-Alert / Slip Extractor Mode */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SegmentedControl
                layoutId="finance-slip-mode"
                value={slipInputMode}
                onChange={(m) => {
                  setSlipInputMode(m);
                  if (m === 'text') stopCamera();
                }}
                options={[
                  { id: 'text', label: 'Paste Bank Alert / Slip' },
                  { id: 'image', label: 'Slip Photo / Camera' },
                ]}
              />
            </div>

            {slipInputMode === 'image' ? (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-[#0A0E14] aspect-[16/9] max-h-56 w-full flex items-center justify-center">
                  {cameraActive ? (
                    <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                  ) : slipPreviewUrl ? (
                    <img src={slipPreviewUrl} alt="Uploaded bank slip" className="w-full h-full object-contain bg-black/40" />
                  ) : (
                    <div className="text-center p-5 text-white/85 space-y-1.5">
                      <Receipt className="h-7 w-7 mx-auto opacity-85" />
                      <p className="text-xs">Upload a POS slip, payslip, or bank transfer screenshot</p>
                    </div>
                  )}
                  {analyzingSlip && (
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center text-white gap-2">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <p className="text-xs">Extracting income & expenses...</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!cameraActive ? (
                    <Button size="sm" onClick={startCamera} icon={<Camera className="h-4 w-4" />}>
                      Open Camera
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" onClick={capturePageFromCamera} icon={<Camera className="h-4 w-4" />}>
                        Capture & Scan
                      </Button>
                      <Button size="sm" variant="ghost" onClick={stopCamera}>
                        Stop
                      </Button>
                    </>
                  )}
                  <input
                    ref={slipFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSlipFileUpload}
                    className="hidden"
                    aria-label="Upload slip image"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => slipFileRef.current?.click()}
                    icon={<Upload className="h-4 w-4" />}
                    disabled={analyzingSlip}
                  >
                    Upload Slip Image
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <textarea
                  rows={4}
                  value={slipRawText}
                  onChange={(e) => setSlipRawText(e.target.value)}
                  placeholder="Paste SMS / email bank credit or debit alerts..."
                  className="w-full rounded-2xl glass-input px-4 py-3 text-xs leading-relaxed"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSlipRawText(
                        `Credit Alert: NGN 180,000.00 Household Allowance Transfer received on ${todayIso}.\nDebit Alert: NGN 24,500.00 POS Purchase at FreshMart Groceries on ${todayIso}.`
                      )
                    }
                    className="text-xs font-medium text-[var(--hb-accent)] hover:underline cursor-pointer"
                  >
                    Fill sample alert text
                  </button>
                  <Button
                    size="sm"
                    loading={analyzingSlip}
                    disabled={slipRawText.trim().length < 4}
                    onClick={() => runSlipScan({ text: slipRawText })}
                    icon={<FileText className="h-4 w-4" />}
                  >
                    Extract Transactions
                  </Button>
                </div>
              </div>
            )}

            {slipError && (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-[#9A5B13] dark:text-[#FCD34D]">
                {slipError}
              </div>
            )}
            {slipSummary && (
              <div className="rounded-2xl glass-subtle p-3 text-xs">{slipSummary}</div>
            )}

            <div className="space-y-2.5 pt-2 border-t glass-divider">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#556070] dark:text-[#98A3B3]">
                  Review Transactions ({drafts.length})
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDrafts((p) => [...p, makeBlankDraft('income')])}
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Income Row
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDrafts((p) => [...p, makeBlankDraft('expense')])}
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Expense Row
                  </Button>
                </div>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {drafts.map((row) => (
                  <div key={row.id} className="rounded-2xl glass-subtle p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) => (d.id === row.id ? { ...d, selected: e.target.checked } : d))
                            )
                          }
                          className="accent-[var(--hb-accent)]"
                        />
                        <span>Include</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setDrafts((prev) => prev.filter((x) => x.id !== row.id))}
                        className="p-1 text-[#C6382B] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <select
                        value={row.type}
                        onChange={(e) => {
                          const nt = e.target.value as 'income' | 'expense';
                          setDrafts((prev) =>
                            prev.map((d) =>
                              d.id === row.id
                                ? {
                                    ...d,
                                    type: nt,
                                    category: nt === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
                                  }
                                : d
                            )
                          );
                        }}
                        className="sm:col-span-3 rounded-xl glass-input px-2 py-1.5"
                      >
                        <option value="expense">Expense</option>
                        <option value="income">Income</option>
                      </select>
                      <input
                        type="text"
                        value={row.title}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((d) => (d.id === row.id ? { ...d, title: e.target.value } : d))
                          )
                        }
                        placeholder="Merchant / source"
                        className="sm:col-span-5 rounded-xl glass-input px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        min="1"
                        value={row.amount}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((d) => (d.id === row.id ? { ...d, amount: e.target.value } : d))
                          )
                        }
                        placeholder="Amount"
                        className="sm:col-span-4 rounded-xl glass-input px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                loading={savingSlip}
                disabled={drafts.filter((d) => d.selected).length === 0}
                onClick={handleSaveSelectedSlips}
              >
                Save Selected to Ledger
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
