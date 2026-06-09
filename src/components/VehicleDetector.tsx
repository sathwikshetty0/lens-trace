import { useEffect, useRef, useCallback, useState } from 'react';
import type { VehicleDetection, ExtractedFrame } from '../types/index';
import { BBOX_COLOR, BBOX_STROKE_WIDTH } from '../types/index';
import { useVehicleDetection } from '../hooks/useVehicleDetection';
import './VehicleDetector.css';

export interface VehicleDetectorProps {
  imageSource: HTMLImageElement | HTMLCanvasElement;
  onDetection: (results: VehicleDetection[]) => void;
  onBestFrame: (frame: ExtractedFrame) => void;
  onError: (error: string) => void;
  onLoadingStateChange: (loading: boolean) => void;
}

/**
 * VehicleDetector component that runs COCO-SSD inference on an image source
 * and draws bounding boxes with labels on a Canvas overlay.
 */
export function VehicleDetector({
  imageSource,
  onDetection,
  onBestFrame: _onBestFrame,
  onError,
  onLoadingStateChange,
}: VehicleDetectorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { detect, isDetecting, error } = useVehicleDetection();
  const [detections, setDetections] = useState<VehicleDetection[]>([]);
  const [hasRun, setHasRun] = useState(false);
  const runningRef = useRef(false);

  const sourceWidth = imageSource.width;
  const sourceHeight = imageSource.height;

  // Draw bounding boxes on the canvas overlay
  const drawBoundingBoxes = useCallback(
    (results: VehicleDetection[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const detection of results) {
        const { bbox } = detection;

        // Draw bounding box rectangle
        ctx.strokeStyle = BBOX_COLOR;
        ctx.lineWidth = BBOX_STROKE_WIDTH;
        ctx.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);

        // Draw label text above the bounding box
        const label = `${detection.class} ${detection.confidence.toFixed(1)}%`;
        const fontSize = 14;
        ctx.font = `bold ${fontSize}px "Outfit", system-ui, -apple-system, sans-serif`;

        const textMetrics = ctx.measureText(label);
        const textHeight = fontSize;
        const padding = 4;
        const labelX = bbox.x;
        const labelY = bbox.y - textHeight - padding * 2;

        // Draw label background
        ctx.fillStyle = BBOX_COLOR;
        ctx.fillRect(
          labelX,
          labelY,
          textMetrics.width + padding * 2,
          textHeight + padding * 2
        );

        // Draw label text
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, labelX + padding, bbox.y - padding);
      }
    },
    []
  );

  // Run detection when imageSource changes
  useEffect(() => {
    if (runningRef.current) return;

    const runDetection = async () => {
      runningRef.current = true;
      setHasRun(false);
      onLoadingStateChange(true);

      try {
        const results = await detect(imageSource);
        setDetections(results);
        setHasRun(true);
        onDetection(results);
        drawBoundingBoxes(results);
      } catch (_err) {
        // Error is handled by the hook's internal state
      } finally {
        onLoadingStateChange(false);
        runningRef.current = false;
      }
    };

    runDetection();
  }, [imageSource, detect, onDetection, onLoadingStateChange, drawBoundingBoxes]);

  // Propagate hook errors to parent
  useEffect(() => {
    if (error) {
      onError(error);
    }
  }, [error, onError]);

  // Redraw boxes when canvas mounts or detections change
  useEffect(() => {
    if (detections.length > 0) {
      drawBoundingBoxes(detections);
    }
  }, [detections, drawBoundingBoxes]);

  return (
    <div className="vehicle-detector">
      {isDetecting && (
        <div className="vehicle-detector__loading" role="status" aria-live="polite">
          <div className="vehicle-detector__spinner" aria-hidden="true" />
          <span>Detecting vehicles...</span>
        </div>
      )}

      {hasRun && !isDetecting && detections.length === 0 && (
        <div className="vehicle-detector__no-detection" role="status" aria-live="polite">
          No vehicle detected in this image
        </div>
      )}

      <div className="vehicle-detector__canvas-container">
        <canvas
          ref={canvasRef}
          className="vehicle-detector__canvas"
          width={sourceWidth}
          height={sourceHeight}
          aria-label="Vehicle detection bounding box overlay"
        />
      </div>
    </div>
  );
}
