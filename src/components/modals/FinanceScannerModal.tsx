import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  FileText,
  Loader2,
  Plus,
  Receipt,
  Trash2,
  Upload,
  VideoOff,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../../types/homebase';
import { formatCurrency } from '../../utils/finance';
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

interface ApiFinanceScanResponse {
  canAnalyze?: boolean;
  cannotAnalyzeReason?: string;
  summary?: string;
  detectedTransactions?: Array<{
    title?: string;
    amount?: number;
    type?: string;
    category?: string;
    date?: string;
    paymentMethod?: string;
    description?: string;
    confidence?: number;
  }>;
  error?: string;
  fallbackAvailable?: boolean;
}

interface FinanceScannerModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate?: string;
}

export const FinanceScannerModal: React.FC<FinanceScannerModalProps> = ({
  open,
  onClose,
  defaultDate,
}) => {
  const { household, saveTransaction, pushToast } = useHomeBase();
  const currency = household?.currency ?? 'NGN';
  const todayIso = defaultDate || new Date().toISOString().slice(0, 10);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inputMode, setInputMode] = useState<'image' | 'text'>('image');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState('image/jpeg');
  const [rawText, setRawText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [scanSummary, setScanSummary] = useState('');
  const [scanError, setScanError] = useState('');
  const [drafts, setDrafts] = useState<DetectedFinanceDraft[]>([]);
  const [saving, setSaving] = useState(false);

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
    }
    return () => stopCamera();
  }, [open]);

  const makeBlankDraft = (txType: 'income' | 'expense' = 'expense'): DetectedFinanceDraft => ({
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    selected: true,
    title: '',
    amount: '',
    type: txType,
    category: txType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
    date: todayIso,
    paymentMethod: 'Bank Transfer',
    description: '',
  });

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is unavailable here. Upload a receipt/bank slip photo or paste alert text.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setPreviewDataUrl(null);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera access was declined. Upload a photo or paste bank alert text instead.');
    }
  };

  const captureFromCamera = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setPreviewDataUrl(dataUrl);
    setPreviewMime('image/jpeg');
    stopCamera();
    await runScan({ dataUrl, mimeType: 'image/jpeg' });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mime = file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewDataUrl(dataUrl);
      setPreviewMime(mime);
      stopCamera();
      await runScan({ dataUrl, mimeType: mime });
    };
    reader.readAsDataURL(file);
  };

  const normalizeDetected = (
    items: NonNullable<ApiFinanceScanResponse['detectedTransactions']>
  ): DetectedFinanceDraft[] => {
    return items.map((item, idx) => {
      const txType: 'income' | 'expense' =
        String(item.type || '').toLowerCase() === 'income' ? 'income' : 'expense';
      const validCats = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      const matchedCat =
        validCats.find((c) => c.toLowerCase() === String(item.category || '').toLowerCase()) ||
        validCats[0];
      const safeDate =
        typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
          ? item.date
          : todayIso;
      const amtNum = Number(item.amount);
      return {
        id: `scan-row-${Date.now()}-${idx}`,
        selected: true,
        title: String(item.title || '').slice(0, 120) || 'Scanned Entry',
        amount: Number.isFinite(amtNum) && amtNum > 0 ? String(amtNum) : '',
        type: txType,
        category: matchedCat,
        date: safeDate,
        paymentMethod: String(item.paymentMethod || 'Bank Transfer'),
        description: String(item.description || ''),
        confidence: typeof item.confidence === 'number' ? item.confidence : undefined,
      };
    });
  };

  const runScan = async (opts: { dataUrl?: string; mimeType?: string; text?: string }) => {
    setAnalyzing(true);
    setScanError('');
    setScanSummary('');
    try {
      const base64 = opts.dataUrl
        ? opts.dataUrl.includes(',')
          ? opts.dataUrl.split(',')[1]
          : opts.dataUrl
        : undefined;

      const resp = await fetch('/api/scan-finance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: opts.mimeType,
          rawText: opts.text,
          currency,
          today: todayIso,
        }),
      });
      const data = (await resp.json()) as ApiFinanceScanResponse;

      if (!resp.ok || data.error) {
        setScanError(data.error || 'Could not analyze receipt. Add or edit entries manually below.');
        if (drafts.length === 0) setDrafts([makeBlankDraft('expense')]);
        return;
      }

      if (data.canAnalyze === false) {
        setScanError(
          data.cannotAnalyzeReason ||
            'No clear income or expense amounts were readable. Enter or adjust rows manually below.'
        );
        if (drafts.length === 0) setDrafts([makeBlankDraft('expense')]);
        return;
      }

      const detected = normalizeDetected(data.detectedTransactions || []);
      setScanSummary(
        data.summary || `Extracted ${detected.length} transaction(s) ready for confirmation.`
      );
      if (detected.length === 0) {
        setScanError('No distinct transactions detected. Add an entry manually below.');
        setDrafts([makeBlankDraft('expense')]);
      } else {
        setDrafts(detected);
      }
    } catch {
      setScanError('Could not reach receipt scanner service. Enter rows manually below.');
      if (drafts.length === 0) setDrafts([makeBlankDraft('expense')]);
    } finally {
      setAnalyzing(false);
    }
  };

  const updateDraft = (id: string, patch: Partial<DetectedFinanceDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const next = { ...d, ...patch };
        if (patch.type && patch.type !== d.type) {
          next.category = patch.type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0];
        }
        return next;
      })
    );
  };

  const handleSaveSelected = async () => {
    const selected = drafts.filter((d) => d.selected);
    if (selected.length === 0) {
      pushToast('Select at least one transaction row to save.', 'warning');
      return;
    }

    for (const row of selected) {
      const amt = Number(row.amount);
      if (!row.title.trim() || !Number.isFinite(amt) || amt <= 0) {
        pushToast('Each selected row needs a title and valid positive amount.', 'warning');
        return;
      }
    }

    setSaving(true);
    try {
      for (const row of selected) {
        await saveTransaction({
          title: row.title.trim(),
          amount: Number(row.amount),
          type: row.type,
          category: row.category,
          date: row.date || todayIso,
          paymentMethod: row.paymentMethod,
          description: row.description.trim() || 'Scanned receipt / financial slip',
          receiptRef: previewDataUrl ? 'Scanned receipt photo' : 'Scanned slip text',
        });
      }
      pushToast(`Saved ${selected.length} scanned transaction(s) to ledger.`, 'success');
      setDrafts([]);
      setPreviewDataUrl(null);
      setRawText('');
      setScanSummary('');
      setScanError('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const selectedNetPreview = drafts
    .filter((d) => d.selected)
    .reduce((sum, d) => {
      const amt = Number(d.amount) || 0;
      return sum + (d.type === 'income' ? amt : -amt);
    }, 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Income & Expense Slip"
      subtitle="Photograph a receipt, upload a bank transfer screenshot, or paste an alert to extract transactions."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            layoutId="finance-scan-mode"
            value={inputMode}
            onChange={(m) => {
              setInputMode(m);
              if (m === 'text') stopCamera();
            }}
            options={[
              { id: 'image', label: 'Camera / Receipt Photo' },
              { id: 'text', label: 'Paste Bank Alert / Slip' },
            ]}
          />
          {drafts.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-[#556070] dark:text-[#98A3B3]">
              Selected net:{' '}
              <strong
                className={
                  selectedNetPreview >= 0 ? 'text-[var(--hb-accent)]' : 'text-[#C6382B] dark:text-[#F87171]'
                }
              >
                {selectedNetPreview >= 0 ? '+' : ''}
                {formatCurrency(selectedNetPreview, currency)}
              </strong>
            </span>
          )}
        </div>

        {inputMode === 'image' ? (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-[#0A0E14] aspect-[16/9] max-h-64 w-full flex items-center justify-center">
              {cameraActive ? (
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              ) : previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="Uploaded financial slip or receipt"
                  className="w-full h-full object-contain bg-black/40"
                />
              ) : (
                <div className="text-center p-6 text-white/85 space-y-2">
                  <Receipt className="h-8 w-8 mx-auto opacity-85" />
                  <p className="font-display text-sm font-semibold">
                    Point camera at a receipt or upload a bank slip
                  </p>
                  <p className="text-xs text-white/65 max-w-sm mx-auto">
                    Supports supermarket receipts, POS slips, salary payslips, and bank credit/debit screenshots.
                  </p>
                </div>
              )}

              {analyzing && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center text-white gap-2">
                  <Loader2 className="h-7 w-7 animate-spin" />
                  <p className="text-xs font-medium">Reading amounts, category, and date...</p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="rounded-2xl bg-amber-500/12 text-[#9A5B13] dark:text-[#FCD34D] px-3.5 py-2.5 text-xs flex items-start gap-2">
                <VideoOff className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {!cameraActive ? (
                <Button size="sm" onClick={startCamera} icon={<Camera className="h-4 w-4" />}>
                  Open Camera
                </Button>
              ) : (
                <>
                  <Button size="sm" onClick={captureFromCamera} icon={<Camera className="h-4 w-4" />}>
                    Capture & Scan
                  </Button>
                  <Button size="sm" variant="ghost" onClick={stopCamera}>
                    Stop Camera
                  </Button>
                </>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                className="hidden"
                aria-label="Upload receipt or financial document image"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="h-4 w-4" />}
                disabled={analyzing}
              >
                Upload Receipt / Slip
              </Button>

              {previewDataUrl && !analyzing && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => runScan({ dataUrl: previewDataUrl, mimeType: previewMime })}
                >
                  Re-scan Photo
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label htmlFor="finance-raw-text" className="block text-xs font-medium">
              Paste Bank Credit/Debit Alert, Payslip, or Receipt Text
            </label>
            <textarea
              id="finance-raw-text"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="e.g. Credit Alert: NGN 250,000.00 Salary Deposit from ACME Ltd on 2026-12-05 · Debit Alert: NGN 18,500 at Shoprite Ikeja POS"
              className="w-full rounded-2xl glass-input px-4 py-3 text-xs leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setRawText(
                    `Credit Alert: NGN 180,000.00 Household Allowance Transfer received on ${todayIso}.\nDebit Alert: NGN 24,500.00 POS Purchase at FreshMart Groceries on ${todayIso}.`
                  )
                }
                className="text-xs font-medium text-[var(--hb-accent)] hover:underline cursor-pointer"
              >
                Fill sample alert text
              </button>
              <Button
                size="sm"
                loading={analyzing}
                disabled={rawText.trim().length < 4}
                onClick={() => runScan({ text: rawText })}
                icon={<FileText className="h-4 w-4" />}
              >
                Extract Income & Expenses
              </Button>
            </div>
          </div>
        )}

        {scanError && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-[#9A5B13] dark:text-[#FCD34D] flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{scanError}</span>
          </div>
        )}

        {scanSummary && (
          <div className="rounded-2xl glass-subtle p-3.5 text-xs flex items-start gap-2">
            <Check className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
            <span>{scanSummary}</span>
          </div>
        )}

        {/* Extracted / Manual Review Rows */}
        <div className="space-y-3 pt-2 border-t glass-divider">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#556070] dark:text-[#98A3B3]">
              Review & Confirm Transactions ({drafts.length})
            </h4>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDrafts((prev) => [...prev, makeBlankDraft('income')])}
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Add Income Row
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDrafts((prev) => [...prev, makeBlankDraft('expense')])}
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Add Expense Row
              </Button>
            </div>
          </div>

          {drafts.length === 0 ? (
            <p className="text-xs text-[#556070] dark:text-[#98A3B3] py-3">
              Scan a receipt or bank alert above, or add a row manually to verify before saving.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {drafts.map((row) => (
                <div
                  key={row.id}
                  className="rounded-2xl glass-subtle p-3 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => updateDraft(row.id, { selected: e.target.checked })}
                        className="accent-[var(--hb-accent)]"
                      />
                      <span>Include in ledger</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {typeof row.confidence === 'number' && (
                        <span className="font-mono text-[11px] text-[#556070] dark:text-[#98A3B3]">
                          {Math.round(row.confidence)}% match
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setDrafts((prev) => prev.filter((x) => x.id !== row.id))}
                        aria-label="Remove scanned row"
                        className="p-1 text-[#C6382B] dark:text-[#F87171] hover:opacity-80 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-3">
                      <select
                        aria-label="Entry type"
                        value={row.type}
                        onChange={(e) =>
                          updateDraft(row.id, { type: e.target.value as 'income' | 'expense' })
                        }
                        className="w-full rounded-xl glass-input px-2.5 py-2 text-xs font-medium"
                      >
                        <option value="expense">Expense</option>
                        <option value="income">Income</option>
                      </select>
                    </div>
                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        aria-label="Entry title"
                        value={row.title}
                        onChange={(e) => updateDraft(row.id, { title: e.target.value })}
                        placeholder="Merchant or income source"
                        className="w-full rounded-xl glass-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        min="1"
                        aria-label="Entry amount"
                        value={row.amount}
                        onChange={(e) => updateDraft(row.id, { amount: e.target.value })}
                        placeholder="Amount"
                        className="w-full rounded-xl glass-input px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        aria-label="Entry category"
                        value={row.category}
                        onChange={(e) => updateDraft(row.id, { category: e.target.value })}
                        className="w-full rounded-xl glass-input px-2.5 py-2 text-xs"
                      >
                        {(row.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="date"
                        aria-label="Entry date"
                        value={row.date}
                        onChange={(e) => updateDraft(row.id, { date: e.target.value })}
                        className="w-full rounded-xl glass-input px-2.5 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        aria-label="Entry payment method"
                        value={row.paymentMethod}
                        onChange={(e) => updateDraft(row.id, { paymentMethod: e.target.value })}
                        className="w-full rounded-xl glass-input px-2.5 py-2 text-xs"
                      >
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Debit Card">Debit Card</option>
                        <option value="Cash">Cash</option>
                        <option value="Mobile Wallet">Mobile Wallet</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={saving}
            disabled={drafts.filter((d) => d.selected).length === 0}
            onClick={handleSaveSelected}
          >
            Save Selected to Ledger
          </Button>
        </div>
      </div>
    </Modal>
  );
};
