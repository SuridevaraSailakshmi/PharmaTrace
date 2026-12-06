/**
 * PharmaTrace — Weight Calculation & Validation Utilities
 *
 * Enforces Net Weight = Gross Weight - Tare Weight with decimal precision
 * (avoiding IEEE-754 floating-point drift) and non-negative validation.
 */

export interface WeightValidationResult {
  valid: boolean;
  grossWeight: number;
  tareWeight: number;
  netWeight: number;
  error?: string;
}

/**
 * Parses a numeric weight input or formatted string (e.g. "28.44", "28.44 Kgs").
 * Returns null if invalid or empty.
 */
export function parseWeightValue(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip trailing unit if present (e.g. "25.00 Kgs" -> "25.00")
  const numericPart = trimmed.replace(/\s*(kgs?|g|grams?|lbs?)\.?$/i, '').trim();
  if (!/^-?\d+(\.\d+)?$/.test(numericPart)) {
    return null;
  }
  const parsed = Number(numericPart);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Rounds a number to at most `decimals` decimal places using integer scaling
 * to avoid floating point artifacts like 28.44 - 3.44 = 25.000000000000004.
 */
export function roundWeight(value: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Calculates Net Weight = Gross Weight - Tare Weight with validation.
 */
export function calculateAndValidateWeights(
  grossInput: string | number | null | undefined,
  tareInput: string | number | null | undefined
): WeightValidationResult {
  const gross = parseWeightValue(grossInput);
  const tare = parseWeightValue(tareInput);

  if (gross === null) {
    return {
      valid: false,
      grossWeight: 0,
      tareWeight: 0,
      netWeight: 0,
      error: 'Gross Weight must be a valid number.'
    };
  }

  if (tare === null) {
    return {
      valid: false,
      grossWeight: gross,
      tareWeight: 0,
      netWeight: 0,
      error: 'Tare Weight must be a valid number.'
    };
  }

  if (gross < 0) {
    return {
      valid: false,
      grossWeight: gross,
      tareWeight: tare,
      netWeight: 0,
      error: 'Gross Weight cannot be negative.'
    };
  }

  if (tare < 0) {
    return {
      valid: false,
      grossWeight: gross,
      tareWeight: tare,
      netWeight: 0,
      error: 'Tare Weight cannot be negative.'
    };
  }

  const roundedGross = roundWeight(gross, 3);
  const roundedTare = roundWeight(tare, 3);

  if (roundedGross < roundedTare) {
    return {
      valid: false,
      grossWeight: roundedGross,
      tareWeight: roundedTare,
      netWeight: 0,
      error: 'Gross Weight cannot be less than Tare Weight (Net Weight cannot be negative).'
    };
  }

  const net = roundWeight(roundedGross - roundedTare, 3);

  return {
    valid: true,
    grossWeight: roundedGross,
    tareWeight: roundedTare,
    netWeight: net
  };
}

/**
 * Formats a weight value to at least 2 decimal places (or 3 if non-zero 3rd digit)
 * without a unit suffix (e.g. "25.00", "28.44", "1.125").
 */
export function formatWeightNumber(value: string | number | null | undefined): string {
  const num = parseWeightValue(value);
  if (num === null) return '';
  const rounded = roundWeight(num, 3);
  const threeDec = rounded.toFixed(3);
  return threeDec.endsWith('0') ? rounded.toFixed(2) : threeDec;
}

/**
 * Formats a weight value with its unit (e.g., "28.44 Kgs").
 * If the value already includes a unit suffix, preserves or normalizes cleanly.
 */
export function formatWeightWithUnit(
  value: string | number | null | undefined,
  unit = 'Kgs'
): string {
  if (value === null || value === undefined || String(value).trim() === '') return '';
  const str = String(value).trim();
  if (/\b(kgs?|g|grams?|lbs?)\.?$/i.test(str)) {
    return str;
  }
  const formatted = formatWeightNumber(str);
  if (!formatted) return str;
  return `${formatted} ${unit}`.trim();
}

/**
 * Generates or validates container numbering such as "01/02" given sequence and total.
 */
export function formatContainerNumber(sequence: number, total?: number | null): string {
  const seqStr = String(sequence).padStart(2, '0');
  if (total && total > 0) {
    const totalStr = String(total).padStart(2, '0');
    return `${seqStr}/${totalStr}`;
  }
  return seqStr;
}
