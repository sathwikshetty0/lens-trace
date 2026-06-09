import { useState, useCallback, useRef } from 'react';
import type { VehicleDetection } from '../types/index';
import { filterAndRankDetections } from '../utils/vehicleDetectionUtils';

// Module-level singleton for the cached model instance
let cachedModel: CocoSsdModel | null = null;
let modelLoadPromise: Promise<CocoSsdModel> | null = null;

/**
 * Minimal type for the COCO-SSD model interface.
 * The actual model is loaded dynamically from @tensorflow-models/coco-ssd.
 */
interface CocoSsdModel {
  detect: (
    source: HTMLImageElement | HTMLCanvasElement
  ) => Promise<Array<{ class: string; score: number; bbox: [number, number, number, number] }>>;
}

/**
 * Loads the COCO-SSD model, caching the instance as a module-level singleton.
 * Concurrent calls share the same loading promise to prevent duplicate loads.
 */
async function loadModel(): Promise<CocoSsdModel> {
  if (cachedModel) {
    return cachedModel;
  }

  if (modelLoadPromise) {
    return modelLoadPromise;
  }

  modelLoadPromise = (async () => {
    // Dynamic imports: TensorFlow.js must be loaded before coco-ssd
    await import('@tensorflow/tfjs');
    const cocoSsd = await import('@tensorflow-models/coco-ssd');
    const model = await cocoSsd.load();
    cachedModel = model as unknown as CocoSsdModel;
    return cachedModel;
  })();

  try {
    return await modelLoadPromise;
  } catch (error) {
    // Reset promise so subsequent calls can retry
    modelLoadPromise = null;
    throw error;
  }
}

/**
 * Hook for vehicle detection using the COCO-SSD model.
 *
 * - Lazily loads the model on first `detect()` call (not on mount)
 * - Caches the model instance as a module-level singleton
 * - Filters detections to vehicle classes with confidence ≥ 50
 * - Marks the highest-confidence detection as isPrimary
 */
export function useVehicleDetection(): {
  detect: (source: HTMLImageElement | HTMLCanvasElement) => Promise<VehicleDetection[]>;
  isModelLoaded: boolean;
  isDetecting: boolean;
  error: string | null;
} {
  const [isModelLoaded, setIsModelLoaded] = useState<boolean>(cachedModel !== null);
  const [isDetecting, setIsDetecting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const detectingRef = useRef<boolean>(false);

  const detect = useCallback(
    async (source: HTMLImageElement | HTMLCanvasElement): Promise<VehicleDetection[]> => {
      if (detectingRef.current) {
        return [];
      }

      detectingRef.current = true;
      setIsDetecting(true);
      setError(null);

      try {
        const model = await loadModel();
        setIsModelLoaded(true);

        const rawDetections = await model.detect(source);
        const results = filterAndRankDetections(rawDetections);

        return results;
      } catch (_err) {
        const errorMessage =
          'Vehicle detection model could not be loaded. Please check your internet connection and try again.';
        setError(errorMessage);
        return [];
      } finally {
        detectingRef.current = false;
        setIsDetecting(false);
      }
    },
    []
  );

  return { detect, isModelLoaded, isDetecting, error };
}
