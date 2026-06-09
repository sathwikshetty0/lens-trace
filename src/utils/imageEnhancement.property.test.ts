import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { calculateUpscaleFactor } from './imageEnhancement';
import { MIN_OCR_WIDTH, MIN_OCR_HEIGHT, UPSCALE_FACTORS } from '../types/index';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 7: Upscale Factor Calculation
 *
 * For any plate region dimensions (w, h) where w < 200 or h < 100, the selected
 * upscale factor SHALL be the minimum value from [2, 3, 4] such that
 * w × factor ≥ 200 AND h × factor ≥ 100.
 *
 * Validates: Requirements 5.3
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 7: Upscale Factor Calculation', () => {
  it('returns minimum factor from [2, 3, 4] satisfying both w*factor >= 200 AND h*factor >= 100', () => {
    // Constrain inputs so that at least one factor from [2,3,4] can satisfy both conditions.
    // For factor 4: w*4 >= 200 requires w >= 50; h*4 >= 100 requires h >= 25.
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 199 }), // width: ensures factor 4 satisfies width condition
        fc.integer({ min: 25, max: 99 }),   // height: ensures factor 4 satisfies height condition
        (width, height) => {
          const factor = calculateUpscaleFactor(width, height);

          // Factor should not be null since dimensions are below minimums
          expect(factor).not.toBeNull();

          // Factor must be from the allowed set [2, 3, 4]
          expect(UPSCALE_FACTORS).toContain(factor!);

          // The selected factor must satisfy both conditions
          expect(width * factor!).toBeGreaterThanOrEqual(MIN_OCR_WIDTH);
          expect(height * factor!).toBeGreaterThanOrEqual(MIN_OCR_HEIGHT);

          // No smaller factor from [2, 3, 4] should satisfy both conditions (minimality)
          for (const smallerFactor of UPSCALE_FACTORS) {
            if (smallerFactor >= factor!) break;
            const widthSatisfied = width * smallerFactor >= MIN_OCR_WIDTH;
            const heightSatisfied = height * smallerFactor >= MIN_OCR_HEIGHT;
            expect(widthSatisfied && heightSatisfied).toBe(false);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('returns null when dimensions already meet minimums (no upscaling needed)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: MIN_OCR_WIDTH, max: 4000 }),   // width >= 200
        fc.integer({ min: MIN_OCR_HEIGHT, max: 4000 }),  // height >= 100
        (width, height) => {
          const factor = calculateUpscaleFactor(width, height);
          expect(factor).toBeNull();
        }
      ),
      { numRuns: 100 }
    );
  });

  it('uses largest factor when no factor from [2, 3, 4] satisfies both conditions', () => {
    // Very small dimensions where even factor 4 may not satisfy width condition
    // Width needs to be < 50 for factor 4 to fail (4*49=196 < 200)
    // Height needs to be < 25 for factor 4 to fail (4*24=96 < 100)
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 49 }),  // very small width: 4*49=196 < 200
        fc.integer({ min: 1, max: 24 }),  // very small height: 4*24=96 < 100
        (width, height) => {
          const factor = calculateUpscaleFactor(width, height);

          // Should return the largest available factor
          expect(factor).toBe(UPSCALE_FACTORS[UPSCALE_FACTORS.length - 1]);
        }
      ),
      { numRuns: 100 }
    );
  });
});
