/**
 * HomeBase Unit Intelligence & Conversion Engine
 *
 * Enforces strict scientific and packaging unit arithmetic.
 * Direct metric equivalence:
 * - 1 kg = 1,000 g
 * - 1 L = 1,000 ml
 * - 1 dozen = 12 pieces
 * - 1 crate (eggs) = 30 pieces
 *
 * Packaging units (e.g. bags, cartons, packs, tins, bottles, bunches, rolls)
 * are NEVER blindly converted into kilograms or litres without an explicit
 * user-defined conversion factor, preventing accidental unit confusion.
 */

export interface UnitDefinition {
  id: string;
  label: string;
  symbol: string;
  group: 'weight' | 'volume' | 'count' | 'packaging';
  baseUnit?: string;
  multiplierToBase?: number;
}

export const UNIT_DEFINITIONS: Record<string, UnitDefinition> = {
  kg: { id: 'kg', label: 'Kilograms', symbol: 'kg', group: 'weight', baseUnit: 'g', multiplierToBase: 1000 },
  g: { id: 'g', label: 'Grams', symbol: 'g', group: 'weight', baseUnit: 'g', multiplierToBase: 1 },
  L: { id: 'L', label: 'Litres', symbol: 'L', group: 'volume', baseUnit: 'ml', multiplierToBase: 1000 },
  l: { id: 'L', label: 'Litres', symbol: 'L', group: 'volume', baseUnit: 'ml', multiplierToBase: 1000 },
  ml: { id: 'ml', label: 'Millilitres', symbol: 'ml', group: 'volume', baseUnit: 'ml', multiplierToBase: 1 },
  pieces: { id: 'pieces', label: 'Pieces', symbol: 'pcs', group: 'count', baseUnit: 'pieces', multiplierToBase: 1 },
  pcs: { id: 'pieces', label: 'Pieces', symbol: 'pcs', group: 'count', baseUnit: 'pieces', multiplierToBase: 1 },
  dozens: { id: 'dozens', label: 'Dozens', symbol: 'dz', group: 'count', baseUnit: 'pieces', multiplierToBase: 12 },
  crates: { id: 'crates', label: 'Crates (30)', symbol: 'crates', group: 'count', baseUnit: 'pieces', multiplierToBase: 30 },
  packs: { id: 'packs', label: 'Packs', symbol: 'pk', group: 'packaging' },
  cartons: { id: 'cartons', label: 'Cartons', symbol: 'ctn', group: 'packaging' },
  bags: { id: 'bags', label: 'Bags', symbol: 'bags', group: 'packaging' },
  bottles: { id: 'bottles', label: 'Bottles', symbol: 'btl', group: 'packaging' },
  bunches: { id: 'bunches', label: 'Bunches', symbol: 'bnch', group: 'packaging' },
  rolls: { id: 'rolls', label: 'Rolls', symbol: 'rolls', group: 'packaging' },
  tins: { id: 'tins', label: 'Tins', symbol: 'tins', group: 'packaging' },
  tubes: { id: 'tubes', label: 'Tubes', symbol: 'tubes', group: 'packaging' },
  sachets: { id: 'sachets', label: 'Sachets', symbol: 'sch', group: 'packaging' },
  tubers: { id: 'tubers', label: 'Tubers', symbol: 'tubers', group: 'count', baseUnit: 'tubers', multiplierToBase: 1 },
  loaves: { id: 'loaves', label: 'Loaves', symbol: 'loaves', group: 'count', baseUnit: 'loaves', multiplierToBase: 1 },
  cups: { id: 'cups', label: 'Cups', symbol: 'cups', group: 'packaging' },
};

/**
 * Normalizes user-input unit string to recognized system symbol
 */
export function normalizeUnitString(unit: string): string {
  const clean = unit.trim().toLowerCase();
  if (clean === 'kg' || clean === 'kilogram' || clean === 'kilograms') return 'kg';
  if (clean === 'g' || clean === 'gram' || clean === 'grams') return 'g';
  if (clean === 'l' || clean === 'liter' || clean === 'liters' || clean === 'litre' || clean === 'litres') return 'L';
  if (clean === 'ml' || clean === 'milliliter' || clean === 'milliliters') return 'ml';
  if (clean === 'piece' || clean === 'pieces' || clean === 'pcs' || clean === 'pc') return 'pieces';
  if (clean === 'pack' || clean === 'packs' || clean === 'packet' || clean === 'packets') return 'packs';
  if (clean === 'carton' || clean === 'cartons' || clean === 'ctn') return 'cartons';
  if (clean === 'bag' || clean === 'bags') return 'bags';
  if (clean === 'bottle' || clean === 'bottles') return 'bottles';
  if (clean === 'dozen' || clean === 'dozens' || clean === 'dz') return 'dozens';
  if (clean === 'crate' || clean === 'crates') return 'crates';
  if (clean === 'bunch' || clean === 'bunches') return 'bunches';
  if (clean === 'roll' || clean === 'rolls') return 'rolls';
  if (clean === 'tin' || clean === 'tins') return 'tins';
  if (clean === 'tube' || clean === 'tubes') return 'tubes';
  if (clean === 'sachet' || clean === 'sachets') return 'sachets';
  if (clean === 'tuber' || clean === 'tubers') return 'tubers';
  if (clean === 'loaf' || clean === 'loaves') return 'loaves';
  if (clean === 'cup' || clean === 'cups') return 'cups';
  return unit.trim();
}

/**
 * Checks if two units are directly mathematically convertible without guessing
 */
export function areUnitsConvertible(fromUnit: string, toUnit: string): boolean {
  const normA = normalizeUnitString(fromUnit);
  const normB = normalizeUnitString(toUnit);
  if (normA === normB) return true;

  const defA = UNIT_DEFINITIONS[normA];
  const defB = UNIT_DEFINITIONS[normB];
  if (!defA || !defB) return false;

  return (
    defA.group === defB.group &&
    Boolean(defA.baseUnit) &&
    defA.baseUnit === defB.baseUnit &&
    Boolean(defA.multiplierToBase) &&
    Boolean(defB.multiplierToBase)
  );
}

/**
 * Converts a quantity from one unit to another if mathematically valid.
 * Returns null if units cannot be converted without an external package conversion factor.
 */
export function convertQuantity(quantity: number, fromUnit: string, toUnit: string): number | null {
  if (!Number.isFinite(quantity)) return null;
  const normFrom = normalizeUnitString(fromUnit);
  const normTo = normalizeUnitString(toUnit);
  if (normFrom === normTo) return quantity;

  if (!areUnitsConvertible(normFrom, normTo)) {
    return null;
  }

  const defFrom = UNIT_DEFINITIONS[normFrom];
  const defTo = UNIT_DEFINITIONS[normTo];
  if (!defFrom?.multiplierToBase || !defTo?.multiplierToBase) return null;

  const inBase = quantity * defFrom.multiplierToBase;
  const inTarget = inBase / defTo.multiplierToBase;
  return Number(inTarget.toFixed(4));
}

/**
 * Computes exact inventory deduction for consumption recording.
 * E.g.: current: 10 kg, used: 2 kg -> remaining: 8 kg.
 * current: 1 kg, used: 250 g -> remaining: 0.75 kg (750 g).
 */
export function computeConsumptionDeduction(params: {
  currentQuantity: number;
  currentUnit: string;
  consumedQuantity: number;
  consumedUnit: string;
}): {
  success: boolean;
  remainingQuantity: number;
  remainingUnit: string;
  error?: string;
  convertedConsumedInStockUnit?: number;
} {
  const { currentQuantity, currentUnit, consumedQuantity, consumedUnit } = params;

  if (consumedQuantity <= 0) {
    return {
      success: false,
      remainingQuantity: currentQuantity,
      remainingUnit: currentUnit,
      error: 'Consumed quantity must be greater than zero.',
    };
  }

  const normCurrent = normalizeUnitString(currentUnit);
  const normConsumed = normalizeUnitString(consumedUnit);

  let deductionInStockUnit = consumedQuantity;

  if (normCurrent !== normConsumed) {
    const converted = convertQuantity(consumedQuantity, normConsumed, normCurrent);
    if (converted === null) {
      return {
        success: false,
        remainingQuantity: currentQuantity,
        remainingUnit: currentUnit,
        error: `Cannot automatically convert ${consumedQuantity} ${consumedUnit} to ${currentUnit}. Please enter consumption in ${currentUnit}.`,
      };
    }
    deductionInStockUnit = converted;
  }

  const remaining = Math.max(0, Number((currentQuantity - deductionInStockUnit).toFixed(4)));

  return {
    success: true,
    remainingQuantity: remaining,
    remainingUnit: normCurrent,
    convertedConsumedInStockUnit: deductionInStockUnit,
  };
}
