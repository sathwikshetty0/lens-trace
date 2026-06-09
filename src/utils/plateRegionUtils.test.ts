import { describe, it, expect } from 'vitest';
import {
  calculatePlateRegion,
  expandSmallRegion,
  clampToImageBounds,
} from './plateRegionUtils';
import type { BoundingBox } from '../types/index';

describe('calculatePlateRegion', () => {
  const imageWidth = 800;
  const imageHeight = 600;

  it('computes bottom 30% × center 60% for car', () => {
    const bbox: BoundingBox = { x: 100, y: 100, width: 200, height: 300 };
    const result = calculatePlateRegion(bbox, 'car', imageWidth, imageHeight);

    // Bottom 30%: y = 100 + 300 * 0.70 = 310, height = 300 * 0.30 = 90
    // Center 60%: x = 100 + 200 * 0.20 = 140, width = 200 * 0.60 = 120
    expect(result.y).toBeCloseTo(310);
    expect(result.height).toBeCloseTo(90);
    expect(result.x).toBeCloseTo(140);
    expect(result.width).toBeCloseTo(120);
  });

  it('computes bottom 30% × center 60% for truck', () => {
    const bbox: BoundingBox = { x: 50, y: 50, width: 400, height: 200 };
    const result = calculatePlateRegion(bbox, 'truck', imageWidth, imageHeight);

    expect(result.y).toBeCloseTo(50 + 200 * 0.70);
    expect(result.height).toBeCloseTo(200 * 0.30);
    expect(result.x).toBeCloseTo(50 + 400 * 0.20);
    expect(result.width).toBeCloseTo(400 * 0.60);
  });

  it('computes bottom 30% × center 60% for bus', () => {
    const bbox: BoundingBox = { x: 0, y: 0, width: 600, height: 400 };
    const result = calculatePlateRegion(bbox, 'bus', imageWidth, imageHeight);

    expect(result.y).toBeCloseTo(400 * 0.70);
    expect(result.height).toBeCloseTo(400 * 0.30);
    expect(result.x).toBeCloseTo(600 * 0.20);
    expect(result.width).toBeCloseTo(600 * 0.60);
  });

  it('computes bottom 40% × center 70% for motorcycle', () => {
    const bbox: BoundingBox = { x: 200, y: 150, width: 100, height: 250 };
    const result = calculatePlateRegion(bbox, 'motorcycle', imageWidth, imageHeight);

    // Bottom 40%: y = 150 + 250 * 0.60 = 300, height = 250 * 0.40 = 100
    // Center 70%: x = 200 + 100 * 0.15 = 215, width = 100 * 0.70 = 70
    expect(result.y).toBeCloseTo(300);
    expect(result.height).toBeCloseTo(100);
    expect(result.x).toBeCloseTo(215);
    expect(result.width).toBeCloseTo(70);
  });

  it('clamps to image bounds when bbox extends beyond image', () => {
    const bbox: BoundingBox = { x: 700, y: 500, width: 200, height: 200 };
    const result = calculatePlateRegion(bbox, 'car', imageWidth, imageHeight);

    // Region should be clamped to [0, 800] × [0, 600]
    expect(result.x).toBeGreaterThanOrEqual(0);
    expect(result.y).toBeGreaterThanOrEqual(0);
    expect(result.x + result.width).toBeLessThanOrEqual(imageWidth);
    expect(result.y + result.height).toBeLessThanOrEqual(imageHeight);
  });
});

describe('expandSmallRegion', () => {
  const imageWidth = 800;
  const imageHeight = 600;

  it('does not expand when region is large enough', () => {
    const region: BoundingBox = { x: 100, y: 100, width: 50, height: 30 };
    const result = expandSmallRegion(region, imageWidth, imageHeight);
    expect(result).toEqual(region);
  });

  it('expands when width < 20px', () => {
    const region: BoundingBox = { x: 100, y: 100, width: 15, height: 30 };
    const result = expandSmallRegion(region, imageWidth, imageHeight);

    // Expand by 20% of width in each direction
    const expandX = 15 * 0.20;
    expect(result.x).toBeCloseTo(100 - expandX);
    expect(result.width).toBeCloseTo(15 + expandX * 2);
  });

  it('expands when height < 10px', () => {
    const region: BoundingBox = { x: 100, y: 100, width: 50, height: 8 };
    const result = expandSmallRegion(region, imageWidth, imageHeight);

    const expandY = 8 * 0.20;
    expect(result.y).toBeCloseTo(100 - expandY);
    expect(result.height).toBeCloseTo(8 + expandY * 2);
  });

  it('clamps expanded region to image bounds', () => {
    const region: BoundingBox = { x: 2, y: 2, width: 10, height: 5 };
    const result = expandSmallRegion(region, imageWidth, imageHeight);

    expect(result.x).toBeGreaterThanOrEqual(0);
    expect(result.y).toBeGreaterThanOrEqual(0);
    expect(result.x + result.width).toBeLessThanOrEqual(imageWidth);
    expect(result.y + result.height).toBeLessThanOrEqual(imageHeight);
  });

  it('clamps when expansion would exceed right/bottom edge', () => {
    const region: BoundingBox = { x: 795, y: 596, width: 10, height: 5 };
    const result = expandSmallRegion(region, imageWidth, imageHeight);

    expect(result.x + result.width).toBeLessThanOrEqual(imageWidth);
    expect(result.y + result.height).toBeLessThanOrEqual(imageHeight);
  });
});

describe('clampToImageBounds', () => {
  it('does not modify a region already within bounds', () => {
    const region: BoundingBox = { x: 10, y: 10, width: 100, height: 100 };
    const result = clampToImageBounds(region, 800, 600);
    expect(result).toEqual(region);
  });

  it('clamps negative x to 0', () => {
    const region: BoundingBox = { x: -10, y: 10, width: 100, height: 100 };
    const result = clampToImageBounds(region, 800, 600);
    expect(result.x).toBe(0);
  });

  it('clamps negative y to 0', () => {
    const region: BoundingBox = { x: 10, y: -5, width: 100, height: 100 };
    const result = clampToImageBounds(region, 800, 600);
    expect(result.y).toBe(0);
  });

  it('clamps width when region exceeds right edge', () => {
    const region: BoundingBox = { x: 750, y: 10, width: 100, height: 100 };
    const result = clampToImageBounds(region, 800, 600);
    expect(result.x + result.width).toBe(800);
    expect(result.width).toBe(50);
  });

  it('clamps height when region exceeds bottom edge', () => {
    const region: BoundingBox = { x: 10, y: 550, width: 100, height: 100 };
    const result = clampToImageBounds(region, 800, 600);
    expect(result.y + result.height).toBe(600);
    expect(result.height).toBe(50);
  });
});
