import type { PlateRegion, EnhancedImage } from '../types/index';
import { MIN_OCR_WIDTH, MIN_OCR_HEIGHT, UPSCALE_FACTORS } from '../types/index';

/**
 * Calculates the minimum upscale factor from [2, 3, 4] such that
 * width * factor >= MIN_OCR_WIDTH AND height * factor >= MIN_OCR_HEIGHT.
 * Returns null if no upscaling is needed (dimensions already meet minimums).
 */
export function calculateUpscaleFactor(width: number, height: number): number | null {
  if (width >= MIN_OCR_WIDTH && height >= MIN_OCR_HEIGHT) {
    return null;
  }

  for (const factor of UPSCALE_FACTORS) {
    if (width * factor >= MIN_OCR_WIDTH && height * factor >= MIN_OCR_HEIGHT) {
      return factor;
    }
  }

  // If no factor in [2, 3, 4] satisfies both, use the largest available
  return UPSCALE_FACTORS[UPSCALE_FACTORS.length - 1];
}

/**
 * Applies contrast enhancement to image data using a linear contrast formula.
 * Each channel value is adjusted: newValue = factor * (value - 128) + 128
 */
export function applyContrast(imageData: ImageData, factor: number = 1.5): ImageData {
  const data = imageData.data;
  const result = new ImageData(
    new Uint8ClampedArray(data),
    imageData.width,
    imageData.height
  );
  const pixels = result.data;

  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = Math.round(factor * (pixels[i] - 128) + 128);       // R
    pixels[i + 1] = Math.round(factor * (pixels[i + 1] - 128) + 128); // G
    pixels[i + 2] = Math.round(factor * (pixels[i + 2] - 128) + 128); // B
    // Alpha channel (i+3) remains unchanged
  }

  return result;
}

/**
 * Applies a 3×3 sharpening convolution kernel to the image data.
 * Kernel:
 *   [ 0, -1,  0]
 *   [-1,  5, -1]
 *   [ 0, -1,  0]
 */
export function applySharpness(imageData: ImageData): ImageData {
  const { width, height, data: src } = imageData;
  const result = new ImageData(
    new Uint8ClampedArray(src.length),
    width,
    height
  );
  const dst = result.data;

  // Sharpening kernel
  const kernel = [
    0, -1, 0,
    -1, 5, -1,
    0, -1, 0,
  ];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;

      // Edge pixels: copy directly
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
        dst[idx] = src[idx];
        dst[idx + 1] = src[idx + 1];
        dst[idx + 2] = src[idx + 2];
        dst[idx + 3] = src[idx + 3];
        continue;
      }

      // Apply convolution for R, G, B channels
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const neighborIdx = ((y + ky) * width + (x + kx)) * 4 + c;
            const kernelIdx = (ky + 1) * 3 + (kx + 1);
            sum += src[neighborIdx] * kernel[kernelIdx];
          }
        }
        dst[idx + c] = Math.min(255, Math.max(0, Math.round(sum)));
      }

      // Preserve alpha
      dst[idx + 3] = src[idx + 3];
    }
  }

  return result;
}

/**
 * Converts image data to grayscale using the luminance formula:
 * gray = 0.299 * R + 0.587 * G + 0.114 * B
 */
export function applyGrayscale(imageData: ImageData): ImageData {
  const data = imageData.data;
  const result = new ImageData(
    new Uint8ClampedArray(data),
    imageData.width,
    imageData.height
  );
  const pixels = result.data;

  for (let i = 0; i < pixels.length; i += 4) {
    const gray = Math.round(
      0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
    );
    pixels[i] = gray;
    pixels[i + 1] = gray;
    pixels[i + 2] = gray;
    // Alpha remains unchanged
  }

  return result;
}

/**
 * Applies binary threshold to image data. Pixels with value >= threshold
 * become white (255), and pixels below become black (0).
 * Expects grayscale input (R=G=B).
 */
export function applyThreshold(imageData: ImageData, threshold: number = 128): ImageData {
  const data = imageData.data;
  const result = new ImageData(
    new Uint8ClampedArray(data),
    imageData.width,
    imageData.height
  );
  const pixels = result.data;

  for (let i = 0; i < pixels.length; i += 4) {
    // Use the red channel as the grayscale value
    const value = pixels[i] >= threshold ? 255 : 0;
    pixels[i] = value;
    pixels[i + 1] = value;
    pixels[i + 2] = value;
    // Alpha remains unchanged
  }

  return result;
}

/**
 * Computes Otsu's threshold value for a grayscale image.
 * This finds the optimal threshold that minimizes intra-class variance.
 */
function computeOtsuThreshold(imageData: ImageData): number {
  const pixels = imageData.data;
  const histogram = new Array(256).fill(0);

  // Build histogram from red channel (grayscale, so R=G=B)
  for (let i = 0; i < pixels.length; i += 4) {
    histogram[pixels[i]]++;
  }

  const totalPixels = pixels.length / 4;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    sum += i * histogram[i];
  }

  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let threshold = 128;

  for (let i = 0; i < 256; i++) {
    wB += histogram[i];
    if (wB === 0) continue;

    const wF = totalPixels - wB;
    if (wF === 0) break;

    sumB += i * histogram[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);

    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = i;
    }
  }

  return threshold;
}

/**
 * Orchestrates the full image enhancement pipeline in order:
 * contrast → upscale → grayscale → adaptive threshold (Otsu's method)
 *
 * Sharpening is skipped because it amplifies noise and hurts OCR accuracy.
 * Uses Otsu's method for threshold instead of fixed 128.
 *
 * Returns the EnhancedImage with both the original (pre-enhancement) canvas
 * and the final enhanced canvas, or null if input has zero dimensions.
 */
export function enhancePlateImage(canvas: HTMLCanvasElement): EnhancedImage | null {
  const width = canvas.width;
  const height = canvas.height;

  // Handle zero-dimension input
  if (width === 0 || height === 0) {
    return null;
  }

  // Retain original canvas for before/after comparison
  const originalCanvas = document.createElement('canvas');
  originalCanvas.width = width;
  originalCanvas.height = height;
  const origCtx = originalCanvas.getContext('2d');
  if (!origCtx) return null;
  origCtx.drawImage(canvas, 0, 0);

  // Get source image data
  const srcCtx = canvas.getContext('2d');
  if (!srcCtx) return null;
  let imageData = srcCtx.getImageData(0, 0, width, height);

  // Stage 1: Mild contrast enhancement (1.3x instead of 1.5x to avoid blowing out text)
  imageData = applyContrast(imageData, 1.3);

  // Stage 2: Upscale if needed (skip sharpness — it amplifies noise for OCR)
  let currentWidth = width;
  let currentHeight = height;
  const factor = calculateUpscaleFactor(width, height);

  if (factor !== null) {
    currentWidth = width * factor;
    currentHeight = height * factor;

    // Create a temporary canvas with the contrast result
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return null;
    tempCtx.putImageData(imageData, 0, 0);

    // Create upscaled canvas using bicubic interpolation
    const upscaledCanvas = document.createElement('canvas');
    upscaledCanvas.width = currentWidth;
    upscaledCanvas.height = currentHeight;
    const upCtx = upscaledCanvas.getContext('2d');
    if (!upCtx) return null;
    upCtx.imageSmoothingEnabled = true;
    upCtx.imageSmoothingQuality = 'high';
    upCtx.drawImage(tempCanvas, 0, 0, currentWidth, currentHeight);

    // Get updated image data from upscaled canvas
    imageData = upCtx.getImageData(0, 0, currentWidth, currentHeight);
  }

  // Stage 3: Grayscale conversion
  imageData = applyGrayscale(imageData);

  // Stage 4: Adaptive threshold using Otsu's method (much better than fixed 128)
  const otsuThreshold = computeOtsuThreshold(imageData);
  imageData = applyThreshold(imageData, otsuThreshold);

  // Create the final enhanced canvas
  const enhancedCanvas = document.createElement('canvas');
  enhancedCanvas.width = currentWidth;
  enhancedCanvas.height = currentHeight;
  const enhCtx = enhancedCanvas.getContext('2d');
  if (!enhCtx) return null;
  enhCtx.putImageData(imageData, 0, 0);

  return {
    originalCanvas,
    enhancedCanvas,
    width: currentWidth,
    height: currentHeight,
  };
}

/**
 * Processes a PlateRegion through the enhancement pipeline.
 * Returns EnhancedImage or null on error.
 */
export function enhancePlateRegion(plateRegion: PlateRegion): EnhancedImage | null {
  return enhancePlateImage(plateRegion.canvasElement);
}
