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
  app.use(express.json({ limit: '22mb' }));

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

  // AI Income & Expense Document / Receipt / Bank-Alert Scanner (Server-Side Gemini Vision & Text)
  app.post('/api/scan-finance', async (req, res) => {
    try {
      const { imageBase64, mimeType, rawText, currency, today } = req.body ?? {};
      const hasImage = typeof imageBase64 === 'string' && imageBase64.length >= 32;
      const cleanText = typeof rawText === 'string' ? rawText.trim().slice(0, 8000) : '';

      if (!hasImage && cleanText.length < 4) {
        return res.status(400).json({
          error: 'Upload a receipt/bank slip photo or paste a bank alert or invoice text to scan.',
        });
      }

      if (hasImage) {
        if (imageBase64.length > 10_000_000) {
          return res.status(400).json({ error: 'Receipt image is too large (max 10MB).' });
        }
        if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
          return res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
        }
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'AI receipt scanner is not configured. Enter or edit transactions manually below.',
          fallbackAvailable: true,
        });
      }

      const defaultDate =
        typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
          ? today
          : new Date().toISOString().slice(0, 10);
      const currencyHint = typeof currency === 'string' && currency.length <= 6 ? currency : 'NGN';

      const systemInstruction = `You are HomeBase Financial Document & Receipt Analyst.
Extract ONLY real income and expense transactions clearly present in the supplied receipt, invoice, POS slip, payslip, or bank credit/debit alert.
CRITICAL ACCURACY RULES:
1. Never invent or guess amounts or merchants not visible in the image or text.
2. If the input is blurry, unreadable, or contains no financial transaction data, set canAnalyze to false and explain in cannotAnalyzeReason.
3. Classify each transaction's type strictly as "income" (credits, salary, refunds received, allowances, deposits, business revenue) or "expense" (debits, receipts, POS purchases, bills, transfers out).
4. Map category strictly to one of:
   - Expenses: "Groceries", "Food & Dining", "Kitchen Supplies", "Cleaning & Laundry", "Personal & Family Care", "Utilities", "Transportation", "Education", "Healthcare", "Maintenance", "Household Shopping", "Other"
   - Income: "Salary & Wages", "Business Revenue", "Household Allowance", "Investments & Dividends", "Freelance & Consulting", "Other Income"
5. Map paymentMethod to one of: "Bank Transfer", "Debit Card", "Cash", "Mobile Wallet", "Auto Debit".
6. Format date strictly as YYYY-MM-DD (use ${defaultDate} if the document omits a date).`;

      const promptText = `Analyze this financial document/slip (household currency: ${currencyHint}, default date: ${defaultDate}).${
        cleanText ? `\n\nDocument / Bank Alert Text:\n${cleanText}` : ''
      }\n\nExtract all detected income and expense transactions into structured JSON.`;

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];
      if (hasImage) {
        parts.push({
          inlineData: {
            mimeType: mimeType as string,
            data: imageBase64 as string,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              canAnalyze: { type: Type.BOOLEAN },
              cannotAnalyzeReason: { type: Type.STRING },
              summary: { type: Type.STRING },
              detectedTransactions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    amount: { type: Type.NUMBER },
                    type: { type: Type.STRING },
                    category: { type: Type.STRING },
                    date: { type: Type.STRING },
                    paymentMethod: { type: Type.STRING },
                    description: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const outText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(outText);
      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Receipt scan failed';
      return res.status(502).json({
        error: `Could not complete AI receipt scan (${message}). You can enter transactions manually below.`,
        fallbackAvailable: true,
      });
    }
  });

  // Comprehensive Multi-Page Nigerian Household Receipt & Invoice Scanner (/api/scan-receipt)
  app.post('/api/scan-receipt', async (req, res) => {
    try {
      const { images, rawText, currency, today, validCategories, learnedHints } = req.body ?? {};
      const cleanText = typeof rawText === 'string' ? rawText.trim().slice(0, 12000) : '';

      const safeImages: Array<{ imageBase64: string; mimeType: string }> = Array.isArray(images)
        ? images
            .slice(0, 5)
            .filter(
              (img): img is { imageBase64: string; mimeType: string } =>
                Boolean(img) &&
                typeof img.imageBase64 === 'string' &&
                img.imageBase64.length >= 32 &&
                img.imageBase64.length <= 6_000_000 &&
                typeof img.mimeType === 'string' &&
                ALLOWED_IMAGE_MIMES.has(img.mimeType)
            )
        : [];

      if (safeImages.length === 0 && cleanText.length < 4) {
        return res.status(400).json({
          error: 'Upload up to 5 clear receipt photos or paste receipt/bank slip text to scan.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'AI receipt scanner is not configured on this server. You can review or enter receipt items manually below.',
          fallbackAvailable: true,
        });
      }

      const defaultDate =
        typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
          ? today
          : new Date().toISOString().slice(0, 10);
      const currencyHint = typeof currency === 'string' && currency.length <= 6 ? currency : 'NGN';

      const allowedCategoriesList: string[] = Array.isArray(validCategories) && validCategories.length > 0
        ? validCategories
            .slice(0, 80)
            .map((c: unknown) => String(c || '').trim())
            .filter((c) => c && c.toLowerCase() !== 'market' && c.toLowerCase() !== 'supermarket' && !c.toLowerCase().includes('meat'))
        : [
            'Grains and Staples',
            'Rice and Pasta',
            'Beans and Legumes',
            'Flour and Baking Ingredients',
            'Tubers and Roots',
            'Vegetables',
            'Fruits',
            'Dairy and Eggs',
            'Cooking Oils',
            'Spices and Seasonings',
            'Canned and Packaged Foods',
            'Frozen Foods',
            'Bottled and Sachet Water',
            'Soft Drinks',
            'Fruit Juices',
            'Malt Drinks',
            'Tea and Coffee',
            'Breakfast Beverages',
            'Snacks',
            'Biscuits and Sweets',
            'Cereals and Breakfast Foods',
            'Cleaning Supplies',
            'Laundry Products',
            'Kitchen Supplies',
            'Paper Products',
            'Household Essentials',
            'Storage and Organisation',
            'Personal Care',
            'Toiletries',
            'Hair Care',
            'Oral Care',
            'Baby Products',
            'Healthcare Essentials',
          ];

      const learnedContext = Array.isArray(learnedHints) && learnedHints.length > 0
        ? learnedHints
            .slice(0, 40)
            .map(
              (h: { rawText?: string; productName?: string; category?: string }) =>
                `- "${String(h.rawText || '').slice(0, 60)}" -> ${String(h.productName || '').slice(0, 60)} [${String(h.category || '').slice(0, 40)}]`
            )
            .join('\n')
        : 'None provided yet.';

      const systemInstruction = `You are HomeBase Nigeria Household Receipt & Financial Document Analyst.
You inspect multi-page Nigerian supermarket receipts (e.g. Shoprite, Spar, Justrite, Ebeano, Bokku, Jendol, Hubmart, Addide, Market Square), traditional market receipts/foodstuff bills (Mile 12, Bodija, Oyingbo, Mushin, Wuse, local stalls), bank transfer slips, utility invoices, and income slips.

CRITICAL CLASSIFICATION & ACCURACY RULES:
1. TWO STRICTLY SEPARATE LEVELS:
   - Level 1: shoppingPlace MUST ONLY be "MARKET", "SUPERMARKET", or "" (empty string if not a shopping receipt, e.g., electricity bill or salary slip).
   - Level 2: item.category MUST strictly be one of the household Product Categories below (or "Needs Review" if unclear). NEVER return "Market", "Supermarket", or "Meat and Poultry" as an item category!
2. Valid Level 2 Product Categories:
   ${allowedCategoriesList.join(', ')}, Needs Review
3. Allowed standardized measurement units: kg, g, L, ml, pieces, packs, cartons, bottles, sachets, bags, dozens, crates, bunches, rolls, tins, tubes.
4. Preserve Nigerian terminology accurately (e.g., Oloyin/Honey beans, Atarodo, Tatashe, Garri, Semolina, Ofada rice, Titus/Crayfish, Indomie, Peak milk, Golden Penny, Devon King's, Ariel, Hypo).
5. Combine consecutive pages of the same multi-page receipt into ONE unified items list without duplicating overlapping header/footer lines.
6. NEVER hallucinate prices or items. If the image is unreadable or contains no receipt/financial data, set canAnalyze to false with a clear cannotAnalyzeReason.
7. Extract subtotal, discounts, tax, vat, deliveryCharges, serviceCharges, and finalTotal accurately as numbers (use 0 when absent).
8. Apply these household-learned receipt abbreviations when relevant:\n${learnedContext}`;

      const promptText = `Analyze this household document (${safeImages.length} image page(s), currency: ${currencyHint}, default date: ${defaultDate}).${
        cleanText ? `\n\nSupplied Document / Bank Slip Text:\n${cleanText}` : ''
      }

Return structured JSON with rawExtractedText, documentKind, transactionType, shoppingPlace, merchant, receiptDate, receiptTime, receiptNumber, transactionReference, paymentMethod, financial adjustments, finalTotal, and every itemized product line.`;

      const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
      for (const img of safeImages) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.imageBase64,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              canAnalyze: { type: Type.BOOLEAN },
              cannotAnalyzeReason: { type: Type.STRING },
              summary: { type: Type.STRING },
              rawExtractedText: { type: Type.STRING },
              documentKind: { type: Type.STRING },
              transactionType: { type: Type.STRING },
              shoppingPlace: { type: Type.STRING },
              merchant: { type: Type.STRING },
              receiptDate: { type: Type.STRING },
              receiptTime: { type: Type.STRING },
              receiptNumber: { type: Type.STRING },
              transactionReference: { type: Type.STRING },
              paymentMethod: { type: Type.STRING },
              subtotal: { type: Type.NUMBER },
              discounts: { type: Type.NUMBER },
              tax: { type: Type.NUMBER },
              vat: { type: Type.NUMBER },
              deliveryCharges: { type: Type.NUMBER },
              serviceCharges: { type: Type.NUMBER },
              finalTotal: { type: Type.NUMBER },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    originalDescription: { type: Type.STRING },
                    productName: { type: Type.STRING },
                    brand: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unit: { type: Type.STRING },
                    unitPrice: { type: Type.NUMBER },
                    totalPrice: { type: Type.NUMBER },
                    category: { type: Type.STRING },
                    confidenceScore: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const outText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(outText);
      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Receipt analysis failed';
      return res.status(502).json({
        error: `Could not complete AI receipt analysis (${message}). You can enter receipt details manually below.`,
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
