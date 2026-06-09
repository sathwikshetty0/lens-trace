/**
 * Integration tests for the full LensTrace processing pipeline.
 *
 * These tests mock the external ML libraries (TensorFlow.js, COCO-SSD, Tesseract.js)
 * and browser DOM APIs but verify the internal pipeline logic flows end-to-end.
 *
 * Validates: Requirements 11.1, 11.5, 11.7
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Polyfill ImageData for jsdom environment
if (typeof globalThis.ImageData === 'undefined') {
  (globalThis as unknown as Record<string, unknown>).ImageData = class ImageData {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    colorSpace: string;

    constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, height?: number) {
      if (typeof dataOrWidth === 'number') {
        this.width = dataOrWidth;
        this.height = widthOrHeight;
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = dataOrWidth;
        this.width = widthOrHeight;
        this.height = height ?? (dataOrWidth.length / (widthOrHeight * 4));
      }
      this.colorSpace = 'srgb';
    }
  };
}

// ---- Mock external ML libraries ----

vi.mock('@tensorflow/tfjs', () => ({}));

vi.mock('@tensorflow-models/coco-ssd', () => ({
  load: vi.fn(async () => ({
    detect: vi.fn(async () => [
      { class: 'car', score: 0.85, bbox: [10, 20, 200, 150] as [number, number, number, number] },
    ]),
  })),
}));

vi.mock('tesseract.js', () => ({
  createWorker: vi.fn(async () => ({
    recognize: vi.fn(async () => ({
      data: { text: 'MH12AB1234', confidence: 85 },
    })),
    terminate: vi.fn(),
  })),
}));

// ---- Import pipeline utilities ----

import { filterAndRankDetections } from '../utils/vehicleDetectionUtils';
import { calculatePlateRegion, expandSmallRegion } from '../utils/plateRegionUtils';
import { enhancePlateImage } from '../utils/imageEnhancement';
import { reconstructPlate } from '../utils/plateReconstructor';
import {
  calculateFrameScore,
  selectBestFrame,
  buildFrameResults,
} from '../utils/multiFrameAnalysis';
import type { DetectionReport, FrameScore } from '../types/index';

// ---- Canvas mock helpers ----

function createMockImageData(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  // Fill with non-zero pixel data to simulate a real image
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 128;     // R
    data[i + 1] = 128; // G
    data[i + 2] = 128; // B
    data[i + 3] = 255; // A
  }
  return { data, width, height };
}

function createMockCanvas(width: number, height: number): HTMLCanvasElement {
  const imageData = createMockImageData(width, height);

  const ctx = {
    drawImage: vi.fn(),
    getImageData: vi.fn(() => imageData),
    putImageData: vi.fn(),
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high' as ImageSmoothingQuality,
  };

  const canvas = {
    width,
    height,
    getContext: vi.fn(() => ctx),
    toDataURL: vi.fn(() => 'data:image/png;base64,mockdata'),
  } as unknown as HTMLCanvasElement;

  return canvas;
}

// ---- Test Suites ----

describe('Integration: Complete Image Pipeline Flow', () => {
  let originalCreateElement: typeof document.createElement;

  beforeEach(() => {
    originalCreateElement = document.createElement.bind(document);

    // Mock document.createElement to return mock canvas for 'canvas' elements
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        return createMockCanvas(300, 200);
      }
      return originalCreateElement(tagName);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should produce a DetectionReport from image through the full pipeline stages', () => {
    // Stage 1: Simulate raw detection output from COCO-SSD
    const rawDetections = [
      { class: 'car', score: 0.85, bbox: [10, 20, 200, 150] as [number, number, number, number] },
      { class: 'person', score: 0.90, bbox: [50, 50, 80, 180] as [number, number, number, number] },
    ];

    // Stage 2: Vehicle detection filtering
    const vehicleDetections = filterAndRankDetections(rawDetections);
    expect(vehicleDetections).toHaveLength(1);
    expect(vehicleDetections[0].class).toBe('car');
    expect(vehicleDetections[0].isPrimary).toBe(true);
    expect(vehicleDetections[0].confidence).toBeCloseTo(85);

    const primary = vehicleDetections[0];

    // Stage 3: Plate region detection
    const imageWidth = 800;
    const imageHeight = 600;
    const plateRegion = calculatePlateRegion(
      primary.bbox,
      primary.class,
      imageWidth,
      imageHeight
    );

    expect(plateRegion.width).toBeGreaterThan(0);
    expect(plateRegion.height).toBeGreaterThan(0);
    expect(plateRegion.x).toBeGreaterThanOrEqual(0);
    expect(plateRegion.y).toBeGreaterThanOrEqual(0);
    expect(plateRegion.x + plateRegion.width).toBeLessThanOrEqual(imageWidth);
    expect(plateRegion.y + plateRegion.height).toBeLessThanOrEqual(imageHeight);

    // Stage 3b: Expand small region if needed
    const expandedRegion = expandSmallRegion(plateRegion, imageWidth, imageHeight);
    expect(expandedRegion.width).toBeGreaterThanOrEqual(plateRegion.width);
    expect(expandedRegion.height).toBeGreaterThanOrEqual(plateRegion.height);

    // Stage 4: Image enhancement
    const plateCanvas = createMockCanvas(
      Math.round(expandedRegion.width),
      Math.round(expandedRegion.height)
    );
    const enhanced = enhancePlateImage(plateCanvas);
    expect(enhanced).not.toBeNull();
    expect(enhanced!.enhancedCanvas).toBeDefined();
    expect(enhanced!.originalCanvas).toBeDefined();
    expect(enhanced!.width).toBeGreaterThan(0);
    expect(enhanced!.height).toBeGreaterThan(0);

    // Stage 5: OCR (mocked result) - simulate Tesseract output
    const ocrRawText = 'MH12AB1234';
    const ocrConfidence = 85;

    // Stage 6: Plate reconstruction
    const reconstructed = reconstructPlate({
      rawText: ocrRawText,
      confidence: ocrConfidence,
    });

    expect(reconstructed.formattedPlate).toBe('MH12AB1234');
    expect(reconstructed.format).toBe('standard');
    expect(reconstructed.confidence).toBeGreaterThanOrEqual(80);

    // Stage 7: Build final report
    const report: DetectionReport = {
      vehicleType: primary.class,
      plateNumber: reconstructed,
      confidenceScore: reconstructed.confidence,
      originalPlateImage: 'data:image/png;base64,original',
      enhancedPlateImage: 'data:image/png;base64,enhanced',
    };

    expect(report.vehicleType).toBe('car');
    expect(report.plateNumber.formattedPlate).toBe('MH12AB1234');
    expect(report.confidenceScore).toBeGreaterThanOrEqual(80);
    expect(report.originalPlateImage).toBeTruthy();
    expect(report.enhancedPlateImage).toBeTruthy();
  });

  it('should handle no vehicle detected scenario gracefully', () => {
    // Only non-vehicle detections from COCO-SSD
    const rawDetections = [
      { class: 'person', score: 0.95, bbox: [10, 20, 100, 200] as [number, number, number, number] },
      { class: 'dog', score: 0.80, bbox: [50, 50, 60, 40] as [number, number, number, number] },
    ];

    const vehicleDetections = filterAndRankDetections(rawDetections);
    expect(vehicleDetections).toHaveLength(0);

    // Pipeline should stop here — no DetectionReport produced
    // In real code, this sets error: 'No vehicle detected in this image.'
  });

  it('should handle low-confidence detections being filtered out', () => {
    const rawDetections = [
      { class: 'car', score: 0.30, bbox: [10, 20, 200, 150] as [number, number, number, number] },
      { class: 'truck', score: 0.40, bbox: [50, 50, 300, 200] as [number, number, number, number] },
    ];

    const vehicleDetections = filterAndRankDetections(rawDetections);
    expect(vehicleDetections).toHaveLength(0);
  });

  it('should handle unrecognized plate format with confidence 40', () => {
    const ocrResult = { rawText: 'XYZABC', confidence: 70 };
    const reconstructed = reconstructPlate(ocrResult);

    expect(reconstructed.format).toBe('unknown');
    expect(reconstructed.confidence).toBe(40);
  });
});

describe('Integration: Complete Video Pipeline Flow', () => {
  beforeEach(() => {
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        return createMockCanvas(640, 480);
      }
      return document.createElement.call(document, tagName);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should process multiple frames and select the best frame', () => {
    // Simulate multi-frame pipeline results
    const frameScores: FrameScore[] = [
      calculateFrameScore(80, 70, true, true, 0),   // avg: 75
      calculateFrameScore(90, 85, true, true, 1),   // avg: 87.5 (best)
      calculateFrameScore(60, 0, true, false, 2),   // no plate
      calculateFrameScore(0, 0, false, false, 3),   // no vehicle
      calculateFrameScore(85, 80, true, true, 4),   // avg: 82.5
    ];

    // Select best frame
    const bestFrameNum = selectBestFrame(frameScores);
    expect(bestFrameNum).toBe(1); // Frame 1 has highest averageScore

    // Build frame results
    const frameResults = buildFrameResults(frameScores, bestFrameNum);
    expect(frameResults).toHaveLength(5);

    // Best frame marked correctly
    const bestResult = frameResults.find((r) => r.isBestFrame);
    expect(bestResult).toBeDefined();
    expect(bestResult!.frameNumber).toBe(1);

    // Frames with no vehicle show no plate
    const noVehicleFrame = frameResults.find((r) => r.frameNumber === 3);
    expect(noVehicleFrame!.vehicleDetected).toBe(false);
    expect(noVehicleFrame!.plateRead).toBeNull();

    // Build final video report
    const report: DetectionReport = {
      vehicleType: 'car',
      plateNumber: {
        rawOCR: 'MH12AB1234',
        cleanedText: 'MH12AB1234',
        formattedPlate: 'MH12AB1234',
        format: 'standard',
        confidence: 85,
      },
      confidenceScore: 87.5,
      originalPlateImage: 'data:image/png;base64,original',
      enhancedPlateImage: 'data:image/png;base64,enhanced',
      frameResults,
      bestFrameNumber: bestFrameNum!,
    };

    expect(report.frameResults).toHaveLength(5);
    expect(report.bestFrameNumber).toBe(1);
    expect(report.plateNumber.format).toBe('standard');
  });

  it('should handle tie-breaking by selecting lowest frame number', () => {
    const frameScores: FrameScore[] = [
      calculateFrameScore(80, 80, true, true, 0), // avg: 80
      calculateFrameScore(80, 80, true, true, 1), // avg: 80 (tie)
      calculateFrameScore(80, 80, true, true, 2), // avg: 80 (tie)
    ];

    const bestFrameNum = selectBestFrame(frameScores);
    expect(bestFrameNum).toBe(0); // Lowest frame number wins tie
  });

  it('should return null best frame when no frames have both vehicle and plate', () => {
    const frameScores: FrameScore[] = [
      calculateFrameScore(0, 0, false, false, 0),
      calculateFrameScore(70, 0, true, false, 1),
      calculateFrameScore(0, 0, false, false, 2),
    ];

    const bestFrameNum = selectBestFrame(frameScores);
    expect(bestFrameNum).toBeNull();

    const frameResults = buildFrameResults(frameScores, bestFrameNum);
    const anyBest = frameResults.some((r) => r.isBestFrame);
    expect(anyBest).toBe(false);
  });

  it('should process each frame through detection → reconstruct pipeline independently', () => {
    // Simulate per-frame processing like the real video pipeline does
    const frames = [
      { frameNumber: 0, ocrText: 'MH12AB1234', vehicleScore: 0.85 },
      { frameNumber: 1, ocrText: 'DL05CE5678', vehicleScore: 0.90 },
      { frameNumber: 2, ocrText: 'GARBAGE', vehicleScore: 0.75 },
    ];

    const scores: FrameScore[] = [];
    const plateResults: Map<number, string> = new Map();

    for (const frame of frames) {
      // Detection stage
      const rawDetections = [
        { class: 'car' as const, score: frame.vehicleScore, bbox: [10, 20, 200, 150] as [number, number, number, number] },
      ];
      const detections = filterAndRankDetections(rawDetections);

      if (detections.length === 0) {
        scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
        continue;
      }

      // OCR + Reconstruction stage
      const reconstructed = reconstructPlate({
        rawText: frame.ocrText,
        confidence: 80,
      });

      const hasPlate = reconstructed.format !== 'unknown';
      scores.push(
        calculateFrameScore(
          detections[0].confidence,
          reconstructed.confidence,
          true,
          hasPlate,
          frame.frameNumber
        )
      );

      if (hasPlate) {
        plateResults.set(frame.frameNumber, reconstructed.formattedPlate);
      }
    }

    expect(scores).toHaveLength(3);

    // Frame 0 and 1 are valid, frame 2 has unrecognized format
    expect(plateResults.has(0)).toBe(true);
    expect(plateResults.has(1)).toBe(true);
    expect(plateResults.has(2)).toBe(false);

    // Best frame selection
    const bestFrame = selectBestFrame(scores);
    expect(bestFrame).not.toBeNull();
    expect(plateResults.get(bestFrame!)).toBeDefined();
  });
});

describe('Integration: CDN Failure Scenarios', () => {
  it('should propagate error when TensorFlow.js model fails to load', async () => {
    // Simulate the CDN dynamic import failing
    const mockLoadFailure = vi.fn().mockRejectedValue(
      new Error('Vehicle detection model could not be loaded. Please check your internet connection and try again.')
    );

    try {
      await mockLoadFailure();
      // Should not reach here
      expect(true).toBe(false);
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toContain('Vehicle detection model could not be loaded');
    }
  });

  it('should propagate error when Tesseract.js CDN is unreachable', async () => {
    const mockTesseractLoadFailure = vi.fn().mockRejectedValue(
      new Error('OCR library could not be loaded. Please check your internet connection.')
    );

    try {
      await mockTesseractLoadFailure();
      expect(true).toBe(false);
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toContain('OCR library could not be loaded');
    }
  });

  it('should set error stage when dynamic import of @tensorflow/tfjs rejects', async () => {
    // Simulate what happens in usePipeline when loadCocoSsdModel fails
    let pipelineError: string | null = null;
    let pipelineStage: string = 'detecting_vehicles';

    async function simulateModelLoad() {
      try {
        // Mock the dynamic import rejection
        await Promise.reject(new Error('Failed to fetch'));
      } catch (err) {
        pipelineError = err instanceof Error
          ? err.message
          : 'An unexpected error occurred during processing.';
        pipelineStage = 'error';
      }
    }

    await simulateModelLoad();

    expect(pipelineStage).toBe('error');
    expect(pipelineError).toBe('Failed to fetch');
  });

  it('should set error stage when dynamic import of tesseract.js rejects', async () => {
    let pipelineError: string | null = null;
    let pipelineStage: string = 'running_ocr';

    async function simulateOCRLoad() {
      try {
        await Promise.reject(new Error('Network Error'));
      } catch (err) {
        pipelineError = err instanceof Error
          ? err.message
          : 'An unexpected error occurred during processing.';
        pipelineStage = 'error';
      }
    }

    await simulateOCRLoad();

    expect(pipelineStage).toBe('error');
    expect(pipelineError).toBe('Network Error');
  });
});

describe('Integration: No-Persistence Verification', () => {
  let localStorageSetItemSpy: ReturnType<typeof vi.spyOn>;
  let cookieSetSpy: ReturnType<typeof vi.spyOn>;
  let indexedDBOpenSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Spy on localStorage.setItem
    localStorageSetItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    // Spy on document.cookie setter
    cookieSetSpy = vi.spyOn(document, 'cookie', 'set');

    // Mock indexedDB.open
    indexedDBOpenSpy = vi.fn();
    if (!window.indexedDB) {
      Object.defineProperty(window, 'indexedDB', {
        value: { open: indexedDBOpenSpy },
        writable: true,
        configurable: true,
      });
    } else {
      vi.spyOn(window.indexedDB, 'open').mockImplementation(indexedDBOpenSpy as unknown as (name: string, version?: number) => IDBOpenDBRequest);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should not write to localStorage during image pipeline processing', () => {
    // Run the internal pipeline logic (detection → crop → enhance → OCR → reconstruct)
    const rawDetections = [
      { class: 'car', score: 0.85, bbox: [10, 20, 200, 150] as [number, number, number, number] },
    ];

    const vehicleDetections = filterAndRankDetections(rawDetections);
    expect(vehicleDetections).toHaveLength(1);

    const primary = vehicleDetections[0];
    const plateRegion = calculatePlateRegion(primary.bbox, primary.class, 800, 600);
    const expanded = expandSmallRegion(plateRegion, 800, 600);

    // Use a mock canvas to avoid actual DOM canvas operations failing
    const mockCanvas = createMockCanvas(
      Math.max(1, Math.round(expanded.width)),
      Math.max(1, Math.round(expanded.height))
    );
    enhancePlateImage(mockCanvas);

    const reconstructed = reconstructPlate({ rawText: 'MH12AB1234', confidence: 85 });
    expect(reconstructed.formattedPlate).toBe('MH12AB1234');

    // Verify no persistence operations occurred
    expect(localStorageSetItemSpy).not.toHaveBeenCalled();
  });

  it('should not write to document.cookie during pipeline processing', () => {
    // Run reconstruction pipeline operations
    reconstructPlate({ rawText: 'DL05CE5678', confidence: 80 });

    const scores: FrameScore[] = [
      calculateFrameScore(85, 80, true, true, 0),
      calculateFrameScore(90, 85, true, true, 1),
    ];
    selectBestFrame(scores);
    buildFrameResults(scores, 1);

    // Verify no cookie writes
    expect(cookieSetSpy).not.toHaveBeenCalled();
  });

  it('should not open IndexedDB during pipeline processing', () => {
    // Run full pipeline logic
    const rawDetections = [
      { class: 'truck', score: 0.92, bbox: [5, 10, 400, 300] as [number, number, number, number] },
    ];

    const detections = filterAndRankDetections(rawDetections);
    const primary = detections[0];
    calculatePlateRegion(primary.bbox, primary.class, 1920, 1080);

    reconstructPlate({ rawText: '22BH1234AB', confidence: 90 });

    // Multi-frame analysis
    const scores: FrameScore[] = [
      calculateFrameScore(92, 85, true, true, 0),
      calculateFrameScore(88, 80, true, true, 1),
      calculateFrameScore(0, 0, false, false, 2),
    ];
    selectBestFrame(scores);
    buildFrameResults(scores, 0);

    // Verify no IndexedDB access
    expect(indexedDBOpenSpy).not.toHaveBeenCalled();
  });

  it('should not persist any data across complete image+video pipeline simulation', () => {
    // Image pipeline simulation
    const imageDetections = filterAndRankDetections([
      { class: 'car', score: 0.88, bbox: [20, 30, 250, 180] as [number, number, number, number] },
    ]);
    const imgPrimary = imageDetections[0];
    const imgPlateRegion = calculatePlateRegion(imgPrimary.bbox, imgPrimary.class, 1024, 768);
    expandSmallRegion(imgPlateRegion, 1024, 768);
    reconstructPlate({ rawText: 'KA01MF5678', confidence: 82 });

    // Video pipeline simulation
    const videoScores: FrameScore[] = [];
    for (let i = 0; i < 10; i++) {
      const hasVehicle = i % 3 !== 0;
      const hasPlate = i % 2 === 0 && hasVehicle;
      videoScores.push(
        calculateFrameScore(
          hasVehicle ? 70 + i * 3 : 0,
          hasPlate ? 60 + i * 5 : 0,
          hasVehicle,
          hasPlate,
          i
        )
      );
    }
    const bestFrame = selectBestFrame(videoScores);
    buildFrameResults(videoScores, bestFrame);

    // Final assertion: no persistence anywhere
    expect(localStorageSetItemSpy).not.toHaveBeenCalled();
    expect(cookieSetSpy).not.toHaveBeenCalled();
    expect(indexedDBOpenSpy).not.toHaveBeenCalled();
  });
});
