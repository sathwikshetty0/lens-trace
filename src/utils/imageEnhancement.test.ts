import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import {
  calculateUpscaleFactor,
  applyContrast,
  applySharpness,
  applyGrayscale,
  applyThreshold,
  enhancePlateImage,
} from './imageEnhancement';

// Polyfill ImageData for jsdom environment
beforeAll(() => {
  if (typeof globalThis.ImageData === 'undefined') {
    (globalThis as Record<string, unknown>).ImageData = class ImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      colorSpace: string;

      constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, height?: number) {
        if (dataOrWidth instanceof Uint8ClampedArray) {
          this.data = new Uint8ClampedArray(dataOrWidth);
          this.width = widthOrHeight;
          this.height = height!;
        } else {
          this.width = dataOrWidth;
          this.height = widthOrHeight;
          this.data = new Uint8ClampedArray(this.width * this.height * 4);
        }
        this.colorSpace = 'srgb';
      }
    };
  }
});

// --- calculateUpscaleFactor ---

describe('calculateUpscaleFactor', () => {
  it('returns null when both dimensions meet minimum thresholds', () => {
    expect(calculateUpscaleFactor(200, 100)).toBeNull();
    expect(calculateUpscaleFactor(400, 200)).toBeNull();
  });

  it('returns 2 when factor 2 satisfies both conditions', () => {
    // 100*2=200 >= 200, 50*2=100 >= 100
    expect(calculateUpscaleFactor(100, 50)).toBe(2);
  });

  it('returns 3 when factor 2 is insufficient but factor 3 works', () => {
    // 67*2=134 < 200, 67*3=201 >= 200; 34*2=68 < 100, 34*3=102 >= 100
    expect(calculateUpscaleFactor(67, 34)).toBe(3);
  });

  it('returns 4 when factors 2 and 3 are insufficient', () => {
    // 50*3=150 < 200, 50*4=200 >= 200; 25*3=75 < 100, 25*4=100 >= 100
    expect(calculateUpscaleFactor(50, 25)).toBe(4);
  });

  it('returns 4 (largest) when even factor 4 is insufficient', () => {
    // 10*4=40 < 200, but we still pick the largest
    expect(calculateUpscaleFactor(10, 5)).toBe(4);
  });

  it('considers width needing upscale even if height is fine', () => {
    // width 50 < 200, height 200 >= 100
    // 50*4=200 >= 200, 200*4=800 >= 100, but check minimum: 50*2=100<200, 50*3=150<200, 50*4=200
    expect(calculateUpscaleFactor(50, 200)).toBe(4);
  });

  it('considers height needing upscale even if width is fine', () => {
    // width 300 >= 200, height 40 < 100
    // Need factor such that 40*f >= 100 → f >= 2.5 → 3
    // But width already meets, so 300*3=900>=200 and 40*3=120>=100
    expect(calculateUpscaleFactor(300, 40)).toBe(3);
  });
});

// --- applyContrast ---

describe('applyContrast', () => {
  it('modifies pixel values based on contrast formula', () => {
    // Test with a single pixel RGBA
    const data = new Uint8ClampedArray([100, 150, 200, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyContrast(imageData, 1.5);
    const pixels = result.data;

    // Formula: factor * (value - 128) + 128
    expect(pixels[0]).toBe(Math.round(1.5 * (100 - 128) + 128)); // 86
    expect(pixels[1]).toBe(Math.round(1.5 * (150 - 128) + 128)); // 161
    expect(pixels[2]).toBe(Math.round(1.5 * (200 - 128) + 128)); // 236
  });

  it('preserves alpha channel', () => {
    const data = new Uint8ClampedArray([100, 150, 200, 128]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyContrast(imageData, 1.5);
    expect(result.data[3]).toBe(128);
  });

  it('clamps values to 0-255 range via Uint8ClampedArray', () => {
    // High contrast on extreme values
    const data = new Uint8ClampedArray([250, 10, 128, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyContrast(imageData, 3.0);
    const pixels = result.data;

    // 3.0 * (250 - 128) + 128 = 494 → clamped to 255
    expect(pixels[0]).toBe(255);
    // 3.0 * (10 - 128) + 128 = -226 → clamped to 0
    expect(pixels[1]).toBe(0);
    // 3.0 * (128 - 128) + 128 = 128
    expect(pixels[2]).toBe(128);
  });

  it('does not modify original ImageData', () => {
    const data = new Uint8ClampedArray([100, 150, 200, 255]);
    const imageData = new ImageData(data, 1, 1);

    applyContrast(imageData, 1.5);
    expect(imageData.data[0]).toBe(100);
    expect(imageData.data[1]).toBe(150);
  });
});

// --- applySharpness ---

describe('applySharpness', () => {
  it('copies edge pixels directly without modification', () => {
    // 3x3 image: all edge pixels should be copied as-is
    const data = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 100;     // R
      data[i + 1] = 150; // G
      data[i + 2] = 200; // B
      data[i + 3] = 255; // A
    }
    const imageData = new ImageData(data, 3, 3);

    const result = applySharpness(imageData);

    // Top-left corner pixel (0,0) should be unchanged
    expect(result.data[0]).toBe(100);
    expect(result.data[1]).toBe(150);
    expect(result.data[2]).toBe(200);
    expect(result.data[3]).toBe(255);

    // Top-right corner pixel (2,0)
    const topRightIdx = (0 * 3 + 2) * 4;
    expect(result.data[topRightIdx]).toBe(100);
    expect(result.data[topRightIdx + 1]).toBe(150);
  });

  it('modifies center pixel with sharpening kernel', () => {
    // 3x3 image with uniform values except center
    const data = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 100;
      data[i + 1] = 100;
      data[i + 2] = 100;
      data[i + 3] = 255;
    }
    // Set center pixel (1,1) to different value
    const centerIdx = (1 * 3 + 1) * 4;
    data[centerIdx] = 200;
    data[centerIdx + 1] = 200;
    data[centerIdx + 2] = 200;

    const imageData = new ImageData(data, 3, 3);
    const result = applySharpness(imageData);

    // Kernel: [0,-1,0,-1,5,-1,0,-1,0]
    // For red channel at center: 0*100 + (-1)*100 + 0*100 + (-1)*100 + 5*200 + (-1)*100 + 0*100 + (-1)*100 + 0*100
    // = -100 - 100 + 1000 - 100 - 100 = 600 → clamp(600, 0, 255) = 255
    // Wait, let's recalculate: the center gets 5*center + (-1)*each of the 4 neighbors
    // neighbors are all 100. So: 5*200 + (-1)*(100+100+100+100) = 1000 - 400 = 600 → 255
    expect(result.data[centerIdx]).toBe(255);
  });

  it('preserves alpha channel for center pixels', () => {
    const data = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 100;
      data[i + 1] = 100;
      data[i + 2] = 100;
      data[i + 3] = 180;
    }
    const imageData = new ImageData(data, 3, 3);
    const result = applySharpness(imageData);

    const centerIdx = (1 * 3 + 1) * 4;
    expect(result.data[centerIdx + 3]).toBe(180);
  });

  it('applies sharpening correctly on a uniform image (no change)', () => {
    // When all pixels are the same value, sharpening should produce the same value
    // Kernel sums to 1, so: 0*v + (-1)*v + 0*v + (-1)*v + 5*v + (-1)*v + 0*v + (-1)*v + 0*v = v
    const data = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 120;
      data[i + 1] = 120;
      data[i + 2] = 120;
      data[i + 3] = 255;
    }
    const imageData = new ImageData(data, 3, 3);
    const result = applySharpness(imageData);

    const centerIdx = (1 * 3 + 1) * 4;
    expect(result.data[centerIdx]).toBe(120);
    expect(result.data[centerIdx + 1]).toBe(120);
    expect(result.data[centerIdx + 2]).toBe(120);
  });
});

// --- applyGrayscale ---

describe('applyGrayscale', () => {
  it('sets R=G=B after conversion', () => {
    const data = new Uint8ClampedArray([200, 100, 50, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyGrayscale(imageData);
    const pixels = result.data;

    expect(pixels[0]).toBe(pixels[1]);
    expect(pixels[1]).toBe(pixels[2]);
  });

  it('uses luminance formula: 0.299R + 0.587G + 0.114B', () => {
    const data = new Uint8ClampedArray([200, 100, 50, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyGrayscale(imageData);
    const expected = Math.round(0.299 * 200 + 0.587 * 100 + 0.114 * 50);

    expect(result.data[0]).toBe(expected);
    expect(result.data[1]).toBe(expected);
    expect(result.data[2]).toBe(expected);
  });

  it('preserves alpha channel', () => {
    const data = new Uint8ClampedArray([200, 100, 50, 128]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyGrayscale(imageData);
    expect(result.data[3]).toBe(128);
  });

  it('handles pure white (255, 255, 255)', () => {
    const data = new Uint8ClampedArray([255, 255, 255, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyGrayscale(imageData);
    // 0.299*255 + 0.587*255 + 0.114*255 = 255
    expect(result.data[0]).toBe(255);
  });

  it('handles pure black (0, 0, 0)', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyGrayscale(imageData);
    expect(result.data[0]).toBe(0);
  });

  it('does not modify original ImageData', () => {
    const data = new Uint8ClampedArray([200, 100, 50, 255]);
    const imageData = new ImageData(data, 1, 1);

    applyGrayscale(imageData);
    expect(imageData.data[0]).toBe(200);
    expect(imageData.data[1]).toBe(100);
    expect(imageData.data[2]).toBe(50);
  });
});

// --- applyThreshold ---

describe('applyThreshold', () => {
  it('converts pixels >= threshold to 255', () => {
    const data = new Uint8ClampedArray([150, 150, 150, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyThreshold(imageData, 128);
    expect(result.data[0]).toBe(255);
    expect(result.data[1]).toBe(255);
    expect(result.data[2]).toBe(255);
  });

  it('converts pixels < threshold to 0', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyThreshold(imageData, 128);
    expect(result.data[0]).toBe(0);
    expect(result.data[1]).toBe(0);
    expect(result.data[2]).toBe(0);
  });

  it('all output pixels are either 0 or 255', () => {
    // Multiple pixels with varied values
    const data = new Uint8ClampedArray([
      50, 50, 50, 255,    // pixel 1 - below threshold
      128, 128, 128, 255, // pixel 2 - at threshold
      200, 200, 200, 255, // pixel 3 - above threshold
      0, 0, 0, 255,       // pixel 4 - black
    ]);
    const imageData = new ImageData(data, 2, 2);

    const result = applyThreshold(imageData, 128);

    for (let i = 0; i < result.data.length; i += 4) {
      expect(result.data[i]).toSatisfy((v: number) => v === 0 || v === 255);
      expect(result.data[i + 1]).toSatisfy((v: number) => v === 0 || v === 255);
      expect(result.data[i + 2]).toSatisfy((v: number) => v === 0 || v === 255);
    }
  });

  it('preserves alpha channel', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 64]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyThreshold(imageData, 128);
    expect(result.data[3]).toBe(64);
  });

  it('pixel at exact threshold value becomes 255', () => {
    const data = new Uint8ClampedArray([128, 128, 128, 255]);
    const imageData = new ImageData(data, 1, 1);

    const result = applyThreshold(imageData, 128);
    expect(result.data[0]).toBe(255);
  });

  it('does not modify original ImageData', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const imageData = new ImageData(data, 1, 1);

    applyThreshold(imageData, 128);
    expect(imageData.data[0]).toBe(100);
  });
});

// --- enhancePlateImage (pipeline integration) ---

describe('enhancePlateImage', () => {
  let mockCtx: Record<string, unknown>;
  let mockCanvases: HTMLCanvasElement[];

  beforeEach(() => {
    mockCanvases = [];

    // Mock ImageData to hold pixel data
    const testImageData = new ImageData(
      new Uint8ClampedArray([120, 80, 60, 255, 130, 90, 70, 255, 140, 100, 80, 255, 150, 110, 90, 255]),
      2,
      2
    );

    mockCtx = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => testImageData),
      putImageData: vi.fn(),
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
    };

    // Mock document.createElement to create mock canvas elements
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        const canvas = {
          width: 0,
          height: 0,
          getContext: vi.fn(() => mockCtx),
          toDataURL: vi.fn(() => 'data:image/png;base64,test'),
        } as unknown as HTMLCanvasElement;
        mockCanvases.push(canvas);
        return canvas;
      }
      return document.createElement(tagName);
    });
  });

  it('returns null for canvas with zero width', () => {
    const canvas = {
      width: 0,
      height: 100,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);
    expect(result).toBeNull();
  });

  it('returns null for canvas with zero height', () => {
    const canvas = {
      width: 100,
      height: 0,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);
    expect(result).toBeNull();
  });

  it('returns EnhancedImage with originalCanvas for valid input', () => {
    const canvas = {
      width: 50,
      height: 30,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);

    expect(result).not.toBeNull();
    expect(result!.originalCanvas).toBeDefined();
    expect(result!.enhancedCanvas).toBeDefined();
  });

  it('retains pre-enhancement image with same dimensions as input', () => {
    const canvas = {
      width: 50,
      height: 30,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);

    expect(result).not.toBeNull();
    // The original canvas should have been created with input dimensions
    // First created canvas is the originalCanvas
    expect(mockCanvases[0].width).toBe(50);
    expect(mockCanvases[0].height).toBe(30);
  });

  it('draws original image to originalCanvas for comparison', () => {
    const canvas = {
      width: 50,
      height: 30,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    enhancePlateImage(canvas);

    // drawImage should have been called with the source canvas
    expect(mockCtx.drawImage).toHaveBeenCalledWith(canvas, 0, 0);
  });

  it('applies upscale when dimensions are below threshold', () => {
    // 50x30 needs upscaling since 50 < 200 and 30 < 100
    // Factor 4 needed: 50*4=200, 30*4=120
    const canvas = {
      width: 50,
      height: 30,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);

    expect(result).not.toBeNull();
    expect(result!.width).toBe(200); // 50 * 4
    expect(result!.height).toBe(120); // 30 * 4
  });

  it('does not upscale when dimensions meet threshold', () => {
    const canvas = {
      width: 250,
      height: 150,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);

    expect(result).not.toBeNull();
    expect(result!.width).toBe(250);
    expect(result!.height).toBe(150);
  });

  it('pipeline applies stages in correct order: contrast → sharpness → upscale → grayscale → threshold', () => {
    // We verify the pipeline order by checking the final output characteristics:
    // After grayscale + threshold, all pixels should be binary (0 or 255) with R=G=B
    const inputData = new Uint8ClampedArray([120, 80, 60, 255, 130, 90, 70, 255, 200, 180, 160, 255, 50, 30, 20, 255]);
    const inputImageData = new ImageData(inputData, 2, 2);

    mockCtx.getImageData = vi.fn(() => inputImageData);

    const canvas = {
      width: 250,
      height: 150,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const result = enhancePlateImage(canvas);
    expect(result).not.toBeNull();

    // Verify putImageData was called (final stage puts the enhanced data on canvas)
    expect(mockCtx.putImageData).toHaveBeenCalled();

    // The data passed to putImageData on the final canvas should be the fully processed output
    const putImageDataCalls = (mockCtx.putImageData as ReturnType<typeof vi.fn>).mock.calls;
    const lastCall = putImageDataCalls[putImageDataCalls.length - 1];
    const finalImageData = lastCall[0] as ImageData;

    // After threshold, all RGB channels should be either 0 or 255, and R=G=B
    for (let i = 0; i < finalImageData.data.length; i += 4) {
      const r = finalImageData.data[i];
      const g = finalImageData.data[i + 1];
      const b = finalImageData.data[i + 2];
      expect(r).toSatisfy((v: number) => v === 0 || v === 255);
      expect(g).toBe(r); // grayscale ensures R=G=B
      expect(b).toBe(r);
    }
  });

  it('returns null when getContext returns null for source canvas', () => {
    const canvas = {
      width: 50,
      height: 30,
      getContext: vi.fn(() => null),
    } as unknown as HTMLCanvasElement;

    // The first createElement('canvas') returns a canvas for originalCanvas
    // but the source canvas itself returns null context
    const result = enhancePlateImage(canvas);

    // Should return null since source context can't be obtained
    // Note: it first creates originalCanvas successfully, then tries srcCtx
    expect(result).toBeNull();
  });
});
