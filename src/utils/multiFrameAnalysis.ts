import type { FrameResult, FrameScore } from '../types/index';

/**
 * Calculates a FrameScore from raw detection values.
 * averageScore = (vehicleConfidence + ocrConfidence) / 2
 */
export function calculateFrameScore(
  vehicleConfidence: number,
  ocrConfidence: number,
  hasVehicle: boolean,
  hasPlate: boolean,
  frameNumber: number
): FrameScore {
  return {
    frameNumber,
    vehicleConfidence,
    ocrConfidence,
    averageScore: (vehicleConfidence + ocrConfidence) / 2,
    hasVehicle,
    hasPlate,
  };
}

/**
 * Selects the best frame from an array of FrameScores.
 *
 * Selection criteria:
 * - Only frames where hasVehicle AND hasPlate are both true qualify
 * - Among qualifying frames, the one with the highest averageScore is selected
 * - Tie-break: lowest frameNumber wins
 *
 * Returns the frameNumber of the best frame, or null if no qualifying frames exist.
 */
export function selectBestFrame(scores: FrameScore[]): number | null {
  const qualifying = scores.filter((s) => s.hasVehicle && s.hasPlate);

  if (qualifying.length === 0) {
    return null;
  }

  let best = qualifying[0];

  for (let i = 1; i < qualifying.length; i++) {
    const current = qualifying[i];
    if (
      current.averageScore > best.averageScore ||
      (current.averageScore === best.averageScore && current.frameNumber < best.frameNumber)
    ) {
      best = current;
    }
  }

  return best.frameNumber;
}

/**
 * Converts a FrameScore array to a FrameResult array,
 * marking the best frame with isBestFrame = true.
 */
export function buildFrameResults(
  scores: FrameScore[],
  bestFrameNumber: number | null
): FrameResult[] {
  return scores.map((score) => ({
    frameNumber: score.frameNumber,
    vehicleDetected: score.hasVehicle,
    plateRead: score.hasPlate ? `frame-${score.frameNumber}` : null,
    confidence: score.averageScore,
    isBestFrame: score.frameNumber === bestFrameNumber,
  }));
}
