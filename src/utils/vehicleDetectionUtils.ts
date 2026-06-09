import type { VehicleDetection, VehicleClass } from '../types/index';
import { VEHICLE_CLASSES, MIN_CONFIDENCE_THRESHOLD } from '../types/index';

/**
 * Raw detection result from COCO-SSD model.
 */
export interface RawDetection {
  class: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height]
}

/**
 * Filters raw COCO-SSD detections to vehicle classes with confidence ≥ threshold,
 * converts to VehicleDetection format, and marks the highest-confidence detection
 * as isPrimary (first in array wins on tie).
 */
export function filterAndRankDetections(
  rawDetections: Array<{ class: string; score: number; bbox: [number, number, number, number] }>
): VehicleDetection[] {
  const vehicleClassSet = new Set<string>(VEHICLE_CLASSES);

  const filtered: VehicleDetection[] = rawDetections
    .filter(
      (d) =>
        vehicleClassSet.has(d.class) &&
        d.score * 100 >= MIN_CONFIDENCE_THRESHOLD
    )
    .map((d) => ({
      class: d.class as VehicleClass,
      confidence: d.score * 100,
      bbox: {
        x: d.bbox[0],
        y: d.bbox[1],
        width: d.bbox[2],
        height: d.bbox[3],
      },
      isPrimary: false,
    }));

  if (filtered.length > 0) {
    let primaryIndex = 0;
    let maxConfidence = filtered[0].confidence;

    for (let i = 1; i < filtered.length; i++) {
      if (filtered[i].confidence > maxConfidence) {
        maxConfidence = filtered[i].confidence;
        primaryIndex = i;
      }
    }

    filtered[primaryIndex].isPrimary = true;
  }

  return filtered;
}
