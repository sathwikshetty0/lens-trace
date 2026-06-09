import { useState, useCallback, useRef } from 'react';
import type {
  PipelineStage,
  DetectionReport,
  ExtractedFrame,
  FrameScore,
  VehicleClass,
} from '../types/index';
import { SUPPORTED_VIDEO_TYPES, FRAME_INTERVAL_SECONDS } from '../types/index';
import { filterAndRankDetections } from '../utils/vehicleDetectionUtils';
import { calculatePlateRegion, expandSmallRegion } from '../utils/plateRegionUtils';
import { enhancePlateImage } from '../utils/imageEnhancement';
import { reconstructPlate } from '../utils/plateReconstructor';
import { calculateFrameCount } from '../utils/frameUtils';
import { readPlateWithNvidia, hasNvidiaApiKey } from '../utils/nvidiaOCR';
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

/** Stage-specific progress messages */
const STAGE_MESSAGES: Record<PipelineStage, string> = {
  idle: '',
  extracting_frames: 'Extracting frames...',
  detecting_vehicles: 'Detecting vehicles...',
  detecting_plate: 'Detecting plate region...',
  enhancing_image: 'Enhancing plate image...',
  running_ocr: 'Reading number plate...',
  reconstructing: 'Reconstructing plate number...',
  complete: '',
  error: '',
};

/**
 * Hook that orchestrates the full processing pipeline:
 * upload → frames (video) → detect → crop → enhance → OCR → reconstruct → report
 *
 * Manages pipeline stage state, progress percentage, and stage-specific messages.
 * Only one stage message is visible at a time.
 * Handles pipeline reset on new file upload.
 */
export function usePipeline(): {
  stage: PipelineStage;
  progress: number;
  stageMessage: string;
  results: DetectionReport | null;
  error: string | null;
  startProcessing: (file: File) => void;
  reset: () => void;
} {
  const [stage, setStage] = useState<PipelineStage>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [results, setResults] = useState<DetectionReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const processingRef = useRef<boolean>(false);
  const abortRef = useRef<boolean>(false);

  const reset = useCallback(() => {
    abortRef.current = true;
    processingRef.current = false;
    setStage('idle');
    setProgress(0);
    setResults(null);
    setError(null);
  }, []);

  const startProcessing = useCallback((file: File) => {
    // Reset any previous state on new file upload
    abortRef.current = true;

    // Use setTimeout to ensure abort signal is processed before restarting
    setTimeout(() => {
      abortRef.current = false;
      processingRef.current = true;
      setStage('idle');
      setProgress(0);
      setResults(null);
      setError(null);

      const isVideo = SUPPORTED_VIDEO_TYPES.includes(file.type);

      if (isVideo) {
        runVideoPipeline(file);
      } else {
        runImagePipeline(file);
      }
    }, 0);

    async function runImagePipeline(imageFile: File) {
      try {
        // Step 1: Load image into canvas
        setStage('detecting_vehicles');
        setProgress(10);

        const img = await loadImageFromFile(imageFile);
        const canvas = imageToCanvas(img);

        if (abortRef.current) return;

        // Step 2: Load model and detect vehicles
        setProgress(20);
        const model = await loadCocoSsdModel();

        if (abortRef.current) return;

        setProgress(30);
        const rawDetections = await model.detect(canvas);
        const vehicleDetections = filterAndRankDetections(rawDetections);

        if (abortRef.current) return;

        if (vehicleDetections.length === 0) {
          setError('No vehicle detected in this image.');
          setStage('error');
          processingRef.current = false;
          return;
        }

        const primary = vehicleDetections.find((d) => d.isPrimary) ?? vehicleDetections[0];

        // Step 3: Send to NVIDIA or crop for Tesseract
        setStage('detecting_plate');
        setProgress(45);

        if (abortRef.current) return;

        // Crop just the vehicle from the full image (using COCO-SSD bbox)
        const vehicleCrop = cropCanvas(canvas, {
          x: primary.bbox.x,
          y: primary.bbox.y,
          width: primary.bbox.width,
          height: primary.bbox.height,
        });

        if (!vehicleCrop) {
          setError('Could not crop vehicle region. Try a different image.');
          setStage('error');
          processingRef.current = false;
          return;
        }

        // Step 4+5: OCR — send FULL vehicle image to NVIDIA (it finds the plate itself)
        setStage('running_ocr');
        setProgress(55);

        if (abortRef.current) return;

        let rawText = '';
        let ocrConfidence = 0;
        let plateCanvas: HTMLCanvasElement | null = vehicleCrop;

        if (hasNvidiaApiKey()) {
          // Send the FULL vehicle image to NVIDIA — it has built-in OCR and can find the plate
          setProgress(65);
          try {
            const nvidiaResult = await readPlateWithNvidia(vehicleCrop);
            rawText = nvidiaResult.text;
            ocrConfidence = nvidiaResult.confidence;
            console.log('[LensTrace] NVIDIA OCR result:', nvidiaResult);
          } catch (nvidiaErr) {
            console.error('[LensTrace] NVIDIA OCR failed, falling back to Tesseract:', nvidiaErr);
            // Fall through to Tesseract fallback
            const worker = await loadTesseractWorker();
            if (abortRef.current) return;
            const enhanced = enhancePlateImage(vehicleCrop);
            const ocrResult = await worker.recognize(
              enhanced ? enhanced.enhancedCanvas : vehicleCrop,
              {}, { text: true }
            );
            rawText = ocrResult.data.text?.trim() ?? '';
            ocrConfidence = ocrResult.data.confidence ?? 0;
          }
        } else {
          // Fallback: heuristic crop + enhancement + Tesseract
          const broadCrop = {
            x: primary.bbox.x + primary.bbox.width * 0.1,
            y: primary.bbox.y + primary.bbox.height * 0.55,
            width: primary.bbox.width * 0.8,
            height: primary.bbox.height * 0.45,
          };

          const clampedBroadCrop = {
            x: Math.max(0, broadCrop.x),
            y: Math.max(0, broadCrop.y),
            width: Math.min(broadCrop.width, canvas.width - Math.max(0, broadCrop.x)),
            height: Math.min(broadCrop.height, canvas.height - Math.max(0, broadCrop.y)),
          };

          plateCanvas = cropCanvas(canvas, clampedBroadCrop);
          if (!plateCanvas) {
            plateCanvas = vehicleCrop;
          }

          setStage('enhancing_image');
          setProgress(60);
          const enhanced = enhancePlateImage(plateCanvas);

          setStage('running_ocr');
          setProgress(70);
          const worker = await loadTesseractWorker();
          if (abortRef.current) return;

          const ocrResult = await worker.recognize(
            enhanced ? enhanced.enhancedCanvas : plateCanvas,
            {},
            { text: true }
          );
          rawText = ocrResult.data.text?.trim() ?? '';
          ocrConfidence = ocrResult.data.confidence ?? 0;
        }

        if (abortRef.current) return;

        // Step 6: Reconstruct plate
        setStage('reconstructing');
        setProgress(85);

        const reconstructed = reconstructPlate({ rawText, confidence: ocrConfidence });

        if (abortRef.current) return;

        // Step 7: Build report
        setProgress(95);
        const originalPlateImage = canvasToDataUrl(vehicleCrop);
        const enhancedPlateImage = canvasToDataUrl(plateCanvas ?? vehicleCrop);

        const report: DetectionReport = {
          vehicleType: primary.class,
          plateNumber: reconstructed,
          confidenceScore: reconstructed.confidence,
          originalPlateImage,
          enhancedPlateImage,
        };

        setResults(report);
        setStage('complete');
        setProgress(100);
        processingRef.current = false;
      } catch (err) {
        if (abortRef.current) return;
        setError(err instanceof Error ? err.message : 'An unexpected error occurred during processing.');
        setStage('error');
        processingRef.current = false;
      }
    }

    async function runVideoPipeline(videoFile: File) {
      try {
        // Step 1: Extract frames
        setStage('extracting_frames');
        setProgress(5);

        if (abortRef.current) return;

        const frames = await extractFramesFromVideo(videoFile, (p) => {
          if (!abortRef.current) {
            // Frame extraction is ~30% of total pipeline
            setProgress(Math.round(p * 0.3));
          }
        });

        if (abortRef.current) return;

        if (frames.length === 0) {
          setError('No frames could be extracted from the video.');
          setStage('error');
          processingRef.current = false;
          return;
        }

        // Step 2: Multi-frame analysis (detect → crop → enhance → OCR → reconstruct for each frame)
        setStage('detecting_vehicles');
        setProgress(30);

        if (abortRef.current) return;

        const model = await loadCocoSsdModel();
        const worker = hasNvidiaApiKey() ? null : await loadTesseractWorker();

        if (abortRef.current) return;

        const scores: FrameScore[] = [];
        const frameReconstructedPlates: Map<number, { plate: string; confidence: number; vehicleType: VehicleClass }> = new Map();
        let bestPlateCanvas: HTMLCanvasElement | null = null;
        let bestEnhancedCanvas: HTMLCanvasElement | null = null;
        let bestVehicleType: VehicleClass = 'car';

        for (let i = 0; i < frames.length; i++) {
          if (abortRef.current) return;

          const frame = frames[i];

          try {
            // Create canvas from frame imageData
            const frameCanvas = document.createElement('canvas');
            frameCanvas.width = frame.imageData.width;
            frameCanvas.height = frame.imageData.height;
            const ctx = frameCanvas.getContext('2d');
            if (!ctx) {
              scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
              continue;
            }
            ctx.putImageData(frame.imageData, 0, 0);

            // Detect vehicles
            const rawDetections = await model.detect(frameCanvas);
            const vehicleDetections = filterAndRankDetections(rawDetections);

            if (vehicleDetections.length === 0) {
              scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
              updateVideoProgress(i, frames.length);
              continue;
            }

            const primary = vehicleDetections.find((d) => d.isPrimary) ?? vehicleDetections[0];
            const vehicleConfidence = primary.confidence;

            // Plate region detection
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

            const plateCanvas = cropCanvas(frameCanvas, expandedBounds);
            if (!plateCanvas) {
              scores.push(calculateFrameScore(vehicleConfidence, 0, true, false, frame.frameNumber));
              updateVideoProgress(i, frames.length);
              continue;
            }

            // Enhance
            const enhanced = enhancePlateImage(plateCanvas);
            if (!enhanced) {
              scores.push(calculateFrameScore(vehicleConfidence, 0, true, false, frame.frameNumber));
              updateVideoProgress(i, frames.length);
              continue;
            }

            // OCR — use NVIDIA if available, fallback to Tesseract
            let ocrRawText = '';
            let ocrFrameConfidence = 0;

            if (hasNvidiaApiKey()) {
              const nvidiaResult = await readPlateWithNvidia(plateCanvas);
              ocrRawText = nvidiaResult.text;
              ocrFrameConfidence = nvidiaResult.confidence;
            } else if (worker) {
              const ocrResult = await worker.recognize(enhanced.enhancedCanvas);
              ocrRawText = ocrResult.data.text?.trim() ?? '';
              ocrFrameConfidence = ocrResult.data.confidence ?? 0;
            }

            if (!ocrRawText) {
              scores.push(calculateFrameScore(vehicleConfidence, 0, true, false, frame.frameNumber));
              updateVideoProgress(i, frames.length);
              continue;
            }

            // Reconstruct
            const reconstructed = reconstructPlate({ rawText: ocrRawText, confidence: ocrFrameConfidence });

            scores.push(
              calculateFrameScore(vehicleConfidence, reconstructed.confidence, true, true, frame.frameNumber)
            );

            frameReconstructedPlates.set(frame.frameNumber, {
              plate: reconstructed.formattedPlate,
              confidence: reconstructed.confidence,
              vehicleType: primary.class,
            });

            // Store canvas data for potential best frame
            const avgScore = (vehicleConfidence + reconstructed.confidence) / 2;
            if (!bestPlateCanvas || avgScore > getBestScore(scores.slice(0, -1))) {
              bestPlateCanvas = plateCanvas;
              bestEnhancedCanvas = enhanced.enhancedCanvas;
              bestVehicleType = primary.class;
            }
          } catch {
            scores.push(calculateFrameScore(0, 0, false, false, frame.frameNumber));
          }

          updateVideoProgress(i, frames.length);
        }

        if (abortRef.current) return;

        // Reconstruct and report
        setStage('reconstructing');
        setProgress(92);

        const bestFrameNum = selectBestFrame(scores);
        const frameResults = buildFrameResults(scores, bestFrameNum);

        // Update plateRead in frame results with actual plate text
        for (const result of frameResults) {
          const plateData = frameReconstructedPlates.get(result.frameNumber);
          if (plateData) {
            result.plateRead = plateData.plate;
          }
        }

        if (abortRef.current) return;

        // Build final report using best frame data
        let report: DetectionReport;

        if (bestFrameNum !== null && frameReconstructedPlates.has(bestFrameNum)) {
          const bestData = frameReconstructedPlates.get(bestFrameNum)!;
          const bestScore = scores.find((s) => s.frameNumber === bestFrameNum);

          report = {
            vehicleType: bestData.vehicleType,
            plateNumber: {
              rawOCR: '',
              cleanedText: bestData.plate,
              formattedPlate: bestData.plate,
              format: 'unknown',
              confidence: bestData.confidence,
            },
            confidenceScore: bestScore?.averageScore ?? bestData.confidence,
            originalPlateImage: bestPlateCanvas ? canvasToDataUrl(bestPlateCanvas) : '',
            enhancedPlateImage: bestEnhancedCanvas ? canvasToDataUrl(bestEnhancedCanvas) : '',
            frameResults,
            bestFrameNumber: bestFrameNum,
          };
        } else {
          // No qualifying frames found
          report = {
            vehicleType: bestVehicleType,
            plateNumber: {
              rawOCR: '',
              cleanedText: '',
              formattedPlate: '',
              format: 'unknown',
              confidence: 0,
            },
            confidenceScore: 0,
            originalPlateImage: '',
            enhancedPlateImage: '',
            frameResults,
            bestFrameNumber: undefined,
          };
        }

        setResults(report);
        setStage('complete');
        setProgress(100);
        processingRef.current = false;
      } catch (err) {
        if (abortRef.current) return;
        setError(err instanceof Error ? err.message : 'An unexpected error occurred during video processing.');
        setStage('error');
        processingRef.current = false;
      }
    }

    function updateVideoProgress(frameIndex: number, totalFrames: number) {
      // Frame extraction is 0-30%, multi-frame analysis is 30-90%, reconstruction is 90-100%
      const analysisProgress = ((frameIndex + 1) / totalFrames) * 60;
      setProgress(Math.round(30 + analysisProgress));
    }
  }, []);

  const stageMessage = STAGE_MESSAGES[stage];

  return {
    stage,
    progress,
    stageMessage,
    results,
    error,
    startProcessing,
    reset,
  };
}

// =============================================================================
// Helper functions
// =============================================================================

/**
 * Loads an image from a File into an HTMLImageElement.
 */
function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image file.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Converts an HTMLImageElement to a canvas.
 */
function imageToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return canvas;
}

/**
 * Crops a region from a canvas given bounding box dimensions.
 */
function cropCanvas(
  source: HTMLCanvasElement,
  bounds: { x: number; y: number; width: number; height: number }
): HTMLCanvasElement | null {
  const w = Math.max(1, Math.round(bounds.width));
  const h = Math.max(1, Math.round(bounds.height));

  if (w <= 0 || h <= 0) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(
    source,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    0,
    0,
    w,
    h
  );

  return canvas;
}

/**
 * Converts a canvas to a data URL string.
 */
function canvasToDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png');
}

/**
 * Loads the COCO-SSD model dynamically.
 */
async function loadCocoSsdModel(): Promise<CocoSsdModel> {
  await import('@tensorflow/tfjs');
  const cocoSsd = await import('@tensorflow-models/coco-ssd');
  const model = await cocoSsd.load();
  return model as unknown as CocoSsdModel;
}

/**
 * Creates a Tesseract.js worker dynamically with plate-optimized settings.
 * Uses PSM 7 (single text line) and whitelists alphanumeric characters.
 */
async function loadTesseractWorker(): Promise<TesseractWorker> {
  const Tesseract = await import('tesseract.js');
  const worker = await Tesseract.createWorker('eng');
  // Set page segmentation mode to single line and whitelist plate chars
  await (worker as unknown as { setParameters: (params: Record<string, string>) => Promise<void> }).setParameters({
    tessedit_pageseg_mode: '7', // Treat the image as a single text line
    tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  });
  return worker as unknown as TesseractWorker;
}

/**
 * Extracts frames from a video file using the Canvas API.
 * Reports progress via callback.
 */
async function extractFramesFromVideo(
  videoFile: File,
  onProgress: (percent: number) => void
): Promise<ExtractedFrame[]> {
  const objectUrl = URL.createObjectURL(videoFile);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;

  try {
    // Load video metadata
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Failed to load video file.'));
      video.src = objectUrl;
    });

    const duration = video.duration;
    if (!isFinite(duration) || duration <= 0) {
      return [];
    }

    const totalFrames = calculateFrameCount(duration);
    if (totalFrames === 0) {
      return [];
    }

    // Wait for enough data to seek
    await new Promise<void>((resolve) => {
      if (video.readyState >= 2) {
        resolve();
      } else {
        video.oncanplay = () => resolve();
      }
    });

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      return [];
    }

    const extractedFrames: ExtractedFrame[] = [];

    for (let i = 0; i < totalFrames; i++) {
      const timestamp = i * FRAME_INTERVAL_SECONDS;

      try {
        await seekTo(video, timestamp);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

        extractedFrames.push({
          frameNumber: i,
          timestamp,
          imageData,
          thumbnailUrl: '',
          fullResUrl: '',
        });
      } catch {
        // Skip frames that fail to decode
      }

      onProgress(((i + 1) / totalFrames) * 100);
    }

    return extractedFrames;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Seeks the video element to a specific time and waits for the seek to complete.
 */
function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      resolve();
    };
    const onError = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      reject(new Error(`Seek to ${time}s failed`));
    };
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = time;
  });
}

/**
 * Gets the best average score from an array of scores (for frames with plates).
 */
function getBestScore(scores: FrameScore[]): number {
  const qualifying = scores.filter((s) => s.hasVehicle && s.hasPlate);
  if (qualifying.length === 0) return 0;
  return Math.max(...qualifying.map((s) => s.averageScore));
}
