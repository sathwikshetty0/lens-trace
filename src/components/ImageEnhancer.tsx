import { useEffect } from 'react';
import type { PlateRegion, EnhancedImage } from '../types/index';
import { enhancePlateRegion } from '../utils/imageEnhancement';

export interface ImageEnhancerProps {
  plateRegion: PlateRegion;
  onEnhanced: (result: EnhancedImage) => void;
  onError: (error: string) => void;
}

/**
 * ImageEnhancer component that accepts a PlateRegion, runs the full
 * enhancement pipeline (contrast → sharpness → upscale → grayscale → threshold),
 * and passes the result to the parent via the onEnhanced callback.
 *
 * Handles zero-dimension input by calling onError with an appropriate message.
 */
export function ImageEnhancer({
  plateRegion,
  onEnhanced,
  onError,
}: ImageEnhancerProps) {
  useEffect(() => {
    try {
      const { canvasElement } = plateRegion;

      // Check for zero-dimension input
      if (canvasElement.width === 0 || canvasElement.height === 0) {
        onError('Invalid plate region was received. Cannot process enhancement.');
        return;
      }

      const result = enhancePlateRegion(plateRegion);

      if (result === null) {
        onError('Invalid plate region was received. Cannot process enhancement.');
        return;
      }

      onEnhanced(result);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unknown error during image enhancement.'
      );
    }
  }, [plateRegion, onEnhanced, onError]);

  // This component performs processing only; no visual output
  return null;
}

export default ImageEnhancer;
