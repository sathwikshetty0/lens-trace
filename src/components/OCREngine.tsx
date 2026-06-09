import { useEffect, useRef } from 'react';
import type { EnhancedImage, OCRResult } from '../types/index';
import { useOCR } from '../hooks/useOCR';

export interface OCREngineProps {
  enhancedImage: EnhancedImage;
  onProgress: (percent: number) => void;
  onResult: (result: OCRResult) => void;
  onError: (error: string) => void;
}

/**
 * OCREngine component that accepts an EnhancedImage, runs Tesseract.js OCR,
 * reports progress, and passes the result to the parent via callbacks.
 *
 * Displays a progress indicator during OCR processing with the message
 * "Reading number plate..." and the current percentage.
 */
export function OCREngine({
  enhancedImage,
  onProgress,
  onResult,
  onError,
}: OCREngineProps) {
  const { recognize, progress, isProcessing, error } = useOCR();
  const hasStartedRef = useRef<boolean>(false);

  // Report progress changes to parent
  useEffect(() => {
    onProgress(progress);
  }, [progress, onProgress]);

  // Report errors to parent
  useEffect(() => {
    if (error) {
      onError(error);
    }
  }, [error, onError]);

  // Trigger OCR when enhancedImage is provided
  useEffect(() => {
    if (hasStartedRef.current) {
      return;
    }

    hasStartedRef.current = true;

    recognize(enhancedImage.enhancedCanvas)
      .then((result) => {
        onResult(result);
      })
      .catch((err) => {
        onError(
          err instanceof Error
            ? err.message
            : 'Unknown error during OCR processing.'
        );
      });
  }, [enhancedImage, recognize, onResult, onError]);

  if (!isProcessing) {
    return null;
  }

  return (
    <div className="ocr-progress" role="status" aria-live="polite">
      <p>Reading number plate... {progress}%</p>
      <div
        className="ocr-progress-bar"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{ width: '100%', backgroundColor: '#e2e8f0', borderRadius: '4px' }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: '8px',
            backgroundColor: '#2563eb',
            borderRadius: '4px',
            transition: 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  );
}

export default OCREngine;
