import { describe, it, expect } from 'vitest';
import { filterAndRankDetections } from './vehicleDetectionUtils';

describe('filterAndRankDetections', () => {
  it('filters out non-vehicle classes', () => {
    const raw = [
      { class: 'person', score: 0.95, bbox: [0, 0, 100, 200] as [number, number, number, number] },
      { class: 'car', score: 0.80, bbox: [10, 20, 150, 100] as [number, number, number, number] },
      { class: 'dog', score: 0.70, bbox: [50, 50, 80, 60] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result).toHaveLength(1);
    expect(result[0].class).toBe('car');
  });

  it('filters out detections below confidence threshold (score * 100 < 50)', () => {
    const raw = [
      { class: 'car', score: 0.49, bbox: [0, 0, 100, 100] as [number, number, number, number] },
      { class: 'truck', score: 0.50, bbox: [10, 10, 200, 150] as [number, number, number, number] },
      { class: 'bus', score: 0.30, bbox: [20, 20, 300, 200] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result).toHaveLength(1);
    expect(result[0].class).toBe('truck');
    expect(result[0].confidence).toBe(50);
  });

  it('converts bbox array to BoundingBox object', () => {
    const raw = [
      { class: 'motorcycle', score: 0.75, bbox: [15, 25, 120, 80] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result[0].bbox).toEqual({ x: 15, y: 25, width: 120, height: 80 });
  });

  it('converts score to confidence percentage', () => {
    const raw = [
      { class: 'car', score: 0.87, bbox: [0, 0, 100, 100] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result[0].confidence).toBeCloseTo(87);
  });

  it('marks highest confidence detection as isPrimary', () => {
    const raw = [
      { class: 'car', score: 0.70, bbox: [0, 0, 100, 100] as [number, number, number, number] },
      { class: 'truck', score: 0.90, bbox: [10, 10, 200, 150] as [number, number, number, number] },
      { class: 'bus', score: 0.80, bbox: [20, 20, 300, 200] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result).toHaveLength(3);
    expect(result[0].isPrimary).toBe(false);
    expect(result[1].isPrimary).toBe(true);
    expect(result[2].isPrimary).toBe(false);
  });

  it('marks first detection as isPrimary on confidence tie', () => {
    const raw = [
      { class: 'car', score: 0.85, bbox: [0, 0, 100, 100] as [number, number, number, number] },
      { class: 'truck', score: 0.85, bbox: [10, 10, 200, 150] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result[0].isPrimary).toBe(true);
    expect(result[1].isPrimary).toBe(false);
  });

  it('returns empty array when no detections match', () => {
    const raw = [
      { class: 'person', score: 0.95, bbox: [0, 0, 100, 200] as [number, number, number, number] },
      { class: 'car', score: 0.20, bbox: [10, 10, 50, 50] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result).toHaveLength(0);
  });

  it('returns empty array for empty input', () => {
    const result = filterAndRankDetections([]);
    expect(result).toHaveLength(0);
  });

  it('accepts all valid vehicle classes', () => {
    const raw = [
      { class: 'car', score: 0.60, bbox: [0, 0, 100, 100] as [number, number, number, number] },
      { class: 'motorcycle', score: 0.70, bbox: [10, 10, 80, 60] as [number, number, number, number] },
      { class: 'truck', score: 0.80, bbox: [20, 20, 200, 150] as [number, number, number, number] },
      { class: 'bus', score: 0.90, bbox: [30, 30, 300, 200] as [number, number, number, number] },
    ];

    const result = filterAndRankDetections(raw);

    expect(result).toHaveLength(4);
    expect(result.map((d) => d.class)).toEqual(['car', 'motorcycle', 'truck', 'bus']);
  });
});
