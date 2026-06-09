import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { selectBestFrame } from './multiFrameAnalysis';
import type { FrameScore } from '../types/index';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 11: Best Frame Selection
 * Validates: Requirements 8.4, 8.5, 3.7
 */
describe('Property 11: Best Frame Selection', () => {
  /**
   * Generator: produces an array of FrameScore objects with unique frame numbers.
   * Ensures at least one qualifying frame (hasVehicle && hasPlate both true).
   */
  const frameScoreArb = (frameNumber: number): fc.Arbitrary<FrameScore> =>
    fc.record({
      frameNumber: fc.constant(frameNumber),
      vehicleConfidence: fc.float({ min: 0, max: 100, noNaN: true }),
      ocrConfidence: fc.float({ min: 0, max: 100, noNaN: true }),
      hasVehicle: fc.boolean(),
      hasPlate: fc.boolean(),
    }).map((r) => ({
      ...r,
      averageScore: (r.vehicleConfidence + r.ocrConfidence) / 2,
    }));

  const qualifyingFrameScoreArb = (frameNumber: number): fc.Arbitrary<FrameScore> =>
    fc.record({
      frameNumber: fc.constant(frameNumber),
      vehicleConfidence: fc.float({ min: 0, max: 100, noNaN: true }),
      ocrConfidence: fc.float({ min: 0, max: 100, noNaN: true }),
    }).map((r) => ({
      ...r,
      hasVehicle: true,
      hasPlate: true,
      averageScore: (r.vehicleConfidence + r.ocrConfidence) / 2,
    }));

  /**
   * Generator: array of frame scores with at least one qualifying frame.
   * Each frame has a unique frame number.
   */
  const frameScoresWithQualifyingArb: fc.Arbitrary<FrameScore[]> = fc
    .integer({ min: 1, max: 20 })
    .chain((size) => {
      // Generate unique frame numbers
      return fc
        .uniqueArray(fc.integer({ min: 0, max: 1000 }), { minLength: size, maxLength: size })
        .chain((frameNumbers) => {
          // Pick a random index to guarantee at least one qualifying frame
          return fc.integer({ min: 0, max: frameNumbers.length - 1 }).chain((qualifyingIdx) => {
            const arbs = frameNumbers.map((fn, idx) =>
              idx === qualifyingIdx ? qualifyingFrameScoreArb(fn) : frameScoreArb(fn)
            );
            return fc.tuple(...(arbs as [fc.Arbitrary<FrameScore>, ...fc.Arbitrary<FrameScore>[]]));
          });
        });
    })
    .map((tuple) => [...tuple]);

  /**
   * Generator: array of frame scores with NO qualifying frames
   * (all frames have either hasVehicle=false or hasPlate=false).
   */
  const nonQualifyingFrameScoreArb = (frameNumber: number): fc.Arbitrary<FrameScore> =>
    fc
      .record({
        frameNumber: fc.constant(frameNumber),
        vehicleConfidence: fc.float({ min: 0, max: 100, noNaN: true }),
        ocrConfidence: fc.float({ min: 0, max: 100, noNaN: true }),
        hasVehicle: fc.boolean(),
        hasPlate: fc.boolean(),
      })
      .filter((r) => !(r.hasVehicle && r.hasPlate))
      .map((r) => ({
        ...r,
        averageScore: (r.vehicleConfidence + r.ocrConfidence) / 2,
      }));

  const noQualifyingFramesArb: fc.Arbitrary<FrameScore[]> = fc
    .integer({ min: 1, max: 20 })
    .chain((size) =>
      fc
        .uniqueArray(fc.integer({ min: 0, max: 1000 }), { minLength: size, maxLength: size })
        .chain((frameNumbers) => {
          const arbs = frameNumbers.map((fn) => nonQualifyingFrameScoreArb(fn));
          return fc.tuple(...(arbs as [fc.Arbitrary<FrameScore>, ...fc.Arbitrary<FrameScore>[]]));
        })
    )
    .map((tuple) => [...tuple]);

  it('selects the frame with the highest averageScore among qualifying frames', () => {
    /**
     * **Validates: Requirements 8.4, 8.5**
     *
     * For any non-empty array of frame results where at least one frame has both
     * a vehicle and plate detected, the selected best frame SHALL be the one with
     * the highest average of (vehicleConfidence + ocrConfidence) / 2, considering
     * only frames where both hasVehicle and hasPlate are true.
     */
    fc.assert(
      fc.property(frameScoresWithQualifyingArb, (scores) => {
        const result = selectBestFrame(scores);

        // Filter qualifying frames
        const qualifying = scores.filter((s) => s.hasVehicle && s.hasPlate);
        expect(qualifying.length).toBeGreaterThan(0);

        // Find the maximum averageScore among qualifying frames
        const maxScore = Math.max(...qualifying.map((s) => s.averageScore));

        // The selected frame must be one of the qualifying frames
        const selectedFrame = scores.find((s) => s.frameNumber === result);
        expect(selectedFrame).toBeDefined();
        expect(selectedFrame!.hasVehicle).toBe(true);
        expect(selectedFrame!.hasPlate).toBe(true);

        // The selected frame must have the maximum average score
        expect(selectedFrame!.averageScore).toBe(maxScore);
      }),
      { numRuns: 100 }
    );
  });

  it('breaks ties by selecting the lowest frame number', () => {
    /**
     * **Validates: Requirements 8.5, 3.7**
     *
     * In case of a tie (multiple qualifying frames with the same highest
     * averageScore), the frame with the lowest frame number SHALL be selected.
     */
    fc.assert(
      fc.property(
        fc
          .integer({ min: 2, max: 10 })
          .chain((size) =>
            fc
              .uniqueArray(fc.integer({ min: 0, max: 1000 }), {
                minLength: size,
                maxLength: size,
              })
              .chain((frameNumbers) =>
                fc.float({ min: 0, max: 100, noNaN: true }).chain((vehicleConf) =>
                  fc.float({ min: 0, max: 100, noNaN: true }).map((ocrConf) =>
                    // All frames are qualifying and have the same scores (tie scenario)
                    frameNumbers.map((fn) => ({
                      frameNumber: fn,
                      vehicleConfidence: vehicleConf,
                      ocrConfidence: ocrConf,
                      averageScore: (vehicleConf + ocrConf) / 2,
                      hasVehicle: true,
                      hasPlate: true,
                    }))
                  )
                )
              )
          ),
        (scores) => {
          const result = selectBestFrame(scores);

          // All frames have the same score, so the lowest frame number should win
          const lowestFrameNumber = Math.min(...scores.map((s) => s.frameNumber));
          expect(result).toBe(lowestFrameNumber);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('returns null when no qualifying frames exist', () => {
    /**
     * **Validates: Requirements 8.4**
     *
     * When no frames have both hasVehicle and hasPlate true, selectBestFrame
     * returns null.
     */
    fc.assert(
      fc.property(noQualifyingFramesArb, (scores) => {
        const result = selectBestFrame(scores);
        expect(result).toBeNull();
      }),
      { numRuns: 100 }
    );
  });
});
