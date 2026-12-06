import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CreditCard,
  Download,
  FileText,
  History,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useHomeBase } from '../../context/HomeBaseContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PRODUCT_CATEGORY_GROUPS,
  type ReceiptImageAsset,
  type ReceiptRecord,
  type RecurringPayment,
  type ShoppingPlace,
  type Transaction,
} from '../../types/homebase';
import { reconcileReceiptTotals } from '../../utils/catalogue';
import { canLogRecurringForPeriod, formatCurrency, formatDisplayDate, formatPdfCurrency } from '../../utils/finance';
import { FinancialCalendar } from '../finance/FinancialCalendar';
import { FinanceScannerModal } from '../modals/FinanceScannerModal';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

async function compressReplacementImage(file: File) {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = imgUrl;
    });
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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
      sha256 = `rep-${Date.now()}`;
    }
    return { mimeType: 'image/jpeg' as const, dataUrl, sha256 };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export const TransactionsView: React.FC = () => {
  const {
    household,
    transactions,
    receipts,
    productCategories,
    recurringPayments,
    isAdmin,
    can,
    saveTransaction,
    removeTransaction,
    updateReceiptRecord,
    deleteReceiptRecord,
    loadReceiptAssets,
    replaceReceiptAsset,
    saveRecurringPayment,
    logRecurringOccurrence,
    pushToast,
  } = useHomeBase();

  const currency = household?.currency ?? 'NGN';
  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const canRecord = can('recordExpenses');

  const [activeTab, setActiveTab] = useState<'ledger' | 'receipts' | 'calendar' | 'recurring'>('ledger');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerDefaultDate, setScannerDefaultDate] = useState<string | undefined>(undefined);

  // Ledger filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'date_desc' | 'amount_desc' | 'amount_asc'>('date_desc');

  // Receipt History filters & modal state
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptPlaceFilter, setReceiptPlaceFilter] = useState<'ALL' | ShoppingPlace>('ALL');
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptRecord | null>(null);
  const [receiptAssets, setReceiptAssets] = useState<ReceiptImageAsset[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [editingReceipt, setEditingReceipt] = useState(false);
  const [editDraft, setEditDraft] = useState<ReceiptRecord | null>(null);
  const [savingReceiptEdit, setSavingReceiptEdit] = useState(false);
  const replaceImgRef = useRef<HTMLInputElement | null>(null);
  const [replacingAssetId, setReplacingAssetId] = useState<string | null>(null);

  // Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [txPlace, setTxPlace] = useState<ShoppingPlace | ''>('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [description, setDescription] = useState('');
  const [receiptRef, setReceiptRef] = useState('');

  // Recurring Modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recType, setRecType] = useState<'income' | 'expense'>('expense');
  const [recCategory, setRecCategory] = useState<string>('Utilities');
  const [recFreq, setRecFreq] = useState<RecurringPayment['frequency']>('monthly');
  const [recDue, setRecDue] = useState(new Date().toISOString().slice(0, 10));

  const allCategories = useMemo(() => {
    const set = new Set<string>([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]);
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
        if (q && !t.title.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'amount_desc') return b.amount - a.amount;
        if (sortBy === 'amount_asc') return a.amount - b.amount;
        return b.date.localeCompare(a.date);
      });
  }, [transactions, search, typeFilter, categoryFilter, sortBy]);

  const filteredReceipts = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return receipts
      .filter((rec) => {
        if (receiptPlaceFilter !== 'ALL' && rec.shoppingPlace !== receiptPlaceFilter) return false;
        if (!q) return true;
        const itemHay = rec.items.map((i) => `${i.productName} ${i.category}`).join(' ').toLowerCase();
        return (
          rec.merchant.toLowerCase().includes(q) ||
          (rec.receiptNumber || '').toLowerCase().includes(q) ||
          (rec.transactionReference || '').toLowerCase().includes(q) ||
          itemHay.includes(q)
        );
      })
      .sort((a, b) => b.receiptDate.localeCompare(a.receiptDate) || b.createdAt.localeCompare(a.createdAt));
  }, [receipts, receiptSearch, receiptPlaceFilter]);

  const openReceiptDetail = async (rec: ReceiptRecord) => {
    setSelectedReceipt(rec);
    setEditDraft(rec);
    setEditingReceipt(false);
    setReceiptAssets([]);
    setLoadingAssets(true);
    try {
      const assets = await loadReceiptAssets(rec);
      setReceiptAssets(assets);
    } finally {
      setLoadingAssets(false);
    }
  };

  const handleSaveReceiptEdit = async () => {
    if (!editDraft) return;
    setSavingReceiptEdit(true);
    try {
      const recCheck = reconcileReceiptTotals({
        items: editDraft.items,
        discounts: editDraft.discounts,
        tax: editDraft.tax,
        vat: editDraft.vat,
        deliveryCharges: editDraft.deliveryCharges,
        serviceCharges: editDraft.serviceCharges,
        finalTotal: editDraft.totalAmount,
      });
      const updated: ReceiptRecord = {
        ...editDraft,
        calculatedItemsTotal: recCheck.calculatedItemsTotal,
        reconciliationDelta: recCheck.reconciliationDelta,
        subtotal: recCheck.calculatedItemsTotal,
        updatedAt: new Date().toISOString(),
      };
      await updateReceiptRecord(updated);
      setSelectedReceipt(updated);
      setEditDraft(updated);
      setEditingReceipt(false);
    } finally {
      setSavingReceiptEdit(false);
    }
  };

  const handleReplaceReceiptPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedReceipt) return;
    try {
      const compressed = await compressReplacementImage(file);
      await replaceReceiptAsset(selectedReceipt.id, replacingAssetId, compressed);
      const updatedAssets = await loadReceiptAssets({
        ...selectedReceipt,
      });
      setReceiptAssets(updatedAssets);
    } catch {
      pushToast('Could not update receipt image.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const exportReceiptPDF = (rec: ReceiptRecord) => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`${rec.merchant} - Receipt Record`, 14, 20);
    doc.setFontSize(10);
    doc.text(
      `Date: ${rec.receiptDate} | Place: ${rec.shoppingPlace || 'General'} | Payment: ${rec.paymentMethod}`,
      14,
      28
    );
    if (rec.receiptNumber) doc.text(`Receipt #: ${rec.receiptNumber}`, 14, 34);
    let y = 45;
    doc.setFontSize(11);
    doc.text('Items:', 14, y);
    y += 7;
    doc.setFontSize(9);
    for (const item of rec.items.slice(0, 32)) {
      doc.text(
        `${item.productName} (${item.category}) - ${item.quantity} ${item.unit} @ ${formatPdfCurrency(item.unitPrice, rec.currency || currency)} = ${formatPdfCurrency(item.totalPrice, rec.currency || currency)}`,
        14,
        y
      );
      y += 6;
      if (y > 265) break;
    }
    y += 5;
    doc.setFontSize(11);
    doc.text(`Total: ${formatPdfCurrency(rec.totalAmount, rec.currency || currency)}`, 14, y);
    doc.save(`receipt-${rec.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${rec.receiptDate}.pdf`);
    pushToast('Receipt PDF downloaded.', 'success');
  };

  const exportReceiptJSON = (rec: ReceiptRecord) => {
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt-${rec.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Receipt JSON exported.', 'success');
  };

  const openAddTx = (presetDate?: string) => {
    setEditingTx(null);
    setTitle('');
    setAmount('');
    setType('expense');
    setCategory(EXPENSE_CATEGORIES[0]);
    setTxPlace('');
    setDate(presetDate || new Date().toISOString().slice(0, 10));
    setPaymentMethod('Bank Transfer');
    setDescription('');
    setReceiptRef('');
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTitle(tx.title);
    setAmount(String(tx.amount));
    setType(tx.type);
    setCategory(tx.category);
    setTxPlace(tx.shoppingPlace || '');
    setDate(tx.date.slice(0, 10));
    setPaymentMethod(tx.paymentMethod);
    setDescription(tx.description || '');
    setReceiptRef(tx.receiptRef || '');
    setTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    await saveTransaction({
      id: editingTx?.id,
      title: title.trim(),
      amount: num,
      type,
      category,
      shoppingPlace: type === 'expense' && txPlace ? txPlace : undefined,
      receiptId: editingTx?.receiptId,
      date,
      paymentMethod,
      description: description.trim() || undefined,
      receiptRef: receiptRef.trim() || undefined,
    });
    setTxModalOpen(false);
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(recAmount);
    if (!recTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    await saveRecurringPayment({
      title: recTitle.trim(),
      amount: num,
      type: recType,
      category: recCategory,
      frequency: recFreq,
      nextDueDate: recDue,
      paymentMethod: 'Bank Transfer',
      isActive: true,
    });
    setRecModalOpen(false);
    setRecTitle('');
    setRecAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Receipts, Ledger Audit Trail & Scheduled Bills
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Transactions & Receipt History
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            layoutId="tx-main-tab"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'ledger', label: `Transactions (${transactions.length})` },
              { id: 'receipts', label: `Receipts (${receipts.length})` },
              { id: 'calendar', label: 'Calendar' },
              { id: 'recurring', label: `Recurring (${recurringPayments.length})` },
            ]}
          />

          {canRecord && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setScannerDefaultDate(undefined);
                  setScannerOpen(true);
                }}
                icon={<Receipt className="h-4 w-4" />}
              >
                Scan Receipt / Slip
              </Button>
              <Button
                size="sm"
                onClick={() => (activeTab === 'recurring' ? setRecModalOpen(true) : openAddTx())}
                icon={<Plus className="h-4 w-4" />}
              >
                {activeTab === 'recurring' ? 'Add Recurring' : 'Add Transaction'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'calendar' ? (
        <FinancialCalendar
          onAddTransactionForDate={(d) => openAddTx(d)}
          onScanSlipForDate={(d) => {
            setScannerDefaultDate(d);
            setScannerOpen(true);
          }}
        />
      ) : activeTab === 'receipts' ? (
        <div className="space-y-4">
          <div className="rounded-[26px] glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Search receipts by merchant, receipt #, or product bought..."
                className="w-full pl-10 pr-4 py-2 rounded-2xl glass-input text-sm"
              />
            </div>

            <SegmentedControl
              layoutId="receipts-place-filter"
              value={receiptPlaceFilter}
              onChange={setReceiptPlaceFilter}
              options={[
                { id: 'ALL', label: 'All Places' },
                { id: 'MARKET', label: 'Market' },
                { id: 'SUPERMARKET', label: 'Supermarket' },
              ]}
            />
          </div>

          {filteredReceipts.length === 0 ? (
            <div className="rounded-[26px] glass-panel p-12 text-center space-y-3">
              <Receipt className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
              <p className="font-display text-lg font-semibold">No receipts saved in this view</p>
              <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
                Scan a Market or Supermarket receipt to extract line items, store the receipt photos, and sync inventory.
              </p>
              {canRecord && (
                <div className="pt-1">
                  <Button onClick={() => setScannerOpen(true)} icon={<Receipt className="h-4 w-4" />}>
                    Scan First Receipt
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredReceipts.map((rec) => {
                const hasVariance = Math.abs(rec.reconciliationDelta || 0) > 1;
                return (
                  <article
                    key={rec.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openReceiptDetail(rec)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openReceiptDetail(rec);
                      }
                    }}
                    className="rounded-[24px] glass-panel p-5 space-y-3.5 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hb-accent)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          {rec.shoppingPlace ? (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                                rec.shoppingPlace === 'MARKET'
                                  ? 'bg-amber-500/15 text-[#9A5B13] dark:text-[#FCD34D]'
                                  : 'bg-emerald-500/15 text-[#15614B] dark:text-[#6EE7B7]'
                              }`}
                            >
                              {rec.shoppingPlace === 'MARKET' ? 'Market' : 'Supermarket'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider glass-subtle text-[#556070] dark:text-[#98A3B3]">
                              {rec.documentKind.replace('_', ' ')}
                            </span>
                          )}
                          {hasVariance && (
                            <span className="text-[10px] font-semibold text-[#D97706]">Variance</span>
                          )}
                        </div>
                        <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate">
                          {rec.merchant}
                        </h3>
                      </div>
                      <span className="font-mono text-base font-bold tabular-nums shrink-0">
                        {formatCurrency(rec.totalAmount, rec.currency || currency)}
                      </span>
                    </div>

                    <div className="text-xs text-[#556070] dark:text-[#98A3B3] space-y-1">
                      <p>
                        {formatDisplayDate(rec.receiptDate, dateFormat)}
                        {rec.receiptTime ? ` · ${rec.receiptTime}` : ''} · {rec.paymentMethod}
                      </p>
                      <p className="truncate">
                        {rec.items.length} item(s):{' '}
                        {rec.items
                          .slice(0, 3)
                          .map((i) => i.productName)
                          .join(', ')}
                        {rec.items.length > 3 ? ` +${rec.items.length - 3} more` : ''}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t glass-divider flex items-center justify-between text-[11px] text-[#556070] dark:text-[#98A3B3]">
                      <span>By {rec.recordedByName}</span>
                      <span className="font-semibold text-[var(--hb-accent)]">Inspect & Export →</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'ledger' ? (
        <>
          <div className="rounded-[26px] glass-panel p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-4 relative">
              <Search className="h-4 w-4 text-[#556070] dark:text-[#98A3B3] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or category..."
                className="w-full pl-10 pr-4 py-2 rounded-2xl glass-input text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <select
                aria-label="Filter by type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="w-full rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                <option value="All">All Categories</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                aria-label="Sort transactions"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full rounded-2xl glass-input px-3.5 py-2 text-sm"
              >
                <option value="date_desc">Sort: Newest Date</option>
                <option value="amount_desc">Sort: Highest Amount</option>
                <option value="amount_asc">Sort: Lowest Amount</option>
              </select>
            </div>
          </div>

          <div className="rounded-[26px] glass-panel overflow-x-auto">
            {filteredTransactions.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <CreditCard className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
                <p className="font-display text-lg font-semibold">No transactions recorded</p>
                <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
                  Log income, expenses, or scan a receipt to see entries here.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b glass-divider text-xs text-[#556070] dark:text-[#98A3B3]">
                    <th className="py-3.5 px-5 font-medium">Transaction</th>
                    <th className="py-3.5 px-4 font-medium">Category</th>
                    <th className="py-3.5 px-4 font-medium">Date</th>
                    <th className="py-3.5 px-4 font-medium">Recorded By</th>
                    <th className="py-3.5 px-4 font-medium text-right">Amount</th>
                    <th className="py-3.5 px-5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y glass-divider text-sm">
                  {filteredTransactions.map((tx) => {
                    const linkedRec = tx.receiptId ? receipts.find((r) => r.id === tx.receiptId) : undefined;
                    return (
                      <tr key={tx.id} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailTx(tx)}
                              className="text-left font-medium text-[#0E131B] dark:text-[#F4F6FA] hover:underline cursor-pointer"
                            >
                              {tx.title}
                            </button>
                            {tx.shoppingPlace && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                  tx.shoppingPlace === 'MARKET'
                                    ? 'bg-amber-500/15 text-[#9A5B13] dark:text-[#FCD34D]'
                                    : 'bg-emerald-500/15 text-[#15614B] dark:text-[#6EE7B7]'
                                }`}
                              >
                                {tx.shoppingPlace === 'MARKET' ? 'Market' : 'Supermarket'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">{tx.paymentMethod}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">{tx.category}</td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                          {formatDisplayDate(tx.date, dateFormat)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#556070] dark:text-[#98A3B3]">{tx.recordedByName}</td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums ${
                            tx.type === 'income' ? 'text-[var(--hb-accent)]' : 'text-[#0E131B] dark:text-[#F4F6FA]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatCurrency(tx.amount, currency)}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {linkedRec && (
                              <button
                                type="button"
                                onClick={() => openReceiptDetail(linkedRec)}
                                aria-label={`Inspect receipt for ${tx.title}`}
                                title="View Receipt"
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[var(--hb-accent)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                              >
                                Receipt
                              </button>
                            )}
                            {canRecord && (
                              <button
                                type="button"
                                onClick={() => openEditTx(tx)}
                                aria-label={`Edit ${tx.title}`}
                                className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => removeTransaction(tx.id)}
                                aria-label={`Delete ${tx.title}`}
                                className="p-2 rounded-full text-[#C6382B] dark:text-[#F87171] hover:bg-red-500/12 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recurringPayments.length === 0 ? (
            <div className="md:col-span-3 rounded-[26px] glass-panel p-12 text-center space-y-2">
              <CalendarClock className="h-8 w-8 mx-auto text-[#556070] dark:text-[#98A3B3]" />
              <p className="font-display text-lg font-semibold">No recurring bills or income scheduled</p>
              <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
                Schedule electricity, internet, water, or monthly allowances.
              </p>
            </div>
          ) : (
            recurringPayments.map((rec) => {
              const ready = canLogRecurringForPeriod(rec);
              return (
                <div
                  key={rec.id}
                  className="rounded-[26px] glass-panel p-5 space-y-4 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3] capitalize">
                        {rec.frequency} · {rec.category}
                      </p>
                      <h4 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
                        {rec.title}
                      </h4>
                    </div>
                    <Repeat className="h-4 w-4 text-[var(--hb-accent)]" />
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-xl font-bold tabular-nums">
                      {formatCurrency(rec.amount, currency)}
                    </span>
                    <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
                      Due {formatDisplayDate(rec.nextDueDate, dateFormat)}
                    </span>
                  </div>
                  {canRecord && (
                    <Button
                      size="sm"
                      variant={ready ? 'primary' : 'secondary'}
                      disabled={!ready}
                      className="w-full"
                      onClick={() => logRecurringOccurrence(rec.id)}
                    >
                      {ready ? 'Log Payment for Current Cycle' : 'Already Logged This Cycle'}
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Receipt Detail / Edit / Image Replacement / Export Modal */}
      <Modal
        open={Boolean(selectedReceipt)}
        onClose={() => {
          setSelectedReceipt(null);
          setEditingReceipt(false);
        }}
        title={selectedReceipt ? `${selectedReceipt.merchant} Receipt` : 'Receipt Details'}
        subtitle={
          selectedReceipt
            ? `${selectedReceipt.shoppingPlace || selectedReceipt.documentKind} · ${formatDisplayDate(selectedReceipt.receiptDate, dateFormat)} · ${selectedReceipt.paymentMethod}`
            : ''
        }
        maxWidthClass="max-w-4xl"
      >
        {selectedReceipt && editDraft && (
          <div className="space-y-5 text-xs">
            {/* Toolbar Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b glass-divider">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportReceiptPDF(selectedReceipt)}
                  icon={<FileText className="h-3.5 w-3.5" />}
                >
                  Export PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportReceiptJSON(selectedReceipt)}
                  icon={<Download className="h-3.5 w-3.5" />}
                >
                  Export JSON
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canRecord && !editingReceipt && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setEditingReceipt(true)}
                    icon={<Pencil className="h-3.5 w-3.5" />}
                  >
                    Edit Receipt
                  </Button>
                )}
                {isAdmin && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      await deleteReceiptRecord(selectedReceipt.id);
                      setSelectedReceipt(null);
                    }}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Delete Receipt
                  </Button>
                )}
              </div>
            </div>

            {/* Metadata or Edit Form */}
            {editingReceipt ? (
              <div className="rounded-2xl glass-subtle p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-medium mb-1">Merchant</label>
                    <input
                      type="text"
                      value={editDraft.merchant}
                      onChange={(e) => setEditDraft({ ...editDraft, merchant: e.target.value })}
                      className="w-full rounded-xl glass-input px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Shopping Place</label>
                    <select
                      value={editDraft.shoppingPlace || ''}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          shoppingPlace: (e.target.value as ShoppingPlace) || undefined,
                        })
                      }
                      className="w-full rounded-xl glass-input px-2.5 py-1.5"
                    >
                      <option value="MARKET">Traditional Market</option>
                      <option value="SUPERMARKET">Supermarket</option>
                      <option value="">None</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Total ({currency})</label>
                    <input
                      type="number"
                      min="0"
                      value={editDraft.totalAmount}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, totalAmount: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-xl glass-input px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {editDraft.items.map((it, idx) => (
                    <div key={it.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={it.productName}
                        onChange={(e) => {
                          const next = [...editDraft.items];
                          next[idx] = { ...it, productName: e.target.value };
                          setEditDraft({ ...editDraft, items: next });
                        }}
                        className="sm:col-span-4 rounded-xl glass-input px-2.5 py-1.5"
                      />
                      <select
                        value={it.category}
                        onChange={(e) => {
                          const next = [...editDraft.items];
                          next[idx] = { ...it, category: e.target.value };
                          setEditDraft({ ...editDraft, items: next });
                        }}
                        className="sm:col-span-4 rounded-xl glass-input px-2 py-1.5"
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
                      <input
                        type="number"
                        step="0.5"
                        min="0.1"
                        value={it.quantity}
                        onChange={(e) => {
                          const next = [...editDraft.items];
                          next[idx] = { ...it, quantity: Number(e.target.value) || 1 };
                          setEditDraft({ ...editDraft, items: next });
                        }}
                        className="sm:col-span-2 rounded-xl glass-input px-2 py-1.5 font-mono"
                      />
                      <input
                        type="number"
                        min="0"
                        value={it.totalPrice}
                        onChange={(e) => {
                          const next = [...editDraft.items];
                          next[idx] = { ...it, totalPrice: Number(e.target.value) || 0 };
                          setEditDraft({ ...editDraft, items: next });
                        }}
                        className="sm:col-span-2 rounded-xl glass-input px-2 py-1.5 font-mono"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditDraft(selectedReceipt);
                      setEditingReceipt(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button size="sm" loading={savingReceiptEdit} onClick={handleSaveReceiptEdit}>
                    Save Receipt Changes
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* Itemized Lines Table */}
                <div className="rounded-2xl glass-subtle overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b glass-divider text-[#556070] dark:text-[#98A3B3]">
                        <th className="py-2.5 px-3.5 font-medium">Product</th>
                        <th className="py-2.5 px-3 font-medium">Category</th>
                        <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                        <th className="py-2.5 px-3 font-medium text-right">Unit Price</th>
                        <th className="py-2.5 px-3.5 font-medium text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y glass-divider">
                      {selectedReceipt.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 px-3.5 font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                            {item.productName}
                            {item.brand ? <span className="text-[#556070] dark:text-[#98A3B3]"> ({item.brand})</span> : null}
                          </td>
                          <td className="py-2.5 px-3 text-[#556070] dark:text-[#98A3B3]">{item.category}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(item.unitPrice, selectedReceipt.currency || currency)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums">
                            {formatCurrency(item.totalPrice, selectedReceipt.currency || currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Financial Breakdown */}
                <div className="rounded-2xl glass-subtle p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 font-mono tabular-nums">
                  <div>
                    <span className="block text-[10px] text-[#556070] dark:text-[#98A3B3]">Subtotal</span>
                    <span>{formatCurrency(selectedReceipt.subtotal, currency)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#556070] dark:text-[#98A3B3]">Discounts</span>
                    <span>-{formatCurrency(selectedReceipt.discounts, currency)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#556070] dark:text-[#98A3B3]">VAT / Tax</span>
                    <span>{formatCurrency((selectedReceipt.vat || 0) + (selectedReceipt.tax || 0), currency)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#556070] dark:text-[#98A3B3]">Delivery</span>
                    <span>{formatCurrency(selectedReceipt.deliveryCharges, currency)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#556070] dark:text-[#98A3B3]">Service</span>
                    <span>{formatCurrency(selectedReceipt.serviceCharges, currency)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[var(--hb-accent)] font-semibold">Final Total</span>
                    <strong className="text-sm">{formatCurrency(selectedReceipt.totalAmount, currency)}</strong>
                  </div>
                </div>
              </>
            )}

            {/* Stored Receipt Page Images + Replace Image */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[#556070] dark:text-[#98A3B3]">
                  Attached Receipt Pages ({receiptAssets.length})
                </p>
                {canRecord && (
                  <>
                    <input
                      ref={replaceImgRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleReplaceReceiptPhoto}
                      className="hidden"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setReplacingAssetId(receiptAssets[0]?.id || null);
                        replaceImgRef.current?.click();
                      }}
                      icon={<ImagePlus className="h-3.5 w-3.5" />}
                    >
                      {receiptAssets.length > 0 ? 'Replace Page 1 Image' : 'Attach Receipt Photo'}
                    </Button>
                  </>
                )}
              </div>

              {loadingAssets ? (
                <div className="py-4 flex items-center gap-2 text-[#556070] dark:text-[#98A3B3]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading stored receipt images...
                </div>
              ) : receiptAssets.length === 0 ? (
                <p className="text-[#556070] dark:text-[#98A3B3]">
                  No receipt image attached to this record.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {receiptAssets.map((asset, idx) => (
                    <div key={asset.id} className="rounded-2xl overflow-hidden border glass-divider bg-black/5">
                      <img
                        src={asset.dataUrl}
                        alt={`Receipt page ${idx + 1}`}
                        className="w-full max-h-64 object-contain"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? `Edit ${editingTx.title}` : 'Add Transaction'}
        subtitle="All edits are recorded in the financial audit trail."
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <SegmentedControl
                layoutId="tx-modal-type"
                value={type}
                onChange={(t) => {
                  setType(t);
                  setCategory(t === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
                }}
                options={[
                  { id: 'expense', label: 'Expense' },
                  { id: 'income', label: 'Income' },
                ]}
                size="md"
                className="w-full justify-center"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="tx-title" className="block text-xs font-medium mb-1">
                Transaction Title
              </label>
              <input
                id="tx-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="tx-amt" className="block text-xs font-medium mb-1">
                Amount ({currency})
              </label>
              <input
                id="tx-amt"
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium mb-1">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="tx-cat" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="tx-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {(type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-method" className="block text-xs font-medium mb-1">
                Payment Method
              </label>
              <select
                id="tx-method"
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

            {type === 'expense' && (
              <div className="sm:col-span-2">
                <label htmlFor="tx-place" className="block text-xs font-medium mb-1">
                  Shopping Place (Optional — Level 1 Analytics)
                </label>
                <select
                  id="tx-place"
                  value={txPlace}
                  onChange={(e) => setTxPlace(e.target.value as ShoppingPlace | '')}
                  className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
                >
                  <option value="">Not a shopping purchase / Other</option>
                  <option value="MARKET">Traditional Market</option>
                  <option value="SUPERMARKET">Supermarket</option>
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="tx-desc" className="block text-xs font-medium mb-1">
                Description (Optional)
              </label>
              <input
                id="tx-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTxModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingTx ? 'Save Changes' : 'Record Transaction'}</Button>
          </div>
        </form>
      </Modal>

      {/* Transaction Detail & Audit Trail Modal */}
      <Modal
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title={detailTx?.title || 'Transaction Details'}
        subtitle={detailTx ? `${detailTx.category} · ${formatDisplayDate(detailTx.date, dateFormat)}` : ''}
      >
        {detailTx && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl glass-subtle p-4 flex items-center justify-between">
              <span className="capitalize font-medium">{detailTx.type}</span>
              <span className="font-mono text-xl font-bold tabular-nums">
                {formatCurrency(detailTx.amount, currency)}
              </span>
            </div>
            <div className="space-y-1.5">
              {detailTx.shoppingPlace && (
                <p>
                  <strong>Shopping Place:</strong> {detailTx.shoppingPlace === 'MARKET' ? 'Market' : 'Supermarket'}
                </p>
              )}
              <p>
                <strong>Payment Method:</strong> {detailTx.paymentMethod}
              </p>
              <p>
                <strong>Recorded By:</strong> {detailTx.recordedByName}
              </p>
              {detailTx.description && (
                <p>
                  <strong>Description:</strong> {detailTx.description}
                </p>
              )}
            </div>
            <div className="pt-3 border-t glass-divider">
              <p className="font-semibold flex items-center gap-1.5 mb-2">
                <History className="h-3.5 w-3.5" /> Edit Audit History
              </p>
              {!detailTx.auditTrail || detailTx.auditTrail.length === 0 ? (
                <p className="text-[#556070] dark:text-[#98A3B3]">No edits since creation.</p>
              ) : (
                <div className="divide-y glass-divider rounded-2xl glass-subtle px-3.5">
                  {detailTx.auditTrail.map((a, idx) => (
                    <div key={idx} className="py-2.5">
                      <p className="font-medium">{a.summary}</p>
                      <p className="text-[#556070] dark:text-[#98A3B3]">
                        {a.editedByName} · {formatDisplayDate(a.editedAt, dateFormat)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add Recurring Modal */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title="Schedule Recurring Bill or Income"
        subtitle="HomeBase prevents duplicate transactions when logging each billing cycle."
      >
        <form onSubmit={handleSaveRecurring} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="rec-title" className="block text-xs font-medium mb-1">
                Title
              </label>
              <input
                id="rec-title"
                type="text"
                required
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder="e.g., Fiber Internet Subscription"
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="rec-amt" className="block text-xs font-medium mb-1">
                Amount ({currency})
              </label>
              <input
                id="rec-amt"
                type="number"
                min="1"
                required
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="rec-freq" className="block text-xs font-medium mb-1">
                Frequency
              </label>
              <select
                id="rec-freq"
                value={recFreq}
                onChange={(e) => setRecFreq(e.target.value as RecurringPayment['frequency'])}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label htmlFor="rec-cat" className="block text-xs font-medium mb-1">
                Category
              </label>
              <select
                id="rec-cat"
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
              >
                {[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-due" className="block text-xs font-medium mb-1">
                Next Due Date
              </label>
              <input
                id="rec-due"
                type="date"
                value={recDue}
                onChange={(e) => setRecDue(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRecModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Schedule Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Multi-Page Receipt & Financial Slip Scanner */}
      {canRecord && (
        <FinanceScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          defaultDate={scannerDefaultDate}
        />
      )}
    </div>
  );
};
