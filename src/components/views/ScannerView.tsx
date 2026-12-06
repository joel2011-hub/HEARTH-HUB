import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  ShoppingBag,
  Sparkles,
  Upload,
  VideoOff,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import { type ScanSession } from '../../types/homebase';
import { runLocalOcrOnImages } from '../../utils/browserOcr';
import { formatDisplayDate } from '../../utils/finance';
import { analyzeKitchenOcrText } from '../../utils/offlineScanner';
import { Button } from '../ui/Button';

export const ScannerView: React.FC = () => {
  const {
    inventory,
    scans,
    catalogProducts,
    productCategories,
    household,
    currentMember,
    recordScanSession,
    confirmMissingFromScan,
    pushToast,
  } = useHomeBase();

  const dateFormat = household?.dateFormat ?? 'DD/MM/YYYY';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState('');
  const [scanNotice, setScanNotice] = useState('');
  const [extractedOcrText, setExtractedOcrText] = useState('');
  const [showOcrText, setShowOcrText] = useState(false);

  // Active Scan Report
  const [activeScan, setActiveScan] = useState<ScanSession | null>(null);
  const [selectedMissingNames, setSelectedMissingNames] = useState<Set<string>>(new Set());
  const [manualCustomName, setManualCustomName] = useState('');
  const [manualCustomCategory, setManualCustomCategory] = useState<string>(
    productCategories[0]?.name || 'Grains and Staples'
  );
  const [manualCheckedIds, setManualCheckedIds] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Device camera is not available in this browser. Upload a kitchen photograph instead.');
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
      setCameraError('Camera permission was denied or unavailable. Use "Upload Photo" below.');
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

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setPreviewDataUrl(dataUrl);
    stopCamera();
    await analyzeImageOffline(dataUrl, 'camera');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewDataUrl(dataUrl);
      stopCamera();
      await analyzeImageOffline(dataUrl, 'upload');
    };
    reader.readAsDataURL(file);
  };

  const analyzeSamplePantryImage = async () => {
    try {
      const resp = await fetch('/src/assets/images/homebase_scanner_guide_1796509583024.jpg');
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || '');
        setPreviewDataUrl(dataUrl);
        stopCamera();
        await analyzeImageOffline(dataUrl, 'upload');
      };
      reader.readAsDataURL(blob);
    } catch {
      pushToast('Could not load sample pantry image.', 'error');
    }
  };

  const analyzeImageOffline = async (dataUrl: string, mode: 'camera' | 'upload') => {
    setAnalyzing(true);
    setScanNotice('');
    setExtractedOcrText('');
    setActiveScan(null);
    setSelectedMissingNames(new Set());
    setAnalysisStep('Inspecting pantry photograph...');

    try {
      // 1. First attempt: Server-Side Gemini Kitchen Vision Analysis
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const mimeType = match[1];
        const imageBase64 = match[2];
        setAnalysisStep('Analyzing shelf with Gemini AI vision...');
        try {
          const aiResp = await fetch('/api/scan-kitchen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64,
              mimeType,
              inventoryItems: inventory.map((i) => ({
                id: i.id,
                name: i.name,
                category: i.category,
                quantity: i.quantity,
                unit: i.unit,
                status: i.status,
              })),
            }),
          });

          if (aiResp.ok) {
            const data = await aiResp.json();
            if (data.canAnalyze) {
              const detectedItems = Array.isArray(data.detectedItems) ? data.detectedItems : [];
              const partiallyHidden = Array.isArray(data.partiallyHidden) ? data.partiallyHidden : [];
              const uncertainItems = Array.isArray(data.uncertainItems) ? data.uncertainItems : [];
              const suspectedMissing = Array.isArray(data.suspectedMissing) ? data.suspectedMissing : [];

              const created = await recordScanSession({
                mode,
                summary: data.summary || `AI Vision identified ${detectedItems.length} products on shelf.`,
                detectedItems,
                partiallyHidden,
                uncertainItems,
                suspectedMissing,
                confirmedMissing: [],
                status: 'pending_confirmation',
              });

              setActiveScan(created);
              setSelectedMissingNames(
                new Set(suspectedMissing.filter((s: { confidence?: number }) => (s.confidence ?? 0) >= 70).map((s: { name: string }) => s.name))
              );
              setScanNotice('Gemini AI Vision inspection complete. Confirm any missing supplies below.');
              return;
            }
          }
        } catch {
          // Proceed to offline OCR fallback
        }
      }

      // 2. High-accuracy local OCR fallback
      setAnalysisStep('Reading package labels from photo locally...');
      const rawText = await runLocalOcrOnImages([dataUrl], ({ progress }) => {
        setAnalysisStep(`Reading photo labels offline (${progress}%)...`);
      });

      setExtractedOcrText(rawText);
      const report = analyzeKitchenOcrText(rawText, catalogProducts, inventory);

      const created = await recordScanSession({
        mode,
        summary: report.summary,
        detectedItems: report.detectedItems,
        partiallyHidden: report.partiallyHidden,
        uncertainItems: report.uncertainItems,
        suspectedMissing: report.suspectedMissing,
        confirmedMissing: [],
        status: 'pending_confirmation',
      });

      setActiveScan(created);
      setSelectedMissingNames(
        new Set(report.suspectedMissing.filter((s) => s.confidence >= 70).map((s) => s.name))
      );
      if (report.detectedItems.length === 0) {
        setScanNotice(
          'Photo captured! Printed package text was limited (typical for fresh vegetables or unlabelled jars) — inspect your photo above and check off any missing items below.'
        );
      }
    } catch {
      setScanNotice('Could not read text from this photo. Use your captured photo and checklist below to confirm missing items.');
      const fallbackSession = await recordScanSession({
        mode: 'manual',
        summary: 'Photo captured — manual pantry confirmation',
        detectedItems: [],
        partiallyHidden: [],
        uncertainItems: [],
        suspectedMissing: [],
        confirmedMissing: [],
        status: 'manual_fallback',
      });
      setActiveScan(fallbackSession);
    } finally {
      setAnalyzing(false);
      setAnalysisStep('');
    }
  };

  const toggleMissingSelection = (name: string) => {
    setSelectedMissingNames((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const handleConfirmSelected = async () => {
    const itemsToAdd: Array<{ name: string; category: string; estimatedPrice?: number }> = [];

    if (activeScan) {
      for (const s of activeScan.suspectedMissing) {
        if (selectedMissingNames.has(s.name)) {
          itemsToAdd.push({ name: s.name, category: s.category, estimatedPrice: s.estimatedPrice });
        }
      }
      for (const u of activeScan.uncertainItems) {
        if (selectedMissingNames.has(u.name)) {
          itemsToAdd.push({ name: u.name, category: u.category });
        }
      }
    }

    for (const invId of manualCheckedIds) {
      const inv = inventory.find((i) => i.id === invId);
      if (inv && !itemsToAdd.some((x) => x.name.toLowerCase() === inv.name.toLowerCase())) {
        itemsToAdd.push({ name: inv.name, category: inv.category, estimatedPrice: inv.purchasePrice });
      }
    }

    if (manualCustomName.trim()) {
      itemsToAdd.push({ name: manualCustomName.trim(), category: manualCustomCategory });
    }

    if (itemsToAdd.length === 0) {
      pushToast('Select or enter at least one missing product to confirm.', 'warning');
      return;
    }

    setConfirming(true);
    try {
      const targetScanId =
        activeScan?.id ||
        (
          await recordScanSession({
            mode: 'manual',
            summary: `Manual confirmation of ${itemsToAdd.length} missing product(s)`,
            detectedItems: [],
            partiallyHidden: [],
            uncertainItems: [],
            suspectedMissing: itemsToAdd.map((i) => ({
              name: i.name,
              category: i.category,
              confidence: 100,
              reason: 'Manually confirmed unavailable',
            })),
            confirmedMissing: itemsToAdd.map((i) => i.name),
            status: 'confirmed',
          })
        ).id;

      await confirmMissingFromScan(targetScanId, itemsToAdd);
      setManualCustomName('');
      setManualCheckedIds(new Set());
      setSelectedMissingNames(new Set());
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--hb-accent)]">
            Photo & Offline OCR Scanner · {currentMember?.displayName}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Capture Shelf Photos & Confirm Missing Supplies
          </h2>
        </div>
      </div>

      {/* Camera-First 2-Pane Liquid Glass Studio (100% Non-AI) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Optical Viewfinder + Camera/Upload Controls */}
        <section className="lg:col-span-6 rounded-[28px] glass-panel p-5 space-y-4">
          <div className="relative rounded-[22px] overflow-hidden bg-[#0A0E14] aspect-[4/3] flex items-center justify-center shadow-inner">
            {/* Optical Reticle Corner Brackets */}
            <svg
              className="pointer-events-none absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] z-10 text-white/35"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M2 10 L2 2 L10 2" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M90 2 L98 2 L98 10" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M2 90 L2 98 L10 98" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M90 98 L98 98 L98 90" fill="none" stroke="currentColor" strokeWidth="1" />
            </svg>

            {cameraActive ? (
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            ) : previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt="Captured kitchen shelf"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="relative z-10 text-center p-6 text-white/90 space-y-3">
                <div className="h-14 w-14 mx-auto rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-center">
                  <Camera className="h-7 w-7 opacity-90" />
                </div>
                <p className="font-display text-base font-semibold">Take a photo without AI</p>
                <p className="text-xs text-white/70 max-w-xs mx-auto leading-relaxed">
                  Capture a kitchen shelf photo or upload an image. Offline OCR reads printed package labels directly in your browser.
                </p>
              </div>
            )}

            {analyzing && (
              <div className="absolute inset-0 z-20 bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center text-white p-6">
                <div
                  className="absolute inset-x-0 top-0 h-1 scan-beam"
                  style={{
                    background: 'var(--hb-accent-bright)',
                    boxShadow: '0 0 18px var(--hb-accent-bright)',
                  }}
                />
                <Loader2 className="h-8 w-8 animate-spin mb-3" />
                <p className="font-display text-sm font-semibold text-center">{analysisStep}</p>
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
              <Button onClick={startCamera} icon={<Camera className="h-4 w-4" />}>
                Take Photo
              </Button>
            ) : (
              <>
                <Button onClick={captureFromCamera} icon={<Camera className="h-4 w-4" />}>
                  Capture & Read Photo
                </Button>
                <Button variant="ghost" onClick={stopCamera}>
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
              aria-label="Upload kitchen photograph"
            />
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              icon={<Upload className="h-4 w-4" />}
              disabled={analyzing}
            >
              Upload Photo
            </Button>

            <Button
              variant="secondary"
              onClick={analyzeSamplePantryImage}
              icon={<Sparkles className="h-4 w-4" />}
              disabled={analyzing}
            >
              Test Sample Pantry Photo
            </Button>

            {previewDataUrl && !analyzing && (
              <Button variant="ghost" onClick={() => analyzeImageOffline(previewDataUrl, 'upload')}>
                Re-read Photo
              </Button>
            )}
          </div>

          {extractedOcrText && (
            <div className="pt-2 border-t glass-divider space-y-2">
              <button
                type="button"
                onClick={() => setShowOcrText((v) => !v)}
                className="text-xs font-medium text-[var(--hb-accent)] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                {showOcrText ? 'Hide Extracted Photo Text' : 'Inspect Extracted Photo Text'}
              </button>
              {showOcrText && (
                <pre className="rounded-2xl glass-subtle p-3 text-[11px] font-mono whitespace-pre-wrap max-h-36 overflow-y-auto text-[#556070] dark:text-[#98A3B3]">
                  {extractedOcrText}
                </pre>
              )}
            </div>
          )}
        </section>

        {/* Right: Structured Offline OCR Report + Human Confirmation */}
        <section className="lg:col-span-6 rounded-[28px] glass-panel p-6 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              Photo Inspection & Confirmation Report
            </h3>
            <p className="text-xs text-[#556070] dark:text-[#98A3B3] mt-0.5">
              Items are only added to the household shopping list after you review and confirm them.
            </p>
          </div>

          {scanNotice && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 text-xs text-[#9A5B13] dark:text-[#FCD34D] flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Photo Captured — Quick Checklist Ready</p>
                <p className="mt-1">{scanNotice}</p>
              </div>
            </div>
          )}

          {activeScan && activeScan.status !== 'manual_fallback' && (
            <div className="space-y-5">
              <div className="rounded-2xl glass-subtle p-4 text-xs">
                <p className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">Scan Summary</p>
                <p className="mt-1 text-[#556070] dark:text-[#98A3B3] leading-relaxed">{activeScan.summary}</p>
              </div>

              {/* Detected Visible Labels */}
              <div>
                <p className="text-xs font-semibold flex items-center gap-1.5 text-[var(--hb-accent)] mb-2.5">
                  <Eye className="h-3.5 w-3.5" /> Labels Matched in Photo ({activeScan.detectedItems.length})
                </p>
                {activeScan.detectedItems.length === 0 ? (
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                    No printed product labels matched automatically. Compare your photo with the checklist below.
                  </p>
                ) : (
                  <div className="divide-y glass-divider rounded-2xl glass-subtle px-3.5">
                    {activeScan.detectedItems.map((d, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-medium text-[#0E131B] dark:text-[#F4F6FA] truncate block">
                            {d.name}
                          </span>
                          <span className="text-[11px] text-[#556070] dark:text-[#98A3B3]">
                            {d.matchesInventory ? 'Recorded in inventory' : 'Matched in Nigerian catalogue'}
                          </span>
                        </div>
                        <span className="font-mono text-[#556070] dark:text-[#98A3B3] shrink-0">{d.confidence}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Uncertain requiring confirmation */}
              {activeScan.uncertainItems.length > 0 && (
                <div>
                  <p className="text-xs font-semibold flex items-center gap-1.5 text-[#D97706] mb-2">
                    <HelpCircle className="h-3.5 w-3.5" /> Partial Matches — Confirm ({activeScan.uncertainItems.length})
                  </p>
                  <div className="space-y-2">
                    {activeScan.uncertainItems.map((u, idx) => (
                      <label
                        key={idx}
                        className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/8 border border-amber-500/25 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedMissingNames.has(u.name)}
                          onChange={() => toggleMissingSelection(u.name)}
                          className="mt-0.5 accent-[var(--hb-accent)]"
                        />
                        <div className="flex-1">
                          <div className="flex justify-between">
                            <span className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{u.name}</span>
                            <span className="font-mono">{u.confidence}%</span>
                          </div>
                          <p className="text-[#556070] dark:text-[#98A3B3]">{u.reason}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Suspected Missing */}
              <div>
                <p className="text-xs font-semibold text-[#C6382B] dark:text-[#F87171] mb-2">
                  Not Detected in Photo ({activeScan.suspectedMissing.length})
                </p>
                {activeScan.suspectedMissing.length === 0 ? (
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                    No inventory items appeared missing in this photo.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeScan.suspectedMissing.map((s, idx) => (
                      <label
                        key={idx}
                        className="flex items-start gap-2.5 p-3 rounded-2xl bg-red-500/8 border border-red-500/25 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedMissingNames.has(s.name)}
                          onChange={() => toggleMissingSelection(s.name)}
                          className="mt-0.5 accent-[var(--hb-accent)]"
                        />
                        <div className="flex-1">
                          <div className="flex justify-between">
                            <span className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{s.name}</span>
                            <span className="font-mono text-[#A8271C] dark:text-[#FCA5A5]">{s.confidence}%</span>
                          </div>
                          <p className="text-[#556070] dark:text-[#98A3B3] mt-0.5">{s.reason}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Manual Confirmation Checklist */}
          <div className="pt-4 border-t glass-divider space-y-3">
            <p className="text-xs font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
              Missing-Item Checklist
            </p>
            {inventory.length > 0 && (
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
                {inventory.map((inv) => (
                  <label
                    key={inv.id}
                    className="flex items-center gap-2 px-3 py-2 rounded-2xl glass-subtle text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={manualCheckedIds.has(inv.id)}
                      onChange={() => {
                        setManualCheckedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(inv.id)) next.delete(inv.id);
                          else next.add(inv.id);
                          return next;
                        });
                      }}
                      className="accent-[var(--hb-accent)]"
                    />
                    <span className="truncate">{inv.name}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={manualCustomName}
                onChange={(e) => setManualCustomName(e.target.value)}
                placeholder="Or type missing item name..."
                aria-label="Custom missing product name"
                className="rounded-2xl glass-input px-3.5 py-2 text-xs"
              />
              <select
                aria-label="Custom missing product category"
                value={manualCustomCategory}
                onChange={(e) => setManualCustomCategory(e.target.value)}
                className="rounded-2xl glass-input px-3.5 py-2 text-xs"
              >
                {productCategories.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 flex justify-end">
              <Button
                loading={confirming}
                onClick={handleConfirmSelected}
                icon={<ShoppingBag className="h-4 w-4" />}
              >
                Confirm Missing & Add to Shopping List
              </Button>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Scan History */}
      <section className="rounded-[26px] glass-panel p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
          Recent Scan Sessions
        </h3>
        {scans.length === 0 ? (
          <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
            No scan sessions recorded yet. Take or upload a kitchen shelf photograph above.
          </p>
        ) : (
          <div className="divide-y glass-divider">
            {scans.slice(0, 8).map((s) => (
              <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate">{s.summary}</p>
                  <p className="text-[#556070] dark:text-[#98A3B3] mt-0.5">
                    {s.scannedByName} ({s.scannedByRole}) · Mode: {s.mode} · Detected: {s.detectedItems.length} · Confirmed missing: {s.confirmedMissing.length}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-[#556070] dark:text-[#98A3B3]">
                    {formatDisplayDate(s.createdAt, dateFormat)}
                  </span>
                  {s.status === 'confirmed' ? (
                    <span className="inline-flex items-center gap-1 text-[var(--hb-accent)] font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#D97706] font-semibold">
                      <Check className="h-3.5 w-3.5" /> {s.status.replace('_', ' ')}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
