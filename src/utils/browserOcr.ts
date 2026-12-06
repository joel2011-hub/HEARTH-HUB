import { createWorker } from 'tesseract.js';

/**
 * Enhances contrast and grayscale clarity on a captured camera frame or photo
 * before running local browser OCR so receipts and kitchen labels read crisply.
 */
export async function preprocessImageForOcr(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1.5, maxDim / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.filter = 'grayscale(100%) contrast(135%) brightness(105%)';
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Runs 100% local in-browser Tesseract OCR across one or more image data URLs
 * without sending photos to any AI API.
 */
export async function runLocalOcrOnImages(
  dataUrls: string[],
  onProgress?: (info: { page: number; totalPages: number; progress: number }) => void
): Promise<string> {
  if (dataUrls.length === 0) return '';

  let currentPage = 1;
  const totalPages = dataUrls.length;

  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number' && onProgress) {
        onProgress({
          page: currentPage,
          totalPages,
          progress: Math.round(m.progress * 100),
        });
      }
    },
  });

  try {
    const chunks: string[] = [];
    for (let i = 0; i < dataUrls.length; i += 1) {
      currentPage = i + 1;
      onProgress?.({ page: currentPage, totalPages, progress: 5 });
      const enhanced = await preprocessImageForOcr(dataUrls[i]);
      const result = await worker.recognize(enhanced);
      const txt = (result.data?.text || '').trim();
      if (txt) chunks.push(txt);
    }
    return chunks.join('\n');
  } finally {
    await worker.terminate().catch(() => {});
  }
}
