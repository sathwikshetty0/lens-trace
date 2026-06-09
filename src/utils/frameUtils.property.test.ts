import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { calculateFrameCount } from './frameUtils';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 2: Frame Extraction Count
 *
 * For any video with duration D seconds (D > 0), the calculateFrameCount function
 * SHALL produce exactly min(floor(D), 60).
 *
 * Validates: Requirements 2.1, 2.6
 */
describe('Property 2: Frame Extraction Count', () => {
  it('should return min(floor(D), 60) for any positive duration', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.1, max: 300, noNaN: true }),
        (duration: number) => {
          const result = calculateFrameCount(duration);
          const expected = Math.min(Math.floor(duration), 60);
          expect(result).toBe(expected);
        }
      ),
      { numRuns: 100 }
    );
  });
});
