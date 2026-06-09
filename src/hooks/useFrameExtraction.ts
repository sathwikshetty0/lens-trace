import { useState, useEffect, useRef } from 'react';
import type { ExtractedFrame } from '../types';
import { FRAME_INTERVAL_SECONDS } from '../types';
import { calculateFrameCount } from '../utils/frameUtils';

interface UseFrameExtractionResult {
  frames: ExtractedFrame[];
  progress: number;
  isExtracting: boolean;
  error: string | null;
  exceedsDuration: boolean;
}

/**
 * Hook that manages video frame extraction lifecycle.
 * Creates a hidden video element, seeks to each second, and captures frames via Canvas API.
 */
export function useFrameExtraction(videoFile: File | null): UseFrameExtractionResult {
  const [frames, setFrames] = useState<ExtractedFrame[]>([]);
  const [progress, setProgress] = useState(0);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exceedsDuration, setExceedsDuration] = useState(false);
  const abortRef = useRef(false);

  useEffect(() => {
    if (!videoFile) {
      setFrames([]);
      setProgress(0);
      setIsExtracting(false);
      setError(null);
      setExceedsDuration(false);
      return;
    }

    abortRef.current = false;
    extractFrames(videoFile);

    return () => {
      abortRef.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoFile]);

  async function extractFrames(file: File): Promise<void> {
    setIsExtracting(true);
    setError(null);
    setFrames([]);
    setProgress(0);
    setExceedsDuration(false);

    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;

    try {
      // Load video metadata
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Failed to load video file'));
        video.src = objectUrl;
      });

      const duration = video.duration;
      if (!isFinite(duration) || duration <= 0) {
        setError('Video has no valid duration');
        setIsExtracting(false);
        URL.revokeObjectURL(objectUrl);
        return;
      }

      const totalFrames = calculateFrameCount(duration);
      if (totalFrames === 0) {
        setError('Video is too short to extract frames');
        setIsExtracting(false);
        URL.revokeObjectURL(objectUrl);
        return;
      }

      setExceedsDuration(duration > 60);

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
        setError('Canvas context unavailable');
        setIsExtracting(false);
        URL.revokeObjectURL(objectUrl);
        return;
      }

      const extractedFrames: ExtractedFrame[] = [];

      for (let i = 0; i < totalFrames; i++) {
        if (abortRef.current) break;

        const timestamp = i * FRAME_INTERVAL_SECONDS;

        try {
          // Seek to the target time
          await seekTo(video, timestamp);

          // Draw frame to canvas
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          // Get image data
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

          // Generate full-res blob URL
          const fullResUrl = await canvasToObjectUrl(canvas, 'image/png');

          // Generate thumbnail (scaled down)
          const thumbnailUrl = await generateThumbnail(canvas, ctx, video);

          extractedFrames.push({
            frameNumber: i,
            timestamp,
            imageData,
            thumbnailUrl,
            fullResUrl,
          });
        } catch {
          // Skip frames that fail to decode (Requirement 2.7)
          // Continue to next interval
        }

        // Report progress
        const currentProgress = Math.round(((i + 1) / totalFrames) * 100);
        setProgress(currentProgress);
      }

      if (!abortRef.current) {
        setFrames(extractedFrames);
      }
    } catch (err) {
      if (!abortRef.current) {
        setError(err instanceof Error ? err.message : 'Frame extraction failed');
      }
    } finally {
      if (!abortRef.current) {
        setIsExtracting(false);
      }
      URL.revokeObjectURL(objectUrl);
    }
  }

  return { frames, progress, isExtracting, error, exceedsDuration };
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
 * Converts a canvas to a blob object URL.
 */
function canvasToObjectUrl(canvas: HTMLCanvasElement, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(URL.createObjectURL(blob));
      } else {
        reject(new Error('Failed to generate blob from canvas'));
      }
    }, mimeType);
  });
}

/**
 * Generates a thumbnail from the current canvas content.
 * Uses a smaller canvas for the thumbnail to save memory.
 */
async function generateThumbnail(
  sourceCanvas: HTMLCanvasElement,
  _ctx: CanvasRenderingContext2D,
  _video: HTMLVideoElement
): Promise<string> {
  const THUMBNAIL_HEIGHT = 80;
  const aspect = sourceCanvas.width / sourceCanvas.height;
  const thumbnailWidth = Math.round(THUMBNAIL_HEIGHT * aspect);

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbnailWidth;
  thumbCanvas.height = THUMBNAIL_HEIGHT;
  const thumbCtx = thumbCanvas.getContext('2d');

  if (!thumbCtx) {
    throw new Error('Thumbnail canvas context unavailable');
  }

  thumbCtx.drawImage(sourceCanvas, 0, 0, thumbnailWidth, THUMBNAIL_HEIGHT);
  return canvasToObjectUrl(thumbCanvas, 'image/jpeg');
}
