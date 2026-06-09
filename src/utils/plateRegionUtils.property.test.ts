import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { expandSmallRegion } from './plateRegionUtils';
import type { BoundingBox } from '../types/index';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 6: Small Plate Region Expansion
 *
 * For any plate region with width < 20px or height < 10px, the region SHALL be
 * expanded by 20% in each direction. The expanded region SHALL not exceed the
 * original image bounds.
 *
 * Validates: Requirements 4.3
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 6: Small Plate Region Expansion', () => {
  it('expanded region stays within image bounds and never shrinks (small width)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 4000 }),  // imageWidth
        fc.integer({ min: 50, max: 4000 }),  // imageHeight
        fc.integer({ min: 1, max: 19 }),     // region width (small, < MIN_PLATE_WIDTH)
        fc.integer({ min: 10, max: 500 }),   // region height (normal, >= MIN_PLATE_HEIGHT)
        fc.double({ min: 0, max: 1, noNaN: true }), // x position factor
        fc.double({ min: 0, max: 1, noNaN: true }), // y position factor
        (imageWidth, imageHeight, regionWidth, regionHeight, xFactor, yFactor) => {
          const safeRegionHeight = Math.min(regionHeight, imageHeight);
          const maxX = imageWidth - regionWidth;
          const maxY = imageHeight - safeRegionHeight;
          if (maxX < 0 || maxY < 0) return;

          const regionX = Math.floor(xFactor * maxX);
          const regionY = Math.floor(yFactor * maxY);

          const region: BoundingBox = {
            x: regionX,
            y: regionY,
            width: regionWidth,
            height: safeRegionHeight,
          };

          const expanded = expandSmallRegion(region, imageWidth, imageHeight);

          // Expanded region stays within image bounds
          expect(expanded.x).toBeGreaterThanOrEqual(0);
          expect(expanded.y).toBeGreaterThanOrEqual(0);
          expect(expanded.x + expanded.width).toBeLessThanOrEqual(imageWidth);
          expect(expanded.y + expanded.height).toBeLessThanOrEqual(imageHeight);

          // Expansion never shrinks dimensions
          expect(expanded.width).toBeGreaterThanOrEqual(region.width);
          expect(expanded.height).toBeGreaterThanOrEqual(region.height);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('expanded region stays within image bounds and never shrinks (small height)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 4000 }),  // imageWidth
        fc.integer({ min: 50, max: 4000 }),  // imageHeight
        fc.integer({ min: 20, max: 500 }),   // region width (normal, >= MIN_PLATE_WIDTH)
        fc.integer({ min: 1, max: 9 }),      // region height (small, < MIN_PLATE_HEIGHT)
        fc.double({ min: 0, max: 1, noNaN: true }), // x position factor
        fc.double({ min: 0, max: 1, noNaN: true }), // y position factor
        (imageWidth, imageHeight, regionWidth, regionHeight, xFactor, yFactor) => {
          const safeRegionWidth = Math.min(regionWidth, imageWidth);
          const maxX = imageWidth - safeRegionWidth;
          const maxY = imageHeight - regionHeight;
          if (maxX < 0 || maxY < 0) return;

          const regionX = Math.floor(xFactor * maxX);
          const regionY = Math.floor(yFactor * maxY);

          const region: BoundingBox = {
            x: regionX,
            y: regionY,
            width: safeRegionWidth,
            height: regionHeight,
          };

          const expanded = expandSmallRegion(region, imageWidth, imageHeight);

          // Expanded region stays within image bounds
          expect(expanded.x).toBeGreaterThanOrEqual(0);
          expect(expanded.y).toBeGreaterThanOrEqual(0);
          expect(expanded.x + expanded.width).toBeLessThanOrEqual(imageWidth);
          expect(expanded.y + expanded.height).toBeLessThanOrEqual(imageHeight);

          // Expansion never shrinks dimensions
          expect(expanded.width).toBeGreaterThanOrEqual(region.width);
          expect(expanded.height).toBeGreaterThanOrEqual(region.height);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('expanded region stays within image bounds with deterministic positions', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 4000 }),  // imageWidth
        fc.integer({ min: 50, max: 4000 }),  // imageHeight
        fc.integer({ min: 1, max: 19 }),     // region width (small)
        fc.integer({ min: 1, max: 9 }),      // region height (small)
        fc.double({ min: 0, max: 1, noNaN: true }), // x position factor
        fc.double({ min: 0, max: 1, noNaN: true }), // y position factor
        (imageWidth, imageHeight, regionWidth, regionHeight, xFactor, yFactor) => {
          // Use factors to deterministically place region within image
          const maxX = imageWidth - regionWidth;
          const maxY = imageHeight - regionHeight;
          if (maxX < 0 || maxY < 0) return;

          const regionX = Math.floor(xFactor * maxX);
          const regionY = Math.floor(yFactor * maxY);

          const region: BoundingBox = {
            x: regionX,
            y: regionY,
            width: regionWidth,
            height: regionHeight,
          };

          const expanded = expandSmallRegion(region, imageWidth, imageHeight);

          // Expanded region stays within image bounds
          expect(expanded.x).toBeGreaterThanOrEqual(0);
          expect(expanded.y).toBeGreaterThanOrEqual(0);
          expect(expanded.x + expanded.width).toBeLessThanOrEqual(imageWidth);
          expect(expanded.y + expanded.height).toBeLessThanOrEqual(imageHeight);

          // Expansion never shrinks dimensions
          expect(expanded.width).toBeGreaterThanOrEqual(region.width);
          expect(expanded.height).toBeGreaterThanOrEqual(region.height);

          // Verify expansion actually happened (20% in each direction)
          expect(expanded.width).toBeGreaterThan(region.width);
          expect(expanded.height).toBeGreaterThan(region.height);
        }
      ),
      { numRuns: 100 }
    );
  });
});
