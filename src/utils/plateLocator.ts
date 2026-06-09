/**
 * Plate Locator — finds the actual number plate rectangle within a broader crop region
 * using edge detection and contour analysis on the canvas.
 *
 * The strategy:
 * 1. Convert to grayscale
 * 2. Apply Sobel edge detection
 * 3. Find horizontal dense edge regions (plates have lots of horizontal edges from text)
 * 4. Look for rectangular contours with plate-like aspect ratio (2:1 to 5:1 width:height)
 * 5. Return the best candidate region
 */

import type { BoundingBox } from '../types/index';

/**
 * Attempts to locate the number plate within a canvas image using edge-based analysis.
 * Returns a tighter bounding box around the plate, or null if no plate-like region found.
 */
export function locatePlateInCanvas(canvas: HTMLCanvasElement): BoundingBox | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const width = canvas.width;
  const height = canvas.height;
  if (width < 10 || height < 5) return null;

  const imageData = ctx.getImageData(0, 0, width, height);
  const gray = toGrayscaleArray(imageData);

  // Apply Sobel edge detection (horizontal edges are most useful for plates)
  const edges = sobelEdges(gray, width, height);

  // Use horizontal projection to find the row band with most edges (plate text creates dense edges)
  const rowDensity = computeRowEdgeDensity(edges, width, height);

  // Find the densest horizontal band (likely contains the plate)
  const band = findDensestBand(rowDensity, height, Math.max(10, Math.round(height * 0.15)));
  if (!band) return null;

  // Within that band, find the column range with edges (plate horizontal extent)
  const colDensity = computeColEdgeDensityInBand(edges, width, band.start, band.end);
  const colRange = findColumnRange(colDensity, width);
  if (!colRange) return null;

  // Validate aspect ratio (plates are typically 2:1 to 6:1)
  const plateWidth = colRange.end - colRange.start;
  const plateHeight = band.end - band.start;
  const aspectRatio = plateWidth / plateHeight;

  if (aspectRatio < 1.5 || aspectRatio > 8) {
    // Doesn't look like a plate, return null to fall back to full region
    return null;
  }

  // Add small padding (5%)
  const padX = Math.round(plateWidth * 0.05);
  const padY = Math.round(plateHeight * 0.1);

  return {
    x: Math.max(0, colRange.start - padX),
    y: Math.max(0, band.start - padY),
    width: Math.min(width - Math.max(0, colRange.start - padX), plateWidth + padX * 2),
    height: Math.min(height - Math.max(0, band.start - padY), plateHeight + padY * 2),
  };
}

function toGrayscaleArray(imageData: ImageData): Uint8Array {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const idx = i * 4;
    gray[i] = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }
  return gray;
}

function sobelEdges(gray: Uint8Array, width: number, height: number): Uint8Array {
  const edges = new Uint8Array(width * height);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      // Sobel horizontal kernel (detects vertical edges — useful for character boundaries)
      const gx =
        -gray[(y - 1) * width + (x - 1)] + gray[(y - 1) * width + (x + 1)]
        - 2 * gray[y * width + (x - 1)] + 2 * gray[y * width + (x + 1)]
        - gray[(y + 1) * width + (x - 1)] + gray[(y + 1) * width + (x + 1)];

      // Sobel vertical kernel (detects horizontal edges — plate borders)
      const gy =
        -gray[(y - 1) * width + (x - 1)] - 2 * gray[(y - 1) * width + x] - gray[(y - 1) * width + (x + 1)]
        + gray[(y + 1) * width + (x - 1)] + 2 * gray[(y + 1) * width + x] + gray[(y + 1) * width + (x + 1)];

      const magnitude = Math.min(255, Math.sqrt(gx * gx + gy * gy));
      edges[y * width + x] = magnitude > 30 ? 255 : 0; // threshold edges
    }
  }

  return edges;
}

function computeRowEdgeDensity(edges: Uint8Array, width: number, height: number): number[] {
  const density = new Array(height).fill(0);
  for (let y = 0; y < height; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) {
      if (edges[y * width + x] > 0) count++;
    }
    density[y] = count / width; // normalize to 0-1
  }
  return density;
}

function findDensestBand(rowDensity: number[], height: number, bandHeight: number): { start: number; end: number } | null {
  if (height < bandHeight) return { start: 0, end: height };

  let maxSum = 0;
  let bestStart = 0;

  // Sliding window to find densest band
  let currentSum = 0;
  for (let i = 0; i < bandHeight; i++) {
    currentSum += rowDensity[i];
  }
  maxSum = currentSum;

  for (let i = 1; i <= height - bandHeight; i++) {
    currentSum -= rowDensity[i - 1];
    currentSum += rowDensity[i + bandHeight - 1];
    if (currentSum > maxSum) {
      maxSum = currentSum;
      bestStart = i;
    }
  }

  // Check if the band has meaningful edge density
  const avgDensity = maxSum / bandHeight;
  if (avgDensity < 0.05) return null; // too few edges, no plate here

  return { start: bestStart, end: bestStart + bandHeight };
}

function computeColEdgeDensityInBand(edges: Uint8Array, width: number, bandStart: number, bandEnd: number): number[] {
  const density = new Array(width).fill(0);
  const bandHeight = bandEnd - bandStart;

  for (let x = 0; x < width; x++) {
    let count = 0;
    for (let y = bandStart; y < bandEnd; y++) {
      if (edges[y * width + x] > 0) count++;
    }
    density[x] = count / bandHeight;
  }
  return density;
}

function findColumnRange(colDensity: number[], width: number): { start: number; end: number } | null {
  // Find the first and last columns with significant edge density
  const threshold = 0.03;
  let start = -1;
  let end = -1;

  for (let x = 0; x < width; x++) {
    if (colDensity[x] > threshold) {
      if (start === -1) start = x;
      end = x;
    }
  }

  if (start === -1 || end === -1 || end - start < 10) return null;

  return { start, end };
}
