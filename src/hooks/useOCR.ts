import { useState, useCallback, useRef } from 'react';
import type { OCRResult } from '../types/index';

// Module-level singleton for the cached Tesseract worker
let cachedWorker: TesseractWorker | null = null;
let workerLoadPromise: Promise<TesseractWorker> | null = null;

/**
 * Minimal type for the Tesseract.js worker interface.
 * The actual worker is created dynamically from tesseract.js.
 */
interface TesseractWorker {
  recognize: (
    image: HTMLCanvasElement,
    options?: Record<string, unknown>,
    output?: Record<string, unknown>
  ) => Promise<{ data: { text: string; confidence: number } }>;
  terminate: () => Promise<unknown>;
}

type ProgressCallback = (progress: number) => void;

/**
 * Creates a Tesseract.js worker with English language configuration.
 * Caches the instance as a module-level singleton.
 * Concurrent calls share the same loading promise to prevent duplicate loads.
 */
async function loadWorker(onProgress: ProgressCallback): Promise<TesseractWorker> {
  if (cachedWorker) {
    return cachedWorker;
  }

  if (workerLoadPromise) {
    return workerLoadPromise;
  }

  workerLoadPromise = (async () => {
    const Tesseract = await import('tesseract.js');
    const worker = await Tesseract.createWorker('eng', undefined, {
      logger: (message: { progress: number; status: string }) => {
        if (message.status === 'recognizing text') {
          onProgress(Math.round(message.progress * 100));
        }
      },
    });
    cachedWorker = worker as unknown as TesseractWorker;
    return cachedWorker;
  })();

  try {
    return await workerLoadPromise;
  } catch (error) {
    // Reset promise so subsequent calls can retry
    workerLoadPromise = null;
    throw error;
  }
}

/**
 * Hook for OCR processing using Tesseract.js.
 *
 * - Lazily loads the Tesseract worker on first `recognize()` call
 * - Caches the worker instance as a module-level singleton
 * - Reports real-time progress from Tesseract.js progress callbacks
 * - Returns raw text and confidence (mean confidence from Tesseract)
 * - Handles empty results: returns empty string with confidence 0
 * - Handles load failure with appropriate error message
 */
export function useOCR(): {
  recognize: (canvas: HTMLCanvasElement) => Promise<OCRResult>;
  progress: number;
  isProcessing: boolean;
  error: string | null;
} {
  const [progress, setProgress] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const processingRef = useRef<boolean>(false);

  const recognize = useCallback(
    async (canvas: HTMLCanvasElement): Promise<OCRResult> => {
      if (processingRef.current) {
        return { rawText: '', confidence: 0 };
      }

      processingRef.current = true;
      setIsProcessing(true);
      setError(null);
      setProgress(0);

      try {
        const worker = await loadWorker((p) => {
          setProgress(p);
        });

        const result = await worker.recognize(canvas);

        const rawText = result.data.text?.trim() ?? '';
        const confidence = result.data.confidence ?? 0;

        // Handle empty results
        if (!rawText) {
          return { rawText: '', confidence: 0 };
        }

        setProgress(100);
        return { rawText, confidence };
      } catch (_err) {
        const errorMessage =
          'OCR library could not be loaded. Please check your internet connection.';
        setError(errorMessage);
        return { rawText: '', confidence: 0 };
      } finally {
        processingRef.current = false;
        setIsProcessing(false);
      }
    },
    []
  );

  return { recognize, progress, isProcessing, error };
}
