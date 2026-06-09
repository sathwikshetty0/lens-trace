# Implementation Plan: LensTrace Vehicle & Number Plate Detector

## Overview

Implement a fully client-side forensic vehicle identification React web application. The system processes uploaded images/videos through a sequential pipeline: upload → frame extraction → vehicle detection (TensorFlow.js COCO-SSD) → plate region cropping → image enhancement → OCR (Tesseract.js) → Indian plate reconstruction → report display. All processing runs in-browser with no server-side data transmission.

## Tasks

- [x] 1. Set up project structure, core interfaces, and dependencies
  - [x] 1.1 Initialize React project with TypeScript and install dependencies
    - Create React + TypeScript project (Vite recommended)
    - Install dependencies: `@tensorflow/tfjs`, `@tensorflow-models/coco-ssd`, `tesseract.js`, `fast-check` (dev)
    - Configure TypeScript strict mode
    - Add Google Fonts (Outfit, Space Mono) to index.html
    - _Requirements: 12.4, 12.5_

  - [x] 1.2 Define core TypeScript interfaces and types
    - Create `src/types/index.ts` with all shared interfaces: `UploadError`, `ExtractedFrame`, `VehicleDetection`, `BoundingBox`, `PlateRegion`, `EnhancedImage`, `OCRResult`, `ReconstructedPlate`, `DetectionReport`, `FrameResult`, `FrameScore`, `PipelineStage`, `PipelineError`, `AppState`
    - Define constants: supported file types, max file size, vehicle classes, confidence threshold, crop configs, enhancement configs, plate format patterns, correction maps
    - _Requirements: 1.3, 3.2, 4.1, 4.2, 5.3, 7.1, 7.2, 7.3, 7.4_

  - [x] 1.3 Set up global styles and design tokens
    - Create CSS variables for colors: primary background (#ffffff), accent (#2563eb), secondary (#1e293b)
    - Configure font families (Outfit for UI, Space Mono for data)
    - Set up card-based layout styles: 8px border-radius, box-shadow, 16px spacing
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.7_

- [x] 2. Implement file upload module
  - [x] 2.1 Create UploadModule component with drag-and-drop and click-to-browse
    - Implement drag-and-drop zone with `onDragOver`, `onDragLeave`, `onDrop` handlers
    - Implement hidden file input triggered by click on drop zone
    - Add animated border pulse effect (transparent ↔ electric blue, 2s cycle)
    - Display image preview when valid image is uploaded
    - Reset previous results when new file is uploaded
    - _Requirements: 1.1, 1.2, 1.6, 1.8, 12.6_

  - [x] 2.2 Implement useFileUpload hook with validation logic
    - Validate file MIME type against supported list (JPG, PNG, WebP, MP4, MOV, AVI)
    - Validate file size ≤ 100 MB
    - Detect corrupt/unreadable files using FileReader error handling
    - Return appropriate error codes and messages for each validation failure
    - Determine file category ('image' | 'video') from MIME type
    - _Requirements: 1.3, 1.4, 1.5, 1.9_

  - [x] 2.3 Write property test for file validation
    - **Property 1: File Validation Correctness**
    - Generate random MIME type strings and file sizes; assert acceptance iff type is in supported list AND size ≤ 104,857,600 bytes
    - **Validates: Requirements 1.3, 1.4, 1.5**

  - [x] 2.4 Write unit tests for UploadModule
    - Test valid file types accepted, invalid rejected with correct error messages
    - Test file size boundary (exactly 100MB, 100MB+1 byte)
    - Test reset behavior on re-upload
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.8_

- [x] 3. Implement video frame extraction
  - [x] 3.1 Create FrameExtractor component and useFrameExtraction hook
    - Use HTMLVideoElement + Canvas API to seek and capture frames at 1-second intervals
    - Cap at 60 frames maximum; display notice if video > 60s
    - Generate thumbnail URLs (object URLs) for filmstrip display
    - Report extraction progress as percentage
    - Skip frames that fail to decode and continue to next interval
    - _Requirements: 2.1, 2.2, 2.4, 2.6, 2.7_

  - [x] 3.2 Create Filmstrip UI component
    - Render horizontal scrollable strip of thumbnail images
    - Handle click on thumbnail to display frame at full resolution in workspace
    - Highlight selected frame thumbnail
    - _Requirements: 2.3, 2.5_

  - [x] 3.3 Write property test for frame extraction count
    - **Property 2: Frame Extraction Count**
    - Generate random video durations (0.1–300s); assert frame count equals min(floor(D), 60)
    - **Validates: Requirements 2.1, 2.6**

  - [x] 3.4 Write unit tests for FrameExtractor
    - Test frame count for videos of various durations (5s, 60s, 120s)
    - Test progress reporting accuracy
    - Test frame skip on decode error
    - _Requirements: 2.1, 2.2, 2.6, 2.7_

- [x] 4. Implement vehicle detection
  - [x] 4.1 Create useVehicleDetection hook with COCO-SSD model management
    - Load COCO-SSD model from TensorFlow.js CDN (lazy load, cache model instance)
    - Run inference on provided image/canvas source
    - Filter results: keep only classes ["car", "motorcycle", "truck", "bus"] with confidence ≥ 50
    - Mark highest-confidence detection as `isPrimary`
    - Handle model load failure with appropriate error message
    - _Requirements: 3.1, 3.2, 3.8, 3.9, 11.2_

  - [x] 4.2 Create VehicleDetector component with bounding box overlay
    - Draw bounding boxes on detected vehicles using Canvas overlay (electric blue #2563eb, 2px stroke)
    - Display vehicle class label and confidence percentage above each bounding box
    - Show "Detecting vehicles..." loading indicator during model load/inference
    - Display "No vehicle detected in this image" when no qualifying detections
    - _Requirements: 3.3, 3.4, 3.5, 3.6_

  - [x] 4.3 Write property test for vehicle detection filtering
    - **Property 3: Vehicle Detection Filtering**
    - Generate random arrays of {class: string, confidence: number}; assert only vehicle classes with confidence ≥ 50 pass filter
    - **Validates: Requirements 3.2, 3.6**

  - [x] 4.4 Write property test for primary vehicle selection
    - **Property 4: Primary Vehicle Selection**
    - Generate non-empty arrays of detections with random confidences; assert isPrimary is assigned to highest confidence (first in array on tie)
    - **Validates: Requirements 3.8**

- [x] 5. Implement plate region detection
  - [x] 5.1 Create PlateRegionDetector component and crop logic
    - Implement crop calculation: bottom 30% × center 60% for car/truck/bus; bottom 40% × center 70% for motorcycle
    - Expand crop region by 20% if width < 20px or height < 10px (clamped to image bounds)
    - Draw dashed bounding box on displayed image around the cropped plate region
    - Handle edge cases: crop region at image boundaries
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 5.2 Write property test for plate region crop proportions
    - **Property 5: Plate Region Crop Proportions**
    - Generate random bounding boxes and vehicle types; assert correct proportions and bounds clamping
    - **Validates: Requirements 4.1, 4.2**

  - [x] 5.3 Write property test for small plate region expansion
    - **Property 6: Small Plate Region Expansion**
    - Generate small plate regions (width < 20 or height < 10) within image bounds; assert 20% expansion that stays within image bounds
    - **Validates: Requirements 4.3**

- [x] 6. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement image enhancement pipeline
  - [x] 7.1 Create ImageEnhancer component with sequential processing stages
    - Apply contrast enhancement (Canvas filter or pixel manipulation)
    - Apply sharpness enhancement (3×3 convolution kernel)
    - Apply bicubic upscaling if width < 200 or height < 100 (minimum factor from [2, 3, 4])
    - Convert to grayscale using luminance formula (0.299R + 0.587G + 0.114B)
    - Apply binary threshold (128 default) for black-and-white output
    - Retain pre-enhancement canvas for before/after comparison
    - Handle zero-dimension input with error message
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

  - [x] 7.2 Write property test for upscale factor calculation
    - **Property 7: Upscale Factor Calculation**
    - Generate random dimensions (w: 1–199, h: 1–99); assert minimum upscale factor from [2, 3, 4] such that w×factor ≥ 200 AND h×factor ≥ 100
    - **Validates: Requirements 5.3**

  - [x] 7.3 Write unit tests for enhancement pipeline
    - Test pipeline stage ordering (contrast → sharpness → upscale → grayscale → threshold)
    - Test zero-dimension input handling
    - Test that pre-enhancement image is retained
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 5.7, 5.8_

- [x] 8. Implement OCR engine
  - [x] 8.1 Create useOCR hook and OCREngine component
    - Load Tesseract.js from CDN with English language configuration
    - Process enhanced plate canvas through Tesseract.js recognize()
    - Report real-time progress from Tesseract.js progress callbacks
    - Return raw text and confidence (mean confidence from Tesseract)
    - Handle empty results: return empty string with confidence 0
    - Handle Tesseract load failure with appropriate error message
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 11.3_

  - [x] 8.2 Write unit tests for OCR engine
    - Test progress callback forwarding
    - Test empty result handling
    - Test error state on load failure
    - _Requirements: 6.2, 6.3, 6.4_

- [x] 9. Implement plate number reconstruction
  - [x] 9.1 Create PlateReconstructor logic module
    - Implement text sanitization: strip non-alphanumeric, uppercase
    - Implement position-based OCR misread correction (O→0, I→1, B→8, S→5 in digit positions; 0→O, 1→I, 8→B, 5→S in letter positions)
    - Match against Standard IND format: 2 letters + 2 digits + 1-2 letters + 4 digits
    - Match against BH series format: 2 digits + "BH" + 4 digits + 2 letters
    - Assign confidence ≥ 80 for valid format match, exactly 40 for no match
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x] 9.2 Write property test for text sanitization
    - **Property 8: Text Sanitization**
    - Generate random Unicode strings; assert output contains only A-Z, 0-9 and length ≤ input length
    - **Validates: Requirements 7.1**

  - [x] 9.3 Write property test for OCR correction
    - **Property 9: Position-Based OCR Correction**
    - Generate alphanumeric strings with format templates; assert correct character substitutions at digit/letter positions
    - **Validates: Requirements 7.2**

  - [x] 9.4 Write property test for plate format reconstruction
    - **Property 10: Plate Format Reconstruction Round-Trip**
    - Generate valid Standard and BH plates; assert format detected and confidence ≥ 80. Generate invalid strings; assert confidence = 40
    - **Validates: Requirements 7.3, 7.4, 7.5, 7.6**

- [x] 10. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Implement multi-frame analysis and best frame selection
  - [x] 11.1 Implement multi-frame pipeline orchestration
    - Process each extracted frame independently through the full pipeline (detection → plate crop → enhance → OCR → reconstruct)
    - Collect FrameResult for each frame: frameNumber, vehicleDetected, plateRead, confidence
    - Implement best frame selection: highest average of (vehicleConfidence + ocrConfidence) / 2 among frames with both vehicle and plate detected
    - Tie-break: lowest frame number wins
    - _Requirements: 8.1, 8.4, 8.5, 8.6_

  - [x] 11.2 Write property test for best frame selection
    - **Property 11: Best Frame Selection**
    - Generate arrays of frame scores with random confidences and boolean flags; assert correct best frame selection with tie-breaking
    - **Validates: Requirements 8.4, 8.5, 3.7**

  - [x] 11.3 Write unit tests for multi-frame analysis
    - Test all-frames-processed scenario
    - Test tie-breaking on equal confidence
    - Test no-vehicle-detected scenario across all frames
    - _Requirements: 8.1, 8.4, 8.5_

- [x] 12. Implement report generator and output display
  - [x] 12.1 Create ReportGenerator component with results dashboard
    - Display vehicle type with icon (🚗 car, 🏍 motorcycle, 🚌 bus, 🚛 truck)
    - Display plate number styled as Indian plate: yellow background for truck/bus, white for car/motorcycle
    - Display confidence score as percentage with one decimal place
    - Display before/after plate image comparison (side-by-side)
    - Render results with slide-up animation (300ms)
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 10.4_

  - [x] 12.2 Implement multi-frame results table
    - Display table with columns: Frame Number, Vehicle Detected, Plate Read, Confidence Score
    - Highlight Best_Frame row with differentiated background color
    - Show "—" for plate read and 0 for confidence on frames with no vehicle
    - _Requirements: 8.2, 8.3_

  - [x] 12.3 Implement Copy to Clipboard and Flag for Review actions
    - Copy plate number to clipboard on button click; show confirmation for 3 seconds
    - Handle clipboard API failure with error message
    - Show "Flag for Review" button when confidence < 60%
    - Apply visual flag styling (warning icon, border change) on flag click
    - _Requirements: 9.5, 9.6, 9.7, 9.8_

  - [x] 12.4 Write unit tests for ReportGenerator
    - Test correct vehicle icon display per type
    - Test plate background color (yellow vs white)
    - Test confidence formatting (one decimal)
    - Test Flag for Review visibility threshold
    - _Requirements: 9.1, 9.2, 9.3, 9.6_

- [x] 13. Implement pipeline orchestration and UX flow
  - [x] 13.1 Create usePipeline hook to wire all stages together
    - Orchestrate sequential processing: upload → frames (video) → detect → crop → enhance → OCR → reconstruct → report
    - Manage pipeline stage state and progress percentage
    - Display stage-specific messages: "Extracting frames...", "Detecting vehicles...", "Reading number plate..."
    - Ensure only one stage message is visible at a time
    - Handle pipeline reset on new file upload
    - _Requirements: 10.1, 10.2, 10.3, 10.5, 1.8_

  - [x] 13.2 Ensure client-side only processing constraints
    - Verify no outbound network requests with user data (only CDN fetches allowed)
    - Ensure no writes to localStorage, IndexedDB, or cookies
    - Confirm all data discarded on page close (no persistence)
    - Handle CDN unreachable scenarios with appropriate error messages
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [x] 13.3 Write integration tests for full pipeline
    - Test complete image flow: upload → detection → plate read → report
    - Test complete video flow: upload → frames → multi-frame analysis → best frame → report
    - Test CDN failure scenarios (mocked)
    - Test no-persistence verification (no localStorage/IndexedDB writes)
    - _Requirements: 11.1, 11.5, 11.7_

- [x] 14. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The project uses TypeScript throughout as specified in the design document
- TensorFlow.js and Tesseract.js are loaded from CDN, not bundled
- All image processing uses the native Canvas API
- fast-check is used for property-based testing

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["2.1", "2.2", "3.1", "3.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "3.3", "3.4", "4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4", "5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "7.1"] },
    { "id": 6, "tasks": ["7.2", "7.3", "8.1"] },
    { "id": 7, "tasks": ["8.2", "9.1"] },
    { "id": 8, "tasks": ["9.2", "9.3", "9.4"] },
    { "id": 9, "tasks": ["11.1"] },
    { "id": 10, "tasks": ["11.2", "11.3", "12.1", "12.2", "12.3"] },
    { "id": 11, "tasks": ["12.4", "13.1"] },
    { "id": 12, "tasks": ["13.2", "13.3"] }
  ]
}
```
