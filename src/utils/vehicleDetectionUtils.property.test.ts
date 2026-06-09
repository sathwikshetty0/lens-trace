import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { filterAndRankDetections } from './vehicleDetectionUtils';
import type { VehicleClass } from '../types/index';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 4: Primary Vehicle Selection
 *
 * Validates: Requirements 3.8
 *
 * For any non-empty array of vehicle detections within a single frame, the detection
 * marked as isPrimary SHALL be the one with the highest confidence score. If multiple
 * detections share the highest confidence, the first in array order SHALL be selected.
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 4: Primary Vehicle Selection', () => {
  /**
   * Generator for a single raw detection with:
   * - class: one of the valid vehicle classes
   * - score: between 0.5 and 1.0 (ensures all pass the 50% threshold filter)
   * - bbox: tuple of 4 non-negative numbers
   */
  const rawDetectionArb = fc.record({
    class: fc.constantFrom<VehicleClass>('car', 'motorcycle', 'truck', 'bus'),
    score: fc.double({ min: 0.5, max: 1.0, noNaN: true }),
    bbox: fc.tuple(
      fc.double({ min: 0, max: 1920, noNaN: true }),
      fc.double({ min: 0, max: 1080, noNaN: true }),
      fc.double({ min: 1, max: 500, noNaN: true }),
      fc.double({ min: 1, max: 500, noNaN: true })
    ),
  }) as fc.Arbitrary<{ class: string; score: number; bbox: [number, number, number, number] }>;

  /**
   * Generator for non-empty arrays of raw detections (1 to 20 detections).
   */
  const nonEmptyDetectionsArb = fc.array(rawDetectionArb, { minLength: 1, maxLength: 20 });

  it('should assign isPrimary to exactly one detection with the highest confidence (first on tie)', () => {
    fc.assert(
      fc.property(nonEmptyDetectionsArb, (rawDetections) => {
        const result = filterAndRankDetections(rawDetections);

        // All detections should pass the filter since scores are ≥ 0.5
        expect(result.length).toBe(rawDetections.length);

        // Exactly one detection should be marked as isPrimary
        const primaryDetections = result.filter((d) => d.isPrimary);
        expect(primaryDetections).toHaveLength(1);

        // Find the maximum confidence in the result set
        const maxConfidence = Math.max(...result.map((d) => d.confidence));

        // The primary detection must have the maximum confidence
        const primary = primaryDetections[0];
        expect(primary.confidence).toBe(maxConfidence);

        // If there are ties, the first one in array order should be primary
        const firstMaxIndex = result.findIndex((d) => d.confidence === maxConfidence);
        expect(result[firstMaxIndex].isPrimary).toBe(true);
      }),
      { numRuns: 200 }
    );
  });
});
