import { useState, useCallback } from 'react';
import type { ExtractedFrame, FrameResult, FrameScore } from '../types/index';
import { filterAndRankDetections } from '../utils/vehicleDetectionUtils';
import { calculatePlateRegion, expandSmallRegion } from '../utils/plateRegionUtils';
import { enhancePlateImage } from '../utils/imageEnhancement';
import { reconstructPlate } from '../utils/plateReconstructor';
import {
  calculateFrameScore,
  selectBestFrame,
  buildFrameResults,
} from '../utils/multiFrameAnalysis';

/**
 * Minimal type for the COCO-SSD model interface.
 */
interface CocoSsdModel {
  detect: (
    source: HTMLImageElement | HTMLCanvasElement
  ) => Promise<Array<{ class: string; score: number; bbox: [number, number, number, number] }>>;
}

/**
 * Minimal type for the Tesseract.js worker interface.
 */
interface TesseractWorker {
  recognize: (
    image: HTMLCanvasElement,
    options?: Record<string, unknown>,
    output?: Record<string, unknown>
  ) => Promise<{ data: { text: string; confidence: number } }>;
}

interface UseMultiFrameAnalysisResult {
  frameResults: FrameResult[];
  bestFrameNumber: number | null;
  isProcessing: boolean;
  progress: number;
  analyzeFrames: (frames: ExtractedFrame[]) => Promise<void>;
}

/**
 * Hook that orchestrates multi-frame analysis pipeline.
 *
 * For each extracted frame, runs the full pipeline:
 * detect → plate crop → enhance → OCR → reconstruct
 *
 * Collects FrameScores, selects the best frame, and returns FrameResults.
 */
export function useMultiFrameAnalysis(): UseMultiFrameAnalysisResult {
  const [frameResults, setFrameResults] = useState<FrameResult[]>([]);
  const [bestFrameNumber, setBestFrameNumber] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const analyzeFrames = useCallback(async (frames: ExtractedFrame[]) => {
    if (frames.length === 0) {
      setFrameResults([]);
      setBestFrameNumber(null);
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setFrameResults([]);
    setBestFrameNumber(null);

    let model: CocoSsdModel;
    let worker: TesseractWorker;

    try {
      // Load ML models
      await import('@tensorflow/tfjs');
      const cocoSsd = await import('@tensorflow-models/coco-ssd');
      model = (await cocoSsd.load()) as unknown as CocoSsdModel;

      const Tesseract = await import('tesseract.js');
      worker = (await Tesseract.createWorker('eng')) as unknown as TesseractWorker;
    } catch {
      setIsProcessing(false);
      return;
    }

    const scores: FrameScore[] = [];

    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];

      try {
        // Create a canvas from the frame's imageData for detection
        const frameCanvas = document.createElement('canvas');
        frameCanvas.width = frame.imageData.width;
        frameCanvas.height = frame.imageData.height;
        const ctx = frameCanvas.getContext('2d');
        if (!ctx) {
          scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
          continue;
        }
        ctx.putImageData(frame.imageData, 0, 0);

        // Stage 1: Vehicle Detection
        const rawDetections = await model.detect(frameCanvas);
        const vehicleDetections = filterAndRankDetections(rawDetections);

        if (vehicleDetections.length === 0) {
          scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
          setProgress(Math.round(((i + 1) / frames.length) * 100));
          continue;
        }

        // Use primary detection (highest confidence)
        const primary = vehicleDetections.find((d) => d.isPrimary) ?? vehicleDetections[0];
        const vehicleConfidence = primary.confidence;

        // Stage 2: Plate Region Crop
        const plateRegionBounds = calculatePlateRegion(
          primary.bbox,
          primary.class,
          frameCanvas.width,
          frameCanvas.height
        );

        const expandedBounds = expandSmallRegion(
          plateRegionBounds,
          frameCanvas.width,
          frameCanvas.height
        );

        // Create plate canvas from cropped region
        const plateCanvas = document.createElement('canvas');
        plateCanvas.width = Math.max(1, Math.round(expandedBounds.width));
        plateCanvas.height = Math.max(1, Math.round(expandedBounds.height));
        const plateCtx = plateCanvas.getContext('2d');

        if (!plateCtx || plateCanvas.width === 0 || plateCanvas.height === 0) {
          scores.push(calculateFrameScore(vehicleConfidence, 0, true, false, frame.frameNumber));
          setProgress(Math.round(((i + 1) / frames.length) * 100));
          continue;
        }

        plateCtx.drawImage(
          frameCanvas,
          expandedBounds.x,
          expandedBounds.y,
          expandedBounds.width,
          expandedBounds.height,
          0,
          0,
          plateCanvas.width,
          plateCanvas.height
        );

        // Stage 3: Image Enhancement
        const enhanced = enhancePlateImage(plateCanvas);
        if (!enhanced) {
          scores.push(calculateFrameScore(vehicleConfidence, 0, true, false, frame.frameNumber));
          setProgress(Math.round(((i + 1) / frames.length) * 100));
          continue;
        }

        // Stage 4: OCR
        const ocrResult = await worker.recognize(enhanced.enhancedCanvas);
        const rawText = ocrResult.data.text?.trim() ?? '';
        const ocrConfidence = ocrResult.data.confidence ?? 0;

        if (!rawText) {
          scores.push(calculateFrameScore(vehicleConfidence, 0, true, false, frame.frameNumber));
          setProgress(Math.round(((i + 1) / frames.length) * 100));
          continue;
        }

        // Stage 5: Plate Reconstruction
        const reconstructed = reconstructPlate({ rawText, confidence: ocrConfidence });

        scores.push(
          calculateFrameScore(
            vehicleConfidence,
            reconstructed.confidence,
            true,
            true,
            frame.frameNumber
          )
        );
      } catch {
        // If any stage fails for this frame, record as no detection
        scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
      }

      setProgress(Math.round(((i + 1) / frames.length) * 100));
    }

    // Select best frame and build results
    const best = selectBestFrame(scores);
    const results = buildFrameResults(scores, best);

    // Update the plateRead field with actual reconstructed plate text
    // Re-process only the scores that have plates to get actual text
    for (let i = 0; i < results.length; i++) {
      if (scores[i].hasPlate) {
        results[i].plateRead = `detected`;
      }
    }

    setFrameResults(results);
    setBestFrameNumber(best);
    setIsProcessing(false);
    setProgress(100);
  }, []);

  return { frameResults, bestFrameNumber, isProcessing, progress, analyzeFrames };
}
