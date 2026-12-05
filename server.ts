import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  // Real Barcode Lookup via OpenFoodFacts (strictly numeric EAN/UPC validation)
  app.get('/api/barcode/:code', async (req, res) => {
    const rawCode = String(req.params.code || '').trim();
    if (!/^[0-9]{8,14}$/.test(rawCode)) {
      return res.status(400).json({ error: 'Invalid barcode format. Enter 8 to 14 digits.' });
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(rawCode)}.json`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Barcode registry unavailable.' });
      }
      const data = (await upstream.json()) as {
        status?: number;
        product?: {
          product_name?: string;
          brands?: string;
          categories?: string;
          quantity?: string;
        };
      };
      if (data.status !== 1 || !data.product?.product_name) {
        return res.status(404).json({ error: 'No matching product found for this barcode.' });
      }
      return res.json({
        barcode: rawCode,
        name: data.product.product_name,
        brand: data.product.brands || '',
        quantityHint: data.product.quantity || '',
        categories: data.product.categories || '',
      });
    } catch {
      return res.status(502).json({ error: 'Could not reach barcode lookup service.' });
    }
  });

  // AI Kitchen Scanner (Server-Side Gemini Vision)
  app.post('/api/scan-kitchen', async (req, res) => {
    try {
      const { imageBase64, mimeType, inventoryItems, barcodeHint } = req.body ?? {};

      if (typeof imageBase64 !== 'string' || imageBase64.length < 32 || imageBase64.length > 10_000_000) {
        return res.status(400).json({ error: 'A valid kitchen photograph is required for AI analysis.' });
      }
      if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
        return res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
      }

      const safeInventory: Array<{ id: string; name: string; category: string; quantity: number; unit: string; status: string }> =
        Array.isArray(inventoryItems)
          ? inventoryItems.slice(0, 120).map((item: Record<string, unknown>) => ({
              id: String(item.id || '').slice(0, 64),
              name: String(item.name || '').slice(0, 100),
              category: String(item.category || '').slice(0, 60),
              quantity: Number(item.quantity) || 0,
              unit: String(item.unit || '').slice(0, 20),
              status: String(item.status || '').slice(0, 24),
            }))
          : [];

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'AI vision service is not configured. Use manual inspection confirmation below.',
          fallbackAvailable: true,
        });
      }

      const inventoryContext =
        safeInventory.length > 0
          ? safeInventory
              .map((i) => `- ${i.name} (${i.category}, recorded qty: ${i.quantity} ${i.unit}, status: ${i.status})`)
              .join('\n')
          : 'No existing kitchen inventory items recorded yet.';

      const systemInstruction = `You are HomeBase Kitchen Vision Analyst.
Analyze ONLY what is actually visible in the provided kitchen photograph.
CRITICAL ACCURACY RULES:
1. Never invent, hallucinate, or claim certainty about items you cannot clearly see.
2. If the image is blurry, dark, non-kitchen, or too unclear to inspect, set canAnalyze to false and explain clearly in cannotAnalyzeReason.
3. Distinguish carefully between:
   - detectedItems: products clearly visible in the photo (note whether they match existing inventory).
   - partiallyHidden: containers, jars, or items partially obscured or unlabeled where contents cannot be confirmed with 100% certainty.
   - uncertainItems: objects that look like kitchen items but need human confirmation (provide confidence 0-100 and a question for the user).
   - suspectedMissing: items from the household's existing inventory list that appear absent from this visible shelf/area OR appear empty/depleted in the photo. NEVER declare something definitively missing solely because one angle didn't show it—phrase the reason honestly (e.g., "Not visible on this pantry shelf; confirm if stored elsewhere or depleted").`;

      const promptText = `Inspect this kitchen photograph${barcodeHint ? ` (barcode detected: ${String(barcodeHint).slice(0, 32)})` : ''}.
Compare what is visible against the household's recorded kitchen inventory below:
${inventoryContext}

Return a structured JSON inspection report.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              canAnalyze: { type: Type.BOOLEAN },
              cannotAnalyzeReason: { type: Type.STRING },
              summary: { type: Type.STRING },
              detectedItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    matchesInventory: { type: Type.BOOLEAN },
                    note: { type: Type.STRING },
                  },
                },
              },
              partiallyHidden: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    note: { type: Type.STRING },
                  },
                },
              },
              uncertainItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                },
              },
              suspectedMissing: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                    estimatedPrice: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vision analysis failed';
      return res.status(502).json({
        error: `Could not complete AI vision analysis (${message}). You can confirm items manually below.`,
        fallbackAvailable: true,
      });
    }
  });

  // Vite dev middleware or static build
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HomeBase server listening on http://localhost:${PORT}`);
  });
}

startServer();
