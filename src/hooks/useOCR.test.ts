import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

// Track the captured logger for progress simulation
let capturedLogger: ((message: { progress: number; status: string }) => void) | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let mockRecognize: (...args: any[]) => any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let mockTerminate: (...args: any[]) => any;
let shouldCreateWorkerFail = false;
let createWorkerError: Error = new Error('CDN unreachable');

vi.mock('tesseract.js', () => ({
  createWorker: vi.fn(async (_lang: string, _oem: unknown, options?: { logger?: (msg: { progress: number; status: string }) => void }) => {
    if (shouldCreateWorkerFail) {
      throw createWorkerError;
    }
    if (options?.logger) {
      capturedLogger = options.logger;
    }
    return {
      recognize: (...args: unknown[]) => mockRecognize(...args),
      terminate: (...args: unknown[]) => mockTerminate(...args),
    };
  }),
}));

function createMockCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 100;
  return canvas;
}

/**
 * The useOCR hook caches the worker at module level. We need to reset this between tests.
 * We do this by dynamically importing the module fresh for each test.
 */
async function getUseOCR() {
  // Reset module registry to clear the cached worker singleton
  vi.resetModules();
  // Re-apply the mock after module reset
  vi.doMock('tesseract.js', () => ({
    createWorker: vi.fn(async (_lang: string, _oem: unknown, options?: { logger?: (msg: { progress: number; status: string }) => void }) => {
      if (shouldCreateWorkerFail) {
        throw createWorkerError;
      }
      if (options?.logger) {
        capturedLogger = options.logger;
      }
      return {
        recognize: (...args: unknown[]) => mockRecognize(...args),
        terminate: (...args: unknown[]) => mockTerminate(...args),
      };
    }),
  }));
  const mod = await import('./useOCR.ts');
  return mod.useOCR;
}

describe('useOCR', () => {
  beforeEach(() => {
    cleanup();
    capturedLogger = null;
    shouldCreateWorkerFail = false;
    createWorkerError = new Error('CDN unreachable');
    mockTerminate = vi.fn().mockResolvedValue(undefined);
    mockRecognize = vi.fn().mockResolvedValue({
      data: { text: 'MH12AB1234', confidence: 85 },
    });
  });

  describe('progress callback forwarding', () => {
    /**
     * Validates: Requirements 6.2
     * WHILE OCR is in progress, THE OCR_Engine SHALL display a progress indicator
     * showing the Tesseract.js processing percentage
     */
    it('should forward progress from Tesseract.js logger to hook state', async () => {
      // Make recognize wait so we can simulate progress callbacks during processing
      let resolveRecognize!: (value: { data: { text: string; confidence: number } }) => void;
      mockRecognize = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveRecognize = resolve;
          })
      );

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      // Start recognition (don't await - it will hang until we resolve)
      let recognizePromise: Promise<unknown>;
      await act(async () => {
        recognizePromise = result.current.recognize(canvas);
        // Give time for the createWorker to resolve
        await new Promise((r) => setTimeout(r, 10));
      });

      // Simulate Tesseract progress callbacks
      await act(async () => {
        capturedLogger?.({ progress: 0.25, status: 'recognizing text' });
      });
      expect(result.current.progress).toBe(25);

      await act(async () => {
        capturedLogger?.({ progress: 0.5, status: 'recognizing text' });
      });
      expect(result.current.progress).toBe(50);

      await act(async () => {
        capturedLogger?.({ progress: 0.75, status: 'recognizing text' });
      });
      expect(result.current.progress).toBe(75);

      // Resolve the recognition
      await act(async () => {
        resolveRecognize({ data: { text: 'MH12AB1234', confidence: 85 } });
        await recognizePromise;
      });

      expect(result.current.progress).toBe(100);
    });

    it('should only forward progress for "recognizing text" status', async () => {
      let resolveRecognize!: (value: { data: { text: string; confidence: number } }) => void;
      mockRecognize = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveRecognize = resolve;
          })
      );

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      let recognizePromise: Promise<unknown>;
      await act(async () => {
        recognizePromise = result.current.recognize(canvas);
        await new Promise((r) => setTimeout(r, 10));
      });

      // Non-recognizing status should not update progress
      await act(async () => {
        capturedLogger?.({ progress: 0.5, status: 'loading language traineddata' });
      });
      expect(result.current.progress).toBe(0);

      // Recognizing text status should update progress
      await act(async () => {
        capturedLogger?.({ progress: 0.6, status: 'recognizing text' });
      });
      expect(result.current.progress).toBe(60);

      await act(async () => {
        resolveRecognize({ data: { text: 'MH12AB1234', confidence: 85 } });
        await recognizePromise;
      });
    });
  });

  describe('empty result handling', () => {
    /**
     * Validates: Requirements 6.4
     * IF Tesseract.js returns an empty result or fails to process the image,
     * THEN THE OCR_Engine SHALL output an empty string with a Confidence_Score of 0
     */
    it('should return rawText empty string and confidence 0 when Tesseract returns empty text', async () => {
      mockRecognize = vi.fn().mockResolvedValue({
        data: { text: '', confidence: 0 },
      });

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      let ocrResult: { rawText: string; confidence: number } | undefined;
      await act(async () => {
        ocrResult = await result.current.recognize(canvas);
      });

      expect(ocrResult).toEqual({ rawText: '', confidence: 0 });
    });

    it('should return rawText empty string and confidence 0 when Tesseract returns whitespace-only text', async () => {
      mockRecognize = vi.fn().mockResolvedValue({
        data: { text: '   \n\t  ', confidence: 20 },
      });

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      let ocrResult: { rawText: string; confidence: number } | undefined;
      await act(async () => {
        ocrResult = await result.current.recognize(canvas);
      });

      // After trim(), text is empty, so confidence should be 0
      expect(ocrResult).toEqual({ rawText: '', confidence: 0 });
    });

    it('should return rawText empty string and confidence 0 when text is null/undefined', async () => {
      mockRecognize = vi.fn().mockResolvedValue({
        data: { text: null, confidence: 50 },
      });

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      let ocrResult: { rawText: string; confidence: number } | undefined;
      await act(async () => {
        ocrResult = await result.current.recognize(canvas);
      });

      expect(ocrResult).toEqual({ rawText: '', confidence: 0 });
    });
  });

  describe('error state on load failure', () => {
    /**
     * Validates: Requirements 6.3 (error handling from design error table)
     * IF Tesseract.js cannot be loaded, THE OCR_Engine SHALL display an error message
     * "OCR library could not be loaded. Please check your internet connection."
     */
    it('should set error message when tesseract.js worker creation fails', async () => {
      shouldCreateWorkerFail = true;

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      let ocrResult: { rawText: string; confidence: number } | undefined;
      await act(async () => {
        ocrResult = await result.current.recognize(canvas);
      });

      expect(result.current.error).toBe(
        'OCR library could not be loaded. Please check your internet connection.'
      );
      expect(ocrResult).toEqual({ rawText: '', confidence: 0 });
    });

    it('should set isProcessing to false after load failure', async () => {
      shouldCreateWorkerFail = true;

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      await act(async () => {
        await result.current.recognize(canvas);
      });

      expect(result.current.isProcessing).toBe(false);
    });

    it('should set error when recognize call throws', async () => {
      mockRecognize = vi.fn().mockRejectedValue(new Error('Recognition failed'));

      const useOCR = await getUseOCR();
      const { result } = renderHook(() => useOCR());
      const canvas = createMockCanvas();

      let ocrResult: { rawText: string; confidence: number } | undefined;
      await act(async () => {
        ocrResult = await result.current.recognize(canvas);
      });

      expect(result.current.error).toBe(
        'OCR library could not be loaded. Please check your internet connection.'
      );
      expect(ocrResult).toEqual({ rawText: '', confidence: 0 });
    });
  });
});
