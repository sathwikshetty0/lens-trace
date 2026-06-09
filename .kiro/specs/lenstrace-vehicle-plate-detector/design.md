# Design Document: LensTrace Vehicle & Number Plate Detector

## Overview

LensTrace ID Module 2 is a fully client-side forensic vehicle identification web application built with React. The application processes user-uploaded images and videos to detect vehicles, locate number plate regions, enhance plate images, perform OCR, and reconstruct Indian-format registration numbers.

The system operates as a sequential pipeline where each stage feeds into the next:

```
Upload → Frame Extraction (video only) → Vehicle Detection → Plate Region Detection → Image Enhancement → OCR → Plate Reconstruction → Report
```

All processing runs in the browser using TensorFlow.js (COCO-SSD model) for vehicle detection and Tesseract.js for optical character recognition. No user data is transmitted to external servers beyond static CDN asset fetches.

### Key Design Decisions

1. **Client-side only architecture**: All processing happens in the browser for data privacy and zero-backend deployment. Trade-off: limited by device compute power.
2. **Pipeline pattern**: Sequential stage-by-stage processing with clear handoffs simplifies state management and error isolation.
3. **CDN-loaded ML models**: TensorFlow.js and Tesseract.js loaded from CDN avoids bundling large models, reduces initial load time, and leverages browser caching.
4. **Canvas API for image manipulation**: Native browser Canvas API provides sufficient image processing capability without additional dependencies.
5. **Heuristic plate region detection**: Using fixed proportional cropping (bottom-center of vehicle bounding box) rather than a dedicated plate detection model. Simpler and adequate for most Indian vehicle orientations.

## Architecture

```mermaid
graph TD
    A[User Upload] --> B{File Type?}
    B -->|Image| D[Vehicle Detector]
    B -->|Video| C[Frame Extractor]
    C --> D
    D --> E[Plate Region Detector]
    E --> F[Image Enhancer]
    F --> G[OCR Engine]
    G --> H[Plate Reconstructor]
    H --> I[Report Generator]

    subgraph "ML Models (CDN)"
        J[TensorFlow.js + COCO-SSD]
        K[Tesseract.js]
    end

    D -.->|uses| J
    G -.->|uses| K
```

### Component Architecture

```mermaid
graph TD
    subgraph "React Application"
        App[App Component]
        App --> UM[UploadModule]
        App --> WS[WorkspaceArea]
        App --> RG[ReportGenerator]
        
        WS --> FE[FrameExtractor]
        WS --> VD[VehicleDetector]
        WS --> PRD[PlateRegionDetector]
        WS --> IE[ImageEnhancer]
        WS --> OCR[OCREngine]
        WS --> PR[PlateReconstructor]
    end

    subgraph "Custom Hooks"
        H1[useFileUpload]
        H2[useFrameExtraction]
        H3[useVehicleDetection]
        H4[useOCR]
        H5[usePipeline]
    end

    UM --> H1
    FE --> H2
    VD --> H3
    OCR --> H4
    App --> H5
```

### State Management

The application uses React's built-in `useState` and `useEffect` hooks for state management. A central pipeline state object tracks progress through each processing stage:

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> FileUploaded: upload valid file
    FileUploaded --> ExtractingFrames: video file
    FileUploaded --> DetectingVehicles: image file
    ExtractingFrames --> DetectingVehicles: frames ready
    DetectingVehicles --> DetectingPlate: vehicle found
    DetectingVehicles --> NoVehicle: no vehicle
    DetectingPlate --> EnhancingImage: plate region cropped
    EnhancingImage --> RunningOCR: image enhanced
    RunningOCR --> Reconstructing: OCR complete
    Reconstructing --> ReportReady: plate formatted
    ReportReady --> [*]
    NoVehicle --> [*]
```

## Components and Interfaces

### UploadModule

**Responsibility**: Accept user file input, validate file type and size, provide preview.

```typescript
interface UploadModuleProps {
  onFileAccepted: (file: File, type: 'image' | 'video') => void;
  onError: (error: UploadError) => void;
}

interface UploadError {
  code: 'INVALID_TYPE' | 'SIZE_EXCEEDED' | 'CORRUPT_FILE';
  message: string;
}

// Supported formats
const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SUPPORTED_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/x-msvideo'];
const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
```

### FrameExtractor

**Responsibility**: Extract frames from video at 1-second intervals using the Canvas API.

```typescript
interface FrameExtractorProps {
  videoFile: File;
  onProgress: (percent: number) => void;
  onComplete: (frames: ExtractedFrame[]) => void;
  onFrameSelect: (frame: ExtractedFrame) => void;
}

interface ExtractedFrame {
  frameNumber: number;
  timestamp: number; // seconds
  imageData: ImageData;
  thumbnailUrl: string; // object URL for filmstrip display
  fullResUrl: string; // object URL for full resolution display
}

// Constraints
const FRAME_INTERVAL_SECONDS = 1;
const MAX_FRAMES = 60;
const MAX_VIDEO_DURATION_SECONDS = 60;
```

### VehicleDetector

**Responsibility**: Load COCO-SSD model, run inference, filter vehicle detections.

```typescript
interface VehicleDetectorProps {
  imageSource: HTMLImageElement | HTMLCanvasElement;
  onDetection: (results: VehicleDetection[]) => void;
  onBestFrame: (frame: ExtractedFrame) => void;
  onError: (error: string) => void;
  onLoadingStateChange: (loading: boolean) => void;
}

interface VehicleDetection {
  class: 'car' | 'motorcycle' | 'truck' | 'bus';
  confidence: number; // 0–100
  bbox: BoundingBox;
  isPrimary: boolean; // highest confidence in frame
}

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const VEHICLE_CLASSES = ['car', 'motorcycle', 'truck', 'bus'];
const MIN_CONFIDENCE_THRESHOLD = 50;
const BBOX_COLOR = '#2563eb'; // electric blue
const BBOX_STROKE_WIDTH = 2;
```

### PlateRegionDetector

**Responsibility**: Crop likely plate region from detected vehicle bounding box.

```typescript
interface PlateRegionDetectorProps {
  vehicleDetection: VehicleDetection;
  sourceImage: HTMLCanvasElement;
  onPlateRegion: (region: PlateRegion) => void;
  onError: (error: string) => void;
}

interface PlateRegion {
  imageData: ImageData;
  canvasElement: HTMLCanvasElement;
  bounds: BoundingBox;
  vehicleType: string;
}

// Crop proportions by vehicle type
const CROP_CONFIG = {
  car:        { verticalPercent: 0.30, horizontalPercent: 0.60, verticalAnchor: 'bottom' },
  truck:      { verticalPercent: 0.30, horizontalPercent: 0.60, verticalAnchor: 'bottom' },
  bus:        { verticalPercent: 0.30, horizontalPercent: 0.60, verticalAnchor: 'bottom' },
  motorcycle: { verticalPercent: 0.40, horizontalPercent: 0.70, verticalAnchor: 'bottom' },
};

const MIN_PLATE_WIDTH = 20;
const MIN_PLATE_HEIGHT = 10;
const EXPANSION_FACTOR = 0.20;
```

### ImageEnhancer

**Responsibility**: Apply contrast, sharpness, upscaling, grayscale, and threshold transforms.

```typescript
interface ImageEnhancerProps {
  plateRegion: PlateRegion;
  onEnhanced: (result: EnhancedImage) => void;
  onError: (error: string) => void;
}

interface EnhancedImage {
  originalCanvas: HTMLCanvasElement; // pre-enhancement for comparison
  enhancedCanvas: HTMLCanvasElement; // post-enhancement for OCR
  width: number;
  height: number;
}

// Enhancement pipeline stages (applied in order)
type EnhancementStage = 'contrast' | 'sharpness' | 'upscale' | 'grayscale' | 'threshold';

const MIN_OCR_WIDTH = 200;
const MIN_OCR_HEIGHT = 100;
const UPSCALE_FACTORS = [2, 3, 4]; // applied minimum needed
```

### OCREngine

**Responsibility**: Run Tesseract.js on enhanced plate image, return raw text and confidence.

```typescript
interface OCREngineProps {
  enhancedImage: EnhancedImage;
  onProgress: (percent: number) => void;
  onResult: (result: OCRResult) => void;
  onError: (error: string) => void;
}

interface OCRResult {
  rawText: string;
  confidence: number; // 0–100, from Tesseract mean confidence
}
```

### PlateReconstructor

**Responsibility**: Clean OCR output, apply misread corrections, match Indian plate formats.

```typescript
interface PlateReconstructorProps {
  ocrResult: OCRResult;
  onReconstructed: (result: ReconstructedPlate) => void;
}

interface ReconstructedPlate {
  rawOCR: string;
  cleanedText: string;
  formattedPlate: string;
  format: 'standard' | 'bh_series' | 'unknown';
  confidence: number; // 0–100
}

// Indian plate format patterns
const STANDARD_PATTERN = /^([A-Z]{2})(\d{2})([A-Z]{1,2})(\d{4})$/;
const BH_SERIES_PATTERN = /^(\d{2})(BH)(\d{4})([A-Z]{2})$/;

// OCR misread correction maps
const DIGIT_CORRECTIONS: Record<string, string> = {
  'O': '0', 'I': '1', 'B': '8', 'S': '5'
};
const LETTER_CORRECTIONS: Record<string, string> = {
  '0': 'O', '1': 'I', '8': 'B', '5': 'S'
};
```

### ReportGenerator

**Responsibility**: Assemble and display final detection results in a styled dashboard.

```typescript
interface ReportGeneratorProps {
  results: DetectionReport;
  onCopyPlate: () => void;
  onFlagForReview: () => void;
}

interface DetectionReport {
  vehicleType: 'car' | 'motorcycle' | 'truck' | 'bus';
  plateNumber: ReconstructedPlate;
  confidenceScore: number;
  originalPlateImage: string; // data URL
  enhancedPlateImage: string; // data URL
  frameResults?: FrameResult[]; // for video
  bestFrameNumber?: number;
}

interface FrameResult {
  frameNumber: number;
  vehicleDetected: boolean;
  plateRead: string | null;
  confidence: number;
  isBestFrame: boolean;
}

// Vehicle type icons
const VEHICLE_ICONS: Record<string, string> = {
  car: '🚗',
  motorcycle: '🏍',
  bus: '🚌',
  truck: '🚛',
};

// Plate background colors
const PLATE_BG_COLORS = {
  commercial: '#FFCC00', // yellow for truck, bus
  private: '#FFFFFF',    // white for car, motorcycle
};
```

### Custom Hooks

```typescript
// useFileUpload - handles file validation and state
function useFileUpload(): {
  file: File | null;
  fileType: 'image' | 'video' | null;
  error: UploadError | null;
  handleFile: (file: File) => void;
  reset: () => void;
};

// useFrameExtraction - manages video frame extraction lifecycle
function useFrameExtraction(videoFile: File | null): {
  frames: ExtractedFrame[];
  progress: number;
  isExtracting: boolean;
  error: string | null;
};

// useVehicleDetection - manages model loading and inference
function useVehicleDetection(): {
  detect: (source: HTMLImageElement | HTMLCanvasElement) => Promise<VehicleDetection[]>;
  isModelLoaded: boolean;
  isDetecting: boolean;
  error: string | null;
};

// useOCR - manages Tesseract.js lifecycle
function useOCR(): {
  recognize: (canvas: HTMLCanvasElement) => Promise<OCRResult>;
  progress: number;
  isProcessing: boolean;
  error: string | null;
};

// usePipeline - orchestrates the full processing pipeline
function usePipeline(): {
  stage: PipelineStage;
  progress: number;
  results: DetectionReport | null;
  error: string | null;
  startProcessing: (file: File) => void;
  reset: () => void;
};

type PipelineStage = 
  | 'idle'
  | 'extracting_frames'
  | 'detecting_vehicles'
  | 'detecting_plate'
  | 'enhancing_image'
  | 'running_ocr'
  | 'reconstructing'
  | 'complete'
  | 'error';
```

## Data Models

### Processing State

```typescript
interface AppState {
  // Upload state
  uploadedFile: File | null;
  fileType: 'image' | 'video' | null;
  
  // Pipeline state
  pipelineStage: PipelineStage;
  stageProgress: number; // 0–100
  
  // Frame extraction state (video only)
  extractedFrames: ExtractedFrame[];
  selectedFrameIndex: number;
  
  // Detection state
  vehicleDetections: VehicleDetection[];
  primaryDetection: VehicleDetection | null;
  
  // Plate processing state
  plateRegion: PlateRegion | null;
  enhancedImage: EnhancedImage | null;
  ocrResult: OCRResult | null;
  reconstructedPlate: ReconstructedPlate | null;
  
  // Multi-frame results (video only)
  frameResults: FrameResult[];
  bestFrameIndex: number | null;
  
  // Final report
  report: DetectionReport | null;
  
  // Error state
  errors: PipelineError[];
}

interface PipelineError {
  stage: PipelineStage;
  code: string;
  message: string;
  timestamp: number;
}
```

### Image Processing Data Flow

```mermaid
graph LR
    A[Raw Upload<br/>File/Blob] --> B[HTMLImageElement<br/>or HTMLVideoElement]
    B --> C[Canvas<br/>Full Resolution]
    C --> D[Canvas<br/>Vehicle Crop]
    D --> E[Canvas<br/>Plate Region Crop]
    E --> F[Canvas<br/>Enhanced Plate]
    F --> G[Tesseract Input<br/>Canvas/ImageData]
    G --> H[Raw Text String]
    H --> I[Formatted Plate<br/>String]
```

### Enhancement Pipeline Data

```typescript
interface EnhancementPipelineConfig {
  contrast: {
    factor: number; // 1.5 default, applied via Canvas filter
  };
  sharpness: {
    kernelSize: number; // 3x3 convolution
    strength: number; // 0.5 default
  };
  upscale: {
    minWidth: number; // 200px
    minHeight: number; // 100px
    method: 'bicubic'; // via canvas imageSmoothingQuality: 'high'
  };
  grayscale: {
    method: 'luminance'; // 0.299R + 0.587G + 0.114B
  };
  threshold: {
    value: number; // 128 default, Otsu's method preferred
    mode: 'binary';
  };
}
```

### Best Frame Selection Algorithm

```typescript
interface FrameScore {
  frameNumber: number;
  vehicleConfidence: number; // 0–100
  ocrConfidence: number;    // 0–100
  averageScore: number;     // (vehicleConfidence + ocrConfidence) / 2
  hasVehicle: boolean;
  hasPlate: boolean;
}

// Selection: highest averageScore among frames where hasVehicle && hasPlate
// Tie-break: lowest frameNumber
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: File Validation Correctness

*For any* file metadata (type string and size in bytes), the validation function SHALL accept the file if and only if the type is one of [image/jpeg, image/png, image/webp, video/mp4, video/quicktime, video/x-msvideo] AND the size is ≤ 100 MB (104,857,600 bytes).

**Validates: Requirements 1.3, 1.4, 1.5**

### Property 2: Frame Extraction Count

*For any* video with duration D seconds (D > 0), the frame extractor SHALL produce exactly min(floor(D), 60) frames, with timestamps at 0, 1, 2, ..., min(floor(D), 60) - 1 seconds.

**Validates: Requirements 2.1, 2.6**

### Property 3: Vehicle Detection Filtering

*For any* array of COCO-SSD detection results (each with a class string and confidence score), the vehicle filter SHALL return only those detections where the class is one of ["car", "motorcycle", "truck", "bus"] AND the confidence score is ≥ 50.

**Validates: Requirements 3.2, 3.6**

### Property 4: Primary Vehicle Selection

*For any* non-empty array of vehicle detections within a single frame, the detection marked as `isPrimary` SHALL be the one with the highest confidence score. If multiple detections share the highest confidence, the first in array order SHALL be selected.

**Validates: Requirements 3.8**

### Property 5: Plate Region Crop Proportions

*For any* vehicle bounding box (x, y, width, height) and vehicle type, the plate crop region SHALL be: bottom 30% vertically and center 60% horizontally for car/truck/bus, or bottom 40% vertically and center 70% horizontally for motorcycle. The crop region SHALL remain within the bounds of the source image.

**Validates: Requirements 4.1, 4.2**

### Property 6: Small Plate Region Expansion

*For any* plate region with width < 20px or height < 10px, the region SHALL be expanded by 20% in each direction. The expanded region SHALL not exceed the original image bounds.

**Validates: Requirements 4.3**

### Property 7: Upscale Factor Calculation

*For any* plate region dimensions (w, h) where w < 200 or h < 100, the selected upscale factor SHALL be the minimum value from [2, 3, 4] such that w × factor ≥ 200 AND h × factor ≥ 100.

**Validates: Requirements 5.3**

### Property 8: Text Sanitization

*For any* input string, the sanitization function SHALL return a string containing only characters A-Z and 0-9 (all uppercase), with all other characters removed. The output length SHALL be ≤ the input length.

**Validates: Requirements 7.1**

### Property 9: Position-Based OCR Correction

*For any* cleaned string being matched against a known format template with defined digit and letter positions, characters in digit positions SHALL be corrected using the digit correction map (O→0, I→1, B→8, S→5) and characters in letter positions SHALL be corrected using the letter correction map (0→O, 1→I, 8→B, 5→S). Characters not in either correction map SHALL remain unchanged.

**Validates: Requirements 7.2**

### Property 10: Plate Format Reconstruction Round-Trip

*For any* valid Indian plate number in Standard format (2 letters + 2 digits + 1-2 letters + 4 digits) or BH series format (2 digits + "BH" + 4 digits + 2 letters), the reconstruction pipeline SHALL correctly identify the format and output the plate with confidence ≥ 80. For any string that does not match either format, confidence SHALL be exactly 40.

**Validates: Requirements 7.3, 7.4, 7.5, 7.6**

### Property 11: Best Frame Selection

*For any* non-empty array of frame results where at least one frame has both a vehicle and plate detected, the selected best frame SHALL be the one with the highest average of (vehicle confidence + OCR confidence) / 2, considering only frames where both `hasVehicle` and `hasPlate` are true. In case of a tie, the frame with the lowest frame number SHALL be selected.

**Validates: Requirements 8.4, 8.5, 3.7**

## Error Handling

### Error Categories

| Stage | Error Condition | User Message | Recovery |
|-------|----------------|--------------|----------|
| Upload | Invalid file type | "Unsupported file format. Please upload JPG, PNG, WebP, MP4, MOV, or AVI files." | Allow re-upload |
| Upload | File too large | "File exceeds the 100 MB limit. Please upload a smaller file." | Allow re-upload |
| Upload | Corrupt/unreadable file | "The file could not be read. It may be corrupted or in an unsupported encoding." | Allow re-upload |
| Frame Extraction | Frame decode error | Silent skip (continue processing) | Skip to next frame |
| Vehicle Detection | Model load failure | "Vehicle detection model could not be loaded. Please check your internet connection and try again." | Retry button |
| Vehicle Detection | No vehicles found | "No vehicle detected in this image." | Allow upload of different image |
| Plate Region | Zero-dimension crop | "Invalid plate region detected. Try a different image or frame." | Allow frame/image change |
| Image Enhancement | Zero-dimension input | "Invalid plate region was received. Cannot process enhancement." | Skip to results |
| OCR | Tesseract load failure | "OCR library could not be loaded. Please check your internet connection." | Retry button |
| OCR | Empty/failed result | "No text could be read from the plate region." | Display with confidence 0 |
| Clipboard | Copy failure | "Plate number could not be copied to clipboard." | Manual selection fallback |

### Error Propagation Strategy

- **Non-fatal errors** (frame decode, low confidence): Log and continue pipeline. Display results with appropriate messaging.
- **Fatal errors** (model load failure, CDN unreachable): Halt pipeline at the failed stage. Display clear error with retry option.
- **Validation errors** (invalid file): Block pipeline entry. Display error with guidance on accepted inputs.

### Error State Structure

```typescript
interface PipelineError {
  stage: PipelineStage;
  code: string;
  message: string;
  isFatal: boolean;
  timestamp: number;
}
```

The pipeline maintains an error array. Fatal errors set the pipeline stage to 'error' and prevent further processing. Non-fatal errors are recorded but allow the pipeline to continue.

## Testing Strategy

### Unit Tests

Unit tests cover specific examples, edge cases, and component integration points:

- **Upload validation**: Specific file type/size combinations (accepted and rejected)
- **Frame extraction**: Video with known duration produces correct frame count
- **Vehicle filter**: Specific COCO-SSD output arrays filtered correctly
- **Crop calculation**: Known bounding boxes produce expected crop regions
- **Enhancement pipeline ordering**: Steps execute in correct sequence
- **OCR correction**: Specific character substitutions (O→0, I→1, etc.)
- **Plate format matching**: Known valid/invalid plate strings
- **Best frame selection**: Specific frame score arrays
- **UI state transitions**: Pipeline stage progression
- **Error handling**: Each error condition produces correct user message

### Property-Based Tests

Property-based tests verify universal properties across randomized inputs using [fast-check](https://github.com/dubzzz/fast-check) (JavaScript/TypeScript PBT library).

**Configuration**: Each property test runs a minimum of 100 iterations.

**Tag format**: `Feature: lenstrace-vehicle-plate-detector, Property {N}: {title}`

| Property | Test Description | Generator Strategy |
|----------|-----------------|-------------------|
| 1: File Validation | Random MIME types and file sizes | Arbitrary strings for type + integers for size |
| 2: Frame Extraction Count | Random video durations (0.1s to 300s) | Positive floats |
| 3: Vehicle Detection Filtering | Random arrays of {class, confidence} | Arrays of {arbitrary string, integer 0-100} |
| 4: Primary Vehicle Selection | Random non-empty arrays of detections | Non-empty arrays with integer confidences |
| 5: Plate Region Crop | Random bounding boxes + vehicle types | Positive integers for dimensions + enum for type |
| 6: Small Region Expansion | Random small regions within image bounds | Small positive integers for width/height |
| 7: Upscale Factor | Random dimensions below threshold | Integers 1-199 for width, 1-99 for height |
| 8: Text Sanitization | Random Unicode strings | Arbitrary strings including special chars |
| 9: OCR Correction | Random alphanumeric strings with position templates | Strings of A-Z, 0-9 with format patterns |
| 10: Plate Reconstruction | Generated valid Indian plates + random invalid strings | Structured plate generators + arbitrary strings |
| 11: Best Frame Selection | Random arrays of frame scores | Arrays of {confidence pairs, boolean flags} |

### Integration Tests

Integration tests verify the full pipeline with realistic data:

- Complete image processing flow: upload → detection → plate read → report
- Complete video processing flow: upload → frames → multi-frame analysis → best frame → report
- CDN failure scenarios (mocked network)
- Large file handling (near 100MB boundary)
- Browser storage verification (no localStorage/IndexedDB writes)

### Visual/Snapshot Tests

- Component rendering with correct styling (colors, fonts, spacing)
- Plate number display with correct background color
- Upload zone animation
- Results card layout
- Responsive layout behavior

