import { useEffect, useRef } from 'react';
import type { OCRResult, ReconstructedPlate } from '../types/index';
import { reconstructPlate } from '../utils/plateReconstructor';

export interface PlateReconstructorProps {
  ocrResult: OCRResult;
  onReconstructed: (result: ReconstructedPlate) => void;
}

/**
 * PlateReconstructor component that takes raw OCR output,
 * applies sanitization and format matching, and passes
 * the reconstructed plate result to the parent.
 */
export function PlateReconstructor({
  ocrResult,
  onReconstructed,
}: PlateReconstructorProps) {
  const hasProcessedRef = useRef<boolean>(false);

  useEffect(() => {
    if (hasProcessedRef.current) {
      return;
    }

    hasProcessedRef.current = true;

    const result = reconstructPlate(ocrResult);
    onReconstructed(result);
  }, [ocrResult, onReconstructed]);

  return null;
}

export default PlateReconstructor;
