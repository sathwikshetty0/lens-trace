// =============================================================================
// LensTrace Vehicle & Number Plate Detector - Core Types & Constants
// =============================================================================

// -----------------------------------------------------------------------------
// Upload Types
// -----------------------------------------------------------------------------

export interface UploadError {
  code: 'INVALID_TYPE' | 'SIZE_EXCEEDED' | 'CORRUPT_FILE';
  message: string;
}

// -----------------------------------------------------------------------------
// Frame Extraction Types
// -----------------------------------------------------------------------------

export interface ExtractedFrame {
  frameNumber: number;
  timestamp: number;
  imageData: ImageData;
  thumbnailUrl: string;
  fullResUrl: string;
}

// -----------------------------------------------------------------------------
// Vehicle Detection Types
// -----------------------------------------------------------------------------

export type VehicleClass = 'car' | 'motorcycle' | 'truck' | 'bus';

export interface VehicleDetection {
  class: VehicleClass;
  confidence: number;
  bbox: BoundingBox;
  isPrimary: boolean;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

// -----------------------------------------------------------------------------
// Plate Region Types
// -----------------------------------------------------------------------------

export interface PlateRegion {
  imageData: ImageData;
  canvasElement: HTMLCanvasElement;
  bounds: BoundingBox;
  vehicleType: string;
}

// -----------------------------------------------------------------------------
// Image Enhancement Types
// -----------------------------------------------------------------------------

export interface EnhancedImage {
  originalCanvas: HTMLCanvasElement;
  enhancedCanvas: HTMLCanvasElement;
  width: number;
  height: number;
}

// -----------------------------------------------------------------------------
// OCR Types
// -----------------------------------------------------------------------------

export interface OCRResult {
  rawText: string;
  confidence: number;
}

// -----------------------------------------------------------------------------
// Plate Reconstruction Types
// -----------------------------------------------------------------------------

export type PlateFormat = 'standard' | 'bh_series' | 'unknown';

export interface ReconstructedPlate {
  rawOCR: string;
  cleanedText: string;
  formattedPlate: string;
  format: PlateFormat;
  confidence: number;
}

// -----------------------------------------------------------------------------
// Report Types
// -----------------------------------------------------------------------------

export interface DetectionReport {
  vehicleType: VehicleClass;
  plateNumber: ReconstructedPlate;
  confidenceScore: number;
  originalPlateImage: string;
  enhancedPlateImage: string;
  frameResults?: FrameResult[];
  bestFrameNumber?: number;
}

export interface FrameResult {
  frameNumber: number;
  vehicleDetected: boolean;
  plateRead: string | null;
  confidence: number;
  isBestFrame: boolean;
}

export interface FrameScore {
  frameNumber: number;
  vehicleConfidence: number;
  ocrConfidence: number;
  averageScore: number;
  hasVehicle: boolean;
  hasPlate: boolean;
}

// -----------------------------------------------------------------------------
// Pipeline Types
// -----------------------------------------------------------------------------

export type PipelineStage =
  | 'idle'
  | 'extracting_frames'
  | 'detecting_vehicles'
  | 'detecting_plate'
  | 'enhancing_image'
  | 'running_ocr'
  | 'reconstructing'
  | 'complete'
  | 'error';

export interface PipelineError {
  stage: PipelineStage;
  code: string;
  message: string;
  isFatal: boolean;
  timestamp: number;
}

// -----------------------------------------------------------------------------
// Application State
// -----------------------------------------------------------------------------

export interface AppState {
  uploadedFile: File | null;
  fileType: 'image' | 'video' | null;
  pipelineStage: PipelineStage;
  stageProgress: number;
  extractedFrames: ExtractedFrame[];
  selectedFrameIndex: number;
  vehicleDetections: VehicleDetection[];
  primaryDetection: VehicleDetection | null;
  plateRegion: PlateRegion | null;
  enhancedImage: EnhancedImage | null;
  ocrResult: OCRResult | null;
  reconstructedPlate: ReconstructedPlate | null;
  frameResults: FrameResult[];
  bestFrameIndex: number | null;
  report: DetectionReport | null;
  errors: PipelineError[];
}

// =============================================================================
// Constants
// =============================================================================

// -----------------------------------------------------------------------------
// File Upload Constants
// -----------------------------------------------------------------------------

export const SUPPORTED_IMAGE_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const SUPPORTED_VIDEO_TYPES: readonly string[] = [
  'video/mp4',
  'video/quicktime',
  'video/x-msvideo',
];

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

// -----------------------------------------------------------------------------
// Vehicle Detection Constants
// -----------------------------------------------------------------------------

export const VEHICLE_CLASSES: readonly VehicleClass[] = [
  'car',
  'motorcycle',
  'truck',
  'bus',
];

export const MIN_CONFIDENCE_THRESHOLD = 50;

// -----------------------------------------------------------------------------
// Frame Extraction Constants
// -----------------------------------------------------------------------------

export const FRAME_INTERVAL_SECONDS = 1;
export const MAX_FRAMES = 60;

// -----------------------------------------------------------------------------
// Plate Region Crop Constants
// -----------------------------------------------------------------------------

export interface CropConfig {
  verticalPercent: number;
  horizontalPercent: number;
  verticalAnchor: 'bottom';
}

export const CROP_CONFIG: Record<VehicleClass, CropConfig> = {
  car: { verticalPercent: 0.25, horizontalPercent: 0.55, verticalAnchor: 'bottom' },
  truck: { verticalPercent: 0.25, horizontalPercent: 0.55, verticalAnchor: 'bottom' },
  bus: { verticalPercent: 0.25, horizontalPercent: 0.55, verticalAnchor: 'bottom' },
  motorcycle: { verticalPercent: 0.35, horizontalPercent: 0.65, verticalAnchor: 'bottom' },
};

export const MIN_PLATE_WIDTH = 20;
export const MIN_PLATE_HEIGHT = 10;
export const EXPANSION_FACTOR = 0.20;

// -----------------------------------------------------------------------------
// Image Enhancement Constants
// -----------------------------------------------------------------------------

export const MIN_OCR_WIDTH = 200;
export const MIN_OCR_HEIGHT = 100;
export const UPSCALE_FACTORS: readonly number[] = [2, 3, 4];

// -----------------------------------------------------------------------------
// Plate Reconstruction Constants
// -----------------------------------------------------------------------------

export const STANDARD_PATTERN = /^([A-Z]{2})(\d{2})([A-Z]{1,2})(\d{4})$/;
export const BH_SERIES_PATTERN = /^(\d{2})(BH)(\d{4})([A-Z]{2})$/;

export const DIGIT_CORRECTIONS: Record<string, string> = {
  'O': '0',
  'I': '1',
  'B': '8',
  'S': '5',
};

export const LETTER_CORRECTIONS: Record<string, string> = {
  '0': 'O',
  '1': 'I',
  '8': 'B',
  '5': 'S',
};

// -----------------------------------------------------------------------------
// UI Display Constants
// -----------------------------------------------------------------------------

export const VEHICLE_ICONS: Record<VehicleClass, string> = {
  car: '🚗',
  motorcycle: '🏍',
  bus: '🚌',
  truck: '🚛',
};

export const PLATE_BG_COLORS = {
  commercial: '#FFCC00',
  private: '#FFFFFF',
} as const;

export const BBOX_COLOR = '#2563eb';
export const BBOX_STROKE_WIDTH = 2;
