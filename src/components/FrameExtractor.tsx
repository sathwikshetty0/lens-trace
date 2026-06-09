import { useEffect } from 'react';
import type { ExtractedFrame } from '../types';
import { useFrameExtraction } from '../hooks/useFrameExtraction';

export interface FrameExtractorProps {
  videoFile: File;
  onProgress: (percent: number) => void;
  onComplete: (frames: ExtractedFrame[]) => void;
  onFrameSelect: (frame: ExtractedFrame) => void;
}

/**
 * FrameExtractor component
 * Extracts frames from a video file and displays extraction progress.
 * Shows a filmstrip of thumbnails on completion.
 */
export function FrameExtractor({
  videoFile,
  onProgress,
  onComplete,
  onFrameSelect,
}: FrameExtractorProps) {
  const { frames, progress, isExtracting, error, exceedsDuration } =
    useFrameExtraction(videoFile);

  // Report progress changes to parent
  useEffect(() => {
    onProgress(progress);
  }, [progress, onProgress]);

  // Notify parent when extraction completes
  useEffect(() => {
    if (!isExtracting && frames.length > 0) {
      onComplete(frames);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExtracting, frames]);

  if (error) {
    return (
      <div className="frame-extractor frame-extractor--error" role="alert">
        <p>Frame extraction failed: {error}</p>
      </div>
    );
  }

  if (isExtracting) {
    return (
      <div className="frame-extractor frame-extractor--extracting">
        <p>Extracting frames...</p>
        <div
          className="frame-extractor__progress-bar"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Frame extraction progress"
        >
          <div
            className="frame-extractor__progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="frame-extractor__progress-text">{progress}%</p>
      </div>
    );
  }

  if (frames.length === 0) {
    return null;
  }

  return (
    <div className="frame-extractor frame-extractor--complete">
      {exceedsDuration && (
        <p className="frame-extractor__notice" role="status">
          Only the first 60 seconds were analyzed
        </p>
      )}
      <div className="frame-extractor__filmstrip" role="list" aria-label="Extracted frames">
        {frames.map((frame) => (
          <button
            key={frame.frameNumber}
            className="frame-extractor__thumbnail"
            role="listitem"
            onClick={() => onFrameSelect(frame)}
            aria-label={`Frame ${frame.frameNumber + 1} at ${frame.timestamp}s`}
            type="button"
          >
            <img
              src={frame.thumbnailUrl}
              alt={`Frame at ${frame.timestamp}s`}
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
