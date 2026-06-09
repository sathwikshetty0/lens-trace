import type { OCRResult, ReconstructedPlate } from '../types/index';
import {
  STANDARD_PATTERN,
  BH_SERIES_PATTERN,
  DIGIT_CORRECTIONS,
  LETTER_CORRECTIONS,
} from '../types/index';

/**
 * Strips all non-alphanumeric characters from the input and converts to uppercase.
 * Output contains only A-Z and 0-9.
 */
export function sanitizeText(input: string): string {
  return input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Applies position-based OCR misread corrections.
 * For each character in the text, if the corresponding position is 'digit',
 * apply digit corrections (O→0, I→1, B→8, S→5).
 * If the position is 'letter', apply letter corrections (0→O, 1→I, 8→B, 5→S).
 * Characters not in either correction map remain unchanged.
 */
export function applyPositionCorrection(
  text: string,
  positions: ('letter' | 'digit')[]
): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const posType = positions[i];

    if (posType === 'digit') {
      result += DIGIT_CORRECTIONS[char] ?? char;
    } else if (posType === 'letter') {
      result += LETTER_CORRECTIONS[char] ?? char;
    } else {
      result += char;
    }
  }
  return result;
}

/**
 * Tries to match cleaned text against the Standard IND format:
 * 2 letters + 2 digits + 1-2 letters + 4 digits
 * Template positions: [L, L, D, D, L, (L), D, D, D, D]
 *
 * Applies position corrections before matching.
 * Returns confidence ≥ 80 on match.
 */
export function matchStandardFormat(text: string): {
  matched: boolean;
  formatted: string;
  confidence: number;
} {
  // Standard format can be 9 or 10 characters
  if (text.length < 9 || text.length > 10) {
    return { matched: false, formatted: text, confidence: 0 };
  }

  // Build position template based on text length
  // 10-char: L L D D L L D D D D
  //  9-char: L L D D L D D D D
  let positions: ('letter' | 'digit')[];
  if (text.length === 10) {
    positions = ['letter', 'letter', 'digit', 'digit', 'letter', 'letter', 'digit', 'digit', 'digit', 'digit'];
  } else {
    positions = ['letter', 'letter', 'digit', 'digit', 'letter', 'digit', 'digit', 'digit', 'digit'];
  }

  const corrected = applyPositionCorrection(text, positions);
  const match = STANDARD_PATTERN.exec(corrected);

  if (match) {
    return { matched: true, formatted: corrected, confidence: 85 };
  }

  return { matched: false, formatted: text, confidence: 0 };
}

/**
 * Tries to match cleaned text against the BH series format:
 * 2 digits + "BH" + 4 digits + 2 letters
 * Template positions: [D, D, L, L, D, D, D, D, L, L]
 *
 * Applies position corrections before matching.
 * Returns confidence ≥ 80 on match.
 */
export function matchBHFormat(text: string): {
  matched: boolean;
  formatted: string;
  confidence: number;
} {
  // BH format is always 10 characters
  if (text.length !== 10) {
    return { matched: false, formatted: text, confidence: 0 };
  }

  const positions: ('letter' | 'digit')[] = [
    'digit', 'digit', 'letter', 'letter', 'digit', 'digit', 'digit', 'digit', 'letter', 'letter',
  ];

  const corrected = applyPositionCorrection(text, positions);
  const match = BH_SERIES_PATTERN.exec(corrected);

  if (match) {
    return { matched: true, formatted: corrected, confidence: 85 };
  }

  return { matched: false, formatted: text, confidence: 0 };
}

/**
 * Main reconstruction function that:
 * 1. Sanitizes the raw OCR text
 * 2. Tries standard format first
 * 3. If no match, tries BH format
 * 4. If no match, returns cleaned text with confidence = 40
 */
export function reconstructPlate(ocrResult: OCRResult): ReconstructedPlate {
  const cleanedText = sanitizeText(ocrResult.rawText);

  // Try standard format first
  const standardResult = matchStandardFormat(cleanedText);
  if (standardResult.matched) {
    return {
      rawOCR: ocrResult.rawText,
      cleanedText,
      formattedPlate: standardResult.formatted,
      format: 'standard',
      confidence: standardResult.confidence,
    };
  }

  // Try BH series format
  const bhResult = matchBHFormat(cleanedText);
  if (bhResult.matched) {
    return {
      rawOCR: ocrResult.rawText,
      cleanedText,
      formattedPlate: bhResult.formatted,
      format: 'bh_series',
      confidence: bhResult.confidence,
    };
  }

  // No match found
  return {
    rawOCR: ocrResult.rawText,
    cleanedText,
    formattedPlate: cleanedText,
    format: 'unknown',
    confidence: 40,
  };
}
