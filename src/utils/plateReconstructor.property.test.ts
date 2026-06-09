import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { sanitizeText, applyPositionCorrection, reconstructPlate } from './plateReconstructor';
import { DIGIT_CORRECTIONS, LETTER_CORRECTIONS } from '../types/index';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 8: Text Sanitization
 * Validates: Requirements 7.1
 *
 * For any input string, the sanitization function SHALL return a string containing
 * only characters A-Z and 0-9 (all uppercase), with all other characters removed.
 * The output length SHALL be ≤ the input length.
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 8: Text Sanitization', () => {
  it('output contains only A-Z and 0-9 characters for random strings', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const result = sanitizeText(input);

        // Every character in the output must be A-Z or 0-9
        for (const char of result) {
          expect(char).toMatch(/[A-Z0-9]/);
        }

        // Output length must be ≤ input length
        expect(result.length).toBeLessThanOrEqual(input.length);
      }),
      { numRuns: 150 }
    );
  });

  it('output contains only A-Z and 0-9 characters for Unicode strings', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }), (input) => {
        const result = sanitizeText(input);

        // Every character in the output must be A-Z or 0-9
        for (const char of result) {
          expect(char).toMatch(/[A-Z0-9]/);
        }

        // Output length must be ≤ input length
        expect(result.length).toBeLessThanOrEqual(input.length);
      }),
      { numRuns: 150 }
    );
  });

  it('all alphabetical characters in output are uppercase', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const result = sanitizeText(input);

        // All alpha characters must be uppercase
        for (const char of result) {
          if (/[A-Za-z]/.test(char)) {
            expect(char).toEqual(char.toUpperCase());
          }
        }
      }),
      { numRuns: 100 }
    );
  });

  it('preserves alphanumeric content from input (no data lost)', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const result = sanitizeText(input);

        // The output should equal the input with non-alphanumeric removed and uppercased
        const expected = input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        expect(result).toEqual(expected);
      }),
      { numRuns: 100 }
    );
  });
});

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 9: Position-Based OCR Correction
 *
 * Validates: Requirements 7.2
 *
 * For any cleaned string being matched against a known format template with defined
 * digit and letter positions:
 * - Characters in digit positions SHALL be corrected using the digit correction map
 *   (O→0, I→1, B→8, S→5)
 * - Characters in letter positions SHALL be corrected using the letter correction map
 *   (0→O, 1→I, 8→B, 5→S)
 * - Characters not in either correction map SHALL remain unchanged
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 9: Position-Based OCR Correction', () => {
  /**
   * Generator for position arrays of 'letter' or 'digit'
   */
  const positionsArb = fc.array(fc.constantFrom('letter' as const, 'digit' as const), {
    minLength: 1,
    maxLength: 15,
  });

  /**
   * Generator for alphanumeric characters (A-Z, 0-9)
   */
  const alphanumCharArb = fc.constantFrom(
    ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('')
  );

  /**
   * Generator that produces a text string matching the length of a given positions array
   */
  function textForPositions(positions: ('letter' | 'digit')[]) {
    return fc.tuple(...positions.map(() => alphanumCharArb)).map((chars) => chars.join(''));
  }

  it('should correctly apply digit corrections at digit positions, letter corrections at letter positions, and leave others unchanged', () => {
    fc.assert(
      fc.property(positionsArb, (positions) => {
        return fc.assert(
          fc.property(textForPositions(positions), (text) => {
            const result = applyPositionCorrection(text, positions);

            expect(result.length).toBe(text.length);

            for (let i = 0; i < text.length; i++) {
              const char = text[i];
              const posType = positions[i];

              if (posType === 'digit') {
                // Characters in digit positions should be corrected using digit map
                const expected = DIGIT_CORRECTIONS[char] ?? char;
                expect(result[i]).toBe(expected);
              } else if (posType === 'letter') {
                // Characters in letter positions should be corrected using letter map
                const expected = LETTER_CORRECTIONS[char] ?? char;
                expect(result[i]).toBe(expected);
              }
            }
          }),
          { numRuns: 1 }
        );
      }),
      { numRuns: 100 }
    );
  });

  it('should correct specific digit-position misreads: O→0, I→1, B→8, S→5', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        (length) => {
          // Build a string with all digit-correctable characters at digit positions
          const digitMisreads = ['O', 'I', 'B', 'S'];
          const positions: ('letter' | 'digit')[] = Array(length).fill('digit');
          const chars = Array.from({ length }, (_, i) => digitMisreads[i % digitMisreads.length]);
          const text = chars.join('');

          const result = applyPositionCorrection(text, positions);

          for (let i = 0; i < text.length; i++) {
            const expected = DIGIT_CORRECTIONS[text[i]] ?? text[i];
            expect(result[i]).toBe(expected);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should correct specific letter-position misreads: 0→O, 1→I, 8→B, 5→S', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        (length) => {
          // Build a string with all letter-correctable characters at letter positions
          const letterMisreads = ['0', '1', '8', '5'];
          const positions: ('letter' | 'digit')[] = Array(length).fill('letter');
          const chars = Array.from({ length }, (_, i) => letterMisreads[i % letterMisreads.length]);
          const text = chars.join('');

          const result = applyPositionCorrection(text, positions);

          for (let i = 0; i < text.length; i++) {
            const expected = LETTER_CORRECTIONS[text[i]] ?? text[i];
            expect(result[i]).toBe(expected);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should leave characters unchanged when they are not in the correction map for their position', () => {
    // Characters that are NOT in any correction map for either position type
    // Digit corrections: O, I, B, S → must exclude these from non-correctable set
    // Letter corrections: 0, 1, 8, 5 → must exclude these from non-correctable set
    const nonCorrectable = 'ACDEFGHJKLMNPQRTUVWXYZ234679'.split('');

    fc.assert(
      fc.property(positionsArb, (positions) => {
        const charArb = fc.constantFrom(...nonCorrectable);

        return fc.assert(
          fc.property(
            fc.tuple(...positions.map(() => charArb)),
            (chars) => {
              const text = chars.join('');
              const result = applyPositionCorrection(text, positions);

              // All characters should remain unchanged since none are in correction maps
              for (let i = 0; i < text.length; i++) {
                expect(result[i]).toBe(text[i]);
              }
            }
          ),
          { numRuns: 1 }
        );
      }),
      { numRuns: 100 }
    );
  });
});

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 10: Plate Format Reconstruction Round-Trip
 *
 * Validates: Requirements 7.3, 7.4, 7.5, 7.6
 *
 * - For any valid Indian plate number in Standard format (2 letters + 2 digits + 1-2 letters + 4 digits),
 *   the reconstruction pipeline SHALL correctly identify the format as 'standard' and output confidence ≥ 80.
 * - For any valid BH series format (2 digits + "BH" + 4 digits + 2 letters),
 *   SHALL identify as 'bh_series' with confidence ≥ 80.
 * - For any string that does not match either format, confidence SHALL be exactly 40.
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 10: Plate Format Reconstruction Round-Trip', () => {
  // Letters that are NOT in the correction maps (avoid O, I, B, S which get corrected at letter positions)
  const cleanLetters = 'ACDEFGHJKLMNPQRTUVWXYZ'.split('');
  // Digits that are NOT in the correction maps (avoid 0, 1, 8, 5 which get corrected at digit positions)
  const cleanDigits = '2346789'.split('');

  /**
   * Helper to generate a string from a set of characters with specific length constraints
   */
  function stringFromChars(chars: string[], minLength: number, maxLength: number) {
    return fc
      .array(fc.constantFrom(...chars), { minLength, maxLength })
      .map((arr) => arr.join(''));
  }

  /**
   * Generator for valid Standard IND plates: 2 letters + 2 digits + 1-2 letters + 4 digits
   * Uses "clean" characters that won't be modified by correction maps.
   */
  const standardPlateArb = fc
    .tuple(
      stringFromChars(cleanLetters, 2, 2),
      stringFromChars(cleanDigits, 2, 2),
      stringFromChars(cleanLetters, 1, 2),
      stringFromChars(cleanDigits, 4, 4)
    )
    .map(([state, dist, series, num]) => state + dist + series + num);

  /**
   * Generator for valid BH series plates: 2 digits + "BH" + 4 digits + 2 letters
   * Uses "clean" characters that won't be modified by correction maps.
   */
  const bhPlateArb = fc
    .tuple(
      stringFromChars(cleanDigits, 2, 2),
      fc.constant('BH'),
      stringFromChars(cleanDigits, 4, 4),
      stringFromChars(cleanLetters, 2, 2)
    )
    .map(([year, bh, num, letters]) => year + bh + num + letters);

  /**
   * Generator for invalid plates: strings that don't match either format.
   * Uses strings that are too short (< 9), too long (> 10), or have incorrect patterns.
   */
  const invalidPlateArb = fc.oneof(
    // Too short (1-8 characters)
    stringFromChars('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), 1, 8),
    // Too long (11-20 characters)
    stringFromChars('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), 11, 20),
    // 9-10 characters but wrong pattern: starts with digits (not BH pattern)
    fc
      .tuple(
        stringFromChars('23456789'.split(''), 2, 2),
        fc.constantFrom('AA', 'CC', 'DD', 'EE', 'FF', 'GG', 'HH', 'ZZ'),
        stringFromChars('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), 5, 6)
      )
      .map(([d, notBH, rest]) => d + notBH + rest)
      .filter((s) => s.length >= 9 && s.length <= 10),
    // Empty string
    fc.constant('')
  );

  it('should identify valid Standard plates with format "standard" and confidence >= 80', () => {
    fc.assert(
      fc.property(standardPlateArb, (plate) => {
        const result = reconstructPlate({ rawText: plate, confidence: 90 });

        expect(result.format).toBe('standard');
        expect(result.confidence).toBeGreaterThanOrEqual(80);
      }),
      { numRuns: 100 }
    );
  });

  it('should identify valid BH series plates with format "bh_series" and confidence >= 80', () => {
    fc.assert(
      fc.property(bhPlateArb, (plate) => {
        const result = reconstructPlate({ rawText: plate, confidence: 90 });

        expect(result.format).toBe('bh_series');
        expect(result.confidence).toBeGreaterThanOrEqual(80);
      }),
      { numRuns: 100 }
    );
  });

  it('should assign confidence of exactly 40 for invalid plates', () => {
    fc.assert(
      fc.property(invalidPlateArb, (plate) => {
        const result = reconstructPlate({ rawText: plate, confidence: 90 });

        expect(result.confidence).toBe(40);
        expect(result.format).toBe('unknown');
      }),
      { numRuns: 100 }
    );
  });

  it('should correctly format the plate text on valid Standard plates', () => {
    fc.assert(
      fc.property(standardPlateArb, (plate) => {
        const result = reconstructPlate({ rawText: plate, confidence: 90 });

        // The formatted plate should match the standard pattern
        expect(result.formattedPlate).toMatch(/^[A-Z]{2}\d{2}[A-Z]{1,2}\d{4}$/);
      }),
      { numRuns: 100 }
    );
  });

  it('should correctly format the plate text on valid BH plates', () => {
    fc.assert(
      fc.property(bhPlateArb, (plate) => {
        const result = reconstructPlate({ rawText: plate, confidence: 90 });

        // The formatted plate should match the BH series pattern
        expect(result.formattedPlate).toMatch(/^\d{2}BH\d{4}[A-Z]{2}$/);
      }),
      { numRuns: 100 }
    );
  });
});
