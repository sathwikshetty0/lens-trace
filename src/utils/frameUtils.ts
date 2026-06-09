import { MAX_FRAMES } from '../types';

/**
 * Calculates the number of frames to extract from a video.
 * Returns min(floor(duration), MAX_FRAMES) for any positive duration.
 * Returns 0 for zero or negative durations.
 */
export function calculateFrameCount(durationSeconds: number): number {
  if (durationSeconds <= 0) return 0;
  return Math.min(Math.floor(durationSeconds), MAX_FRAMES);
}
