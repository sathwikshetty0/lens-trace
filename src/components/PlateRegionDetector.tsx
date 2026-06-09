import { useEffect, useRef } from 'react';
import type { VehicleDetection, PlateRegion } from '../types/index';
import { calculatePlateRegion, expandSmallRegion } from '../utils/plateRegionUtils';

export interface PlateRegionDetectorProps {
  vehicleDetection: VehicleDetection;
  sourceImage: HTMLCanvasElement;
  onPlateRegion: (region: PlateRegion) => void;
  onError: (error: string) => void;
}

/**
 * PlateRegionDetector computes the plate crop region from a detected vehicle,
 * draws a dashed bounding box overlay, and produces a cropped canvas for downstream processing.
 */
export function PlateRegionDetector({
  vehicleDetection,
  sourceImage,
  onPlateRegion,
  onError,
}: PlateRegionDetectorProps) {
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try {
      const imageWidth = sourceImage.width;
      const imageHeight = sourceImage.height;

      if (imageWidth === 0 || imageHeight === 0) {
        onError('Source image has zero dimensions.');
        return;
      }

      // Calculate the plate region based on vehicle type
      let plateRegion = calculatePlateRegion(
        vehicleDetection.bbox,
        vehicleDetection.class,
        imageWidth,
        imageHeight
      );

      // Expand if too small
      plateRegion = expandSmallRegion(plateRegion, imageWidth, imageHeight);

      // Validate computed region
      if (plateRegion.width <= 0 || plateRegion.height <= 0) {
        onError('Computed plate region has zero or negative dimensions.');
        return;
      }

      // Draw dashed bounding box overlay
      drawDashedOverlay(plateRegion, imageWidth, imageHeight);

      // Crop the plate region from source
      const croppedCanvas = cropRegion(sourceImage, plateRegion);
      const ctx = croppedCanvas.getContext('2d');

      if (!ctx) {
        onError('Failed to get canvas context for plate crop.');
        return;
      }

      const imageData = ctx.getImageData(
        0,
        0,
        croppedCanvas.width,
        croppedCanvas.height
      );

      onPlateRegion({
        imageData,
        canvasElement: croppedCanvas,
        bounds: plateRegion,
        vehicleType: vehicleDetection.class,
      });
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unknown error during plate region detection.'
      );
    }
  }, [vehicleDetection, sourceImage, onPlateRegion, onError]);

  function drawDashedOverlay(
    region: { x: number; y: number; width: number; height: number },
    canvasWidth: number,
    canvasHeight: number
  ) {
    const canvas = overlayRef.current;
    if (!canvas) return;

    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.strokeRect(region.x, region.y, region.width, region.height);
  }

  return (
    <canvas
      ref={overlayRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        pointerEvents: 'none',
      }}
    />
  );
}

/**
 * Crops the specified region from the source canvas into a new canvas.
 */
function cropRegion(
  source: HTMLCanvasElement,
  region: { x: number; y: number; width: number; height: number }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(region.width);
  canvas.height = Math.round(region.height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create canvas 2D context for cropping.');
  }

  ctx.drawImage(
    source,
    Math.round(region.x),
    Math.round(region.y),
    Math.round(region.width),
    Math.round(region.height),
    0,
    0,
    canvas.width,
    canvas.height
  );

  return canvas;
}

export default PlateRegionDetector;
