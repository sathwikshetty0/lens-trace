import { describe, it, expect } from 'vitest';
import {
  calculateFrameScore,
  selectBestFrame,
  buildFrameResults,
} from './multiFrameAnalysis';
import type { FrameScore } from '../types/index';

describe('calculateFrameScore', () => {
  it('computes averageScore as (vehicleConfidence + ocrConfidence) / 2', () => {
    const score = calculateFrameScore(80, 60, true, true, 0);
    expect(score.averageScore).toBe(70);
    expect(score.frameNumber).toBe(0);
    expect(score.vehicleConfidence).toBe(80);
    expect(score.ocrConfidence).toBe(60);
    expect(score.hasVehicle).toBe(true);
    expect(score.hasPlate).toBe(true);
  });

  it('handles zero confidences', () => {
    const score = calculateFrameScore(0, 0, false, false, 5);
    expect(score.averageScore).toBe(0);
    expect(score.hasVehicle).toBe(false);
    expect(score.hasPlate).toBe(false);
  });

  it('handles max confidences', () => {
    const score = calculateFrameScore(100, 100, true, true, 3);
    expect(score.averageScore).toBe(100);
  });
});

describe('selectBestFrame', () => {
  it('returns null for empty array', () => {
    expect(selectBestFrame([])).toBeNull();
  });

  it('returns null when no frames have both vehicle and plate', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 80, ocrConfidence: 0, averageScore: 40, hasVehicle: true, hasPlate: false },
      { frameNumber: 1, vehicleConfidence: 0, ocrConfidence: 0, averageScore: 0, hasVehicle: false, hasPlate: false },
    ];
    expect(selectBestFrame(scores)).toBeNull();
  });

  it('selects the frame with highest averageScore', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 60, ocrConfidence: 50, averageScore: 55, hasVehicle: true, hasPlate: true },
      { frameNumber: 1, vehicleConfidence: 90, ocrConfidence: 80, averageScore: 85, hasVehicle: true, hasPlate: true },
      { frameNumber: 2, vehicleConfidence: 70, ocrConfidence: 60, averageScore: 65, hasVehicle: true, hasPlate: true },
    ];
    expect(selectBestFrame(scores)).toBe(1);
  });

  it('on tie selects lowest frameNumber', () => {
    const scores: FrameScore[] = [
      { frameNumber: 3, vehicleConfidence: 80, ocrConfidence: 60, averageScore: 70, hasVehicle: true, hasPlate: true },
      { frameNumber: 1, vehicleConfidence: 80, ocrConfidence: 60, averageScore: 70, hasVehicle: true, hasPlate: true },
      { frameNumber: 5, vehicleConfidence: 80, ocrConfidence: 60, averageScore: 70, hasVehicle: true, hasPlate: true },
    ];
    expect(selectBestFrame(scores)).toBe(1);
  });

  it('ignores frames without vehicle even if they have high scores', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 99, ocrConfidence: 99, averageScore: 99, hasVehicle: false, hasPlate: true },
      { frameNumber: 1, vehicleConfidence: 50, ocrConfidence: 50, averageScore: 50, hasVehicle: true, hasPlate: true },
    ];
    expect(selectBestFrame(scores)).toBe(1);
  });

  it('ignores frames without plate even if they have high vehicle confidence', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 99, ocrConfidence: 99, averageScore: 99, hasVehicle: true, hasPlate: false },
      { frameNumber: 1, vehicleConfidence: 50, ocrConfidence: 50, averageScore: 50, hasVehicle: true, hasPlate: true },
    ];
    expect(selectBestFrame(scores)).toBe(1);
  });

  it('handles single qualifying frame', () => {
    const scores: FrameScore[] = [
      { frameNumber: 4, vehicleConfidence: 75, ocrConfidence: 85, averageScore: 80, hasVehicle: true, hasPlate: true },
    ];
    expect(selectBestFrame(scores)).toBe(4);
  });
});

describe('buildFrameResults', () => {
  it('marks the best frame with isBestFrame = true', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 60, ocrConfidence: 50, averageScore: 55, hasVehicle: true, hasPlate: true },
      { frameNumber: 1, vehicleConfidence: 90, ocrConfidence: 80, averageScore: 85, hasVehicle: true, hasPlate: true },
    ];
    const results = buildFrameResults(scores, 1);

    expect(results[0].isBestFrame).toBe(false);
    expect(results[1].isBestFrame).toBe(true);
  });

  it('sets isBestFrame = false for all when bestFrameNumber is null', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 60, ocrConfidence: 0, averageScore: 30, hasVehicle: true, hasPlate: false },
    ];
    const results = buildFrameResults(scores, null);
    expect(results[0].isBestFrame).toBe(false);
  });

  it('maps vehicleDetected and plateRead correctly', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 80, ocrConfidence: 70, averageScore: 75, hasVehicle: true, hasPlate: true },
      { frameNumber: 1, vehicleConfidence: 0, ocrConfidence: 0, averageScore: 0, hasVehicle: false, hasPlate: false },
      { frameNumber: 2, vehicleConfidence: 60, ocrConfidence: 0, averageScore: 30, hasVehicle: true, hasPlate: false },
    ];
    const results = buildFrameResults(scores, 0);

    expect(results[0].vehicleDetected).toBe(true);
    expect(results[0].plateRead).not.toBeNull();
    expect(results[0].confidence).toBe(75);

    expect(results[1].vehicleDetected).toBe(false);
    expect(results[1].plateRead).toBeNull();

    expect(results[2].vehicleDetected).toBe(true);
    expect(results[2].plateRead).toBeNull();
  });

  it('returns correct number of results matching input length', () => {
    const scores: FrameScore[] = [
      { frameNumber: 0, vehicleConfidence: 50, ocrConfidence: 50, averageScore: 50, hasVehicle: true, hasPlate: true },
      { frameNumber: 1, vehicleConfidence: 50, ocrConfidence: 50, averageScore: 50, hasVehicle: true, hasPlate: true },
      { frameNumber: 2, vehicleConfidence: 50, ocrConfidence: 50, averageScore: 50, hasVehicle: true, hasPlate: true },
    ];
    const results = buildFrameResults(scores, 0);
    expect(results).toHaveLength(3);
  });
});
