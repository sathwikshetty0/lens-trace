import type { BoundingBox, VehicleClass } from '../types/index';
import {
  CROP_CONFIG,
  MIN_PLATE_WIDTH,
  MIN_PLATE_HEIGHT,
  EXPANSION_FACTOR,
} from '../types/index';

/**
 * Computes the plate crop region based on vehicle type and CROP_CONFIG.
 *
 * - Bottom X% means: y starts at (bbox.y + bbox.height * (1 - verticalPercent)),
 *   height = bbox.height * verticalPercent
 * - Center X% means: x starts at (bbox.x + bbox.width * (1 - horizontalPercent) / 2),
 *   width = bbox.width * horizontalPercent
 * - Result is clamped to image bounds [0, imageWidth] × [0, imageHeight]
 */
export function calculatePlateRegion(
  bbox: BoundingBox,
  vehicleType: VehicleClass,
  imageWidth: number,
  imageHeight: number
): BoundingBox {
  const config = CROP_CONFIG[vehicleType];

  const cropHeight = bbox.height * config.verticalPercent;
  const cropWidth = bbox.width * config.horizontalPercent;

  const cropY = bbox.y + bbox.height * (1 - config.verticalPercent);
  const cropX = bbox.x + bbox.width * (1 - config.horizontalPercent) / 2;

  return clampToImageBounds(
    { x: cropX, y: cropY, width: cropWidth, height: cropHeight },
    imageWidth,
    imageHeight
  );
}

/**
 * If region.width < MIN_PLATE_WIDTH or region.height < MIN_PLATE_HEIGHT,
 * expand by EXPANSION_FACTOR (20%) in each direction.
 * The expanded region is clamped to image bounds.
 */
export function expandSmallRegion(
  region: BoundingBox,
  imageWidth: number,
  imageHeight: number
): BoundingBox {
  if (region.width >= MIN_PLATE_WIDTH && region.height >= MIN_PLATE_HEIGHT) {
    return region;
  }

  const expandX = region.width * EXPANSION_FACTOR;
  const expandY = region.height * EXPANSION_FACTOR;

  const expanded: BoundingBox = {
    x: region.x - expandX,
    y: region.y - expandY,
    width: region.width + expandX * 2,
    height: region.height + expandY * 2,
  };

  return clampToImageBounds(expanded, imageWidth, imageHeight);
}

/**
 * Clamps a bounding box to stay within [0, imageWidth] × [0, imageHeight].
 */
export function clampToImageBounds(
  region: BoundingBox,
  imageWidth: number,
  imageHeight: number
): BoundingBox {
  let x = Math.max(0, Math.min(region.x, imageWidth));
  let y = Math.max(0, Math.min(region.y, imageHeight));
  let width = region.width;
  let height = region.height;

  // Clamp right edge
  if (x + width > imageWidth) {
    width = imageWidth - x;
  }

  // Clamp bottom edge
  if (y + height > imageHeight) {
    height = imageHeight - y;
  }

  // Ensure non-negative dimensions
  width = Math.max(0, width);
  height = Math.max(0, height);

  return { x, y, width, height };
}
