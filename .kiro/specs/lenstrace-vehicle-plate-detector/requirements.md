# Requirements Document

## Introduction

LensTrace ID — Module 2: Vehicle & Number Plate Detector is a forensic vehicle identification tool built as a production-grade React web application. Users upload a photo or video, and the application detects vehicle types (car, motorcycle, truck, bus), locates the number plate region, enhances the plate image, performs OCR, and reconstructs Indian-format number plates. All processing runs 100% client-side using TensorFlow.js (COCO-SSD model) for vehicle detection and Tesseract.js for OCR.

## Glossary

- **Upload_Module**: The component responsible for accepting user file uploads via drag-and-drop or click interactions
- **Frame_Extractor**: The component that extracts individual frames from uploaded video files using the Canvas API
- **Vehicle_Detector**: The component that uses TensorFlow.js with the COCO-SSD model to detect and classify vehicles in images
- **Plate_Region_Detector**: The component that identifies and crops the likely number plate region from a detected vehicle
- **Image_Enhancer**: The component that applies contrast, sharpness, upscaling, grayscale, and threshold transformations to plate region images
- **OCR_Engine**: The component that uses Tesseract.js to extract text from enhanced plate region images
- **Plate_Reconstructor**: The component that post-processes raw OCR output to match Indian number plate formats
- **Report_Generator**: The component that assembles and displays the final detection results dashboard
- **Filmstrip**: The horizontal scrollable strip of thumbnail images extracted from a video
- **Confidence_Score**: A numeric value between 0 and 100 representing the certainty of a detection or OCR result
- **IND_Format**: Indian vehicle registration number plate format, including Standard (XX 00 XX 0000) and BH series (00 BH 0000 XX)
- **Best_Frame**: The video frame selected as having the highest combined vehicle detection confidence and OCR clarity

## Requirements

### Requirement 1: File Upload

**User Story:** As a forensic analyst, I want to upload images or videos of vehicles, so that the system can detect and read number plates from them.

#### Acceptance Criteria

1. THE Upload_Module SHALL accept file uploads via drag-and-drop interaction onto the upload zone
2. THE Upload_Module SHALL accept file uploads via a click-to-browse file dialog
3. WHEN a file is uploaded, THE Upload_Module SHALL validate that the file type is one of JPG, PNG, WebP, MP4, MOV, or AVI and that the file size does not exceed 100 MB
4. IF an unsupported file type is uploaded, THEN THE Upload_Module SHALL display an error message stating the accepted file formats
5. IF an uploaded file exceeds the 100 MB size limit, THEN THE Upload_Module SHALL display an error message indicating the maximum allowed file size
6. WHEN a valid image file is uploaded, THE Upload_Module SHALL display the image as a preview in the workspace area
7. WHEN a valid video file is uploaded, THE Upload_Module SHALL pass the file to the Frame_Extractor for processing
8. WHEN a new file is uploaded while a previous file is already loaded, THE Upload_Module SHALL replace the previous file and reset any prior detection results
9. IF an uploaded file cannot be read or decoded by the browser despite having a supported extension, THEN THE Upload_Module SHALL display an error message indicating the file is corrupted or unreadable

### Requirement 2: Video Frame Extraction

**User Story:** As a forensic analyst, I want the system to extract frames from uploaded videos, so that multiple angles and moments can be analyzed for the clearest plate read.

#### Acceptance Criteria

1. WHEN a video file is received, THE Frame_Extractor SHALL extract frames at intervals of 1 second throughout the video duration
2. WHILE frames are being extracted, THE Frame_Extractor SHALL display a progress indicator showing the percentage of extraction completed based on current time position relative to total video duration
3. WHEN frame extraction is complete, THE Frame_Extractor SHALL display all extracted frames as a horizontal Filmstrip of thumbnails
4. THE Frame_Extractor SHALL use the Canvas API to capture frame data from the video element at a resolution matching the source video dimensions
5. WHEN a user clicks a thumbnail in the Filmstrip, THE Frame_Extractor SHALL display that frame at full resolution in the workspace area
6. IF the video duration exceeds 60 seconds, THEN THE Frame_Extractor SHALL extract a maximum of 60 frames (one per second for the first 60 seconds) and display a notice indicating that only the first 60 seconds were analyzed
7. IF a frame cannot be extracted at a given timestamp due to a decoding error, THEN THE Frame_Extractor SHALL skip that frame and continue extraction at the next interval

### Requirement 3: Vehicle Detection

**User Story:** As a forensic analyst, I want the system to detect and classify vehicles in uploaded images or extracted frames, so that I can confirm the vehicle type before plate analysis.

#### Acceptance Criteria

1. WHEN an image is uploaded or frame extraction is complete, THE Vehicle_Detector SHALL load the COCO-SSD model from the TensorFlow.js CDN if not already loaded
2. WHEN the COCO-SSD model completes inference, THE Vehicle_Detector SHALL classify detected objects and retain only detections with class "car", "motorcycle", "truck", or "bus" that have a Confidence_Score of 50 or above
3. WHEN a vehicle is detected, THE Vehicle_Detector SHALL draw a bounding box around the detected vehicle on the displayed image using the electric blue (#2563eb) color with 2px stroke width
4. WHEN a vehicle is detected, THE Vehicle_Detector SHALL display the vehicle class label and Confidence_Score as a percentage above the bounding box
5. WHILE the model is loading or running inference, THE Vehicle_Detector SHALL display a loading indicator with the text "Detecting vehicles..."
6. IF no vehicle with a Confidence_Score of 50 or above is detected in an image or frame, THEN THE Vehicle_Detector SHALL display a message stating "No vehicle detected in this image"
7. WHEN multiple frames are available from a video, THE Vehicle_Detector SHALL run detection on all frames and identify the frame with the highest Confidence_Score as the primary candidate for plate analysis
8. IF multiple vehicles are detected in a single image or frame, THEN THE Vehicle_Detector SHALL select the vehicle with the highest Confidence_Score for plate region detection and draw bounding boxes on all detected vehicles
9. IF the COCO-SSD model fails to load from the CDN, THEN THE Vehicle_Detector SHALL display an error message stating "Vehicle detection model could not be loaded. Please check your internet connection and try again."

### Requirement 4: Number Plate Region Detection

**User Story:** As a forensic analyst, I want the system to locate the number plate region on a detected vehicle, so that OCR can be performed on the plate area.

#### Acceptance Criteria

1. WHEN a vehicle of type "car", "truck", or "bus" is detected, THE Plate_Region_Detector SHALL crop a region from the bottom 30% vertically and center 60% horizontally of the vehicle bounding box as the likely plate area
2. WHEN a vehicle of type "motorcycle" is detected, THE Plate_Region_Detector SHALL crop a region from the bottom 40% vertically and center 70% horizontally of the vehicle bounding box as the likely plate area
3. IF the cropped plate region is smaller than 20 pixels in width or 10 pixels in height, THEN THE Plate_Region_Detector SHALL expand the crop region by 20% in each direction while remaining within the original image bounds
4. WHEN a plate region is cropped, THE Plate_Region_Detector SHALL draw a secondary bounding box on the displayed image around the cropped plate region using a dashed line style
5. WHEN a plate region is successfully cropped, THE Plate_Region_Detector SHALL pass the cropped image to the Image_Enhancer for processing

### Requirement 5: Image Enhancement Pipeline

**User Story:** As a forensic analyst, I want the plate region to be enhanced for optimal OCR accuracy, so that even low-resolution plates can be read.

#### Acceptance Criteria

1. WHEN a cropped plate region is received, THE Image_Enhancer SHALL apply contrast enhancement as the first processing step in the pipeline
2. WHEN a cropped plate region is received, THE Image_Enhancer SHALL apply sharpness enhancement as the second processing step in the pipeline
3. IF the plate region resolution is below 100 pixels in width or 50 pixels in height, THEN THE Image_Enhancer SHALL apply bicubic upscaling using the minimum magnification factor (2x, 3x, or 4x) that brings both dimensions to at least 200 pixels wide and 100 pixels tall
4. THE Image_Enhancer SHALL convert the enhanced image to grayscale after contrast, sharpness, and upscaling steps are complete
5. THE Image_Enhancer SHALL apply a binary threshold to the grayscale image producing a two-tone (black and white) output where text pixels are black and background pixels are white
6. WHEN enhancement is complete, THE Image_Enhancer SHALL pass the processed image to the OCR_Engine
7. THE Image_Enhancer SHALL retain the pre-enhancement image for before/after comparison display
8. IF the cropped plate region has zero width or zero height, THEN THE Image_Enhancer SHALL skip processing and report an error message indicating an invalid plate region was received

### Requirement 6: OCR and Plate Number Extraction

**User Story:** As a forensic analyst, I want the system to read text from the enhanced plate image using OCR, so that the vehicle registration number can be identified.

#### Acceptance Criteria

1. WHEN an enhanced plate image is received, THE OCR_Engine SHALL process the image using Tesseract.js loaded from the CDN with the English language configuration for character recognition
2. WHILE OCR is in progress, THE OCR_Engine SHALL display a progress indicator showing the Tesseract.js processing percentage
3. WHEN OCR is complete, THE OCR_Engine SHALL pass the raw text output and a Confidence_Score (derived from the Tesseract.js mean confidence value) to the Plate_Reconstructor
4. IF Tesseract.js returns an empty result or fails to process the image, THEN THE OCR_Engine SHALL output an empty string with a Confidence_Score of 0 and display a message indicating that no text could be read from the plate region

### Requirement 7: Indian Plate Number Reconstruction

**User Story:** As a forensic analyst, I want OCR output to be cleaned and formatted to match Indian number plate standards, so that I get an accurate, readable plate number.

#### Acceptance Criteria

1. WHEN raw OCR text is received, THE Plate_Reconstructor SHALL strip all characters that are not alphanumeric (A-Z, 0-9) and return the remaining characters as a single uppercase string
2. WHEN the cleaned text is being matched against an IND_Format pattern, THE Plate_Reconstructor SHALL apply position-based OCR misread correction: characters in digit positions SHALL be corrected to their digit equivalents ("O" → "0", "I" → "1", "B" → "8", "S" → "5") and characters in letter positions SHALL be corrected to their letter equivalents ("0" → "O", "1" → "I", "8" → "B", "5" → "S")
3. WHEN cleaned text is available, THE Plate_Reconstructor SHALL match against the Standard IND_Format pattern first: two letters, two digits, one or two letters, four digits (e.g., MH 12 AB 1234)
4. IF no Standard IND_Format match is found, THEN THE Plate_Reconstructor SHALL match against the BH series IND_Format pattern: two digits, "BH", four digits, two letters (e.g., 22 BH 1234 AB)
5. WHEN a valid IND_Format match is found, THE Plate_Reconstructor SHALL output the formatted plate number with a Confidence_Score of 80 or above
6. IF no valid IND_Format match is found after checking both Standard and BH patterns, THEN THE Plate_Reconstructor SHALL output the cleaned text and assign a Confidence_Score of 40
7. WHEN plate reconstruction is complete, THE Report_Generator SHALL display both the raw OCR output and the cleaned/reconstructed plate number side by side for comparison

### Requirement 8: Multi-Frame Analysis

**User Story:** As a forensic analyst, I want the system to analyze all extracted video frames and present a comparison, so that I can verify which frame produced the most reliable plate read.

#### Acceptance Criteria

1. WHEN multiple frames are extracted from a video, THE Vehicle_Detector SHALL process each frame independently through the full detection pipeline (vehicle detection, plate region detection, image enhancement, OCR, and plate reconstruction)
2. WHEN all frames have been processed, THE Report_Generator SHALL display a results table with columns: Frame Number, Vehicle Detected (yes/no), Plate Read, Confidence_Score, where frames with no vehicle detected display "—" for Plate Read and 0 for Confidence_Score
3. WHEN the Best_Frame has been determined, THE Report_Generator SHALL visually distinguish the Best_Frame row in the results table from all other rows using a differentiated background color
4. THE Report_Generator SHALL select the Best_Frame as the frame with the highest average of vehicle detection Confidence_Score and OCR Confidence_Score, considering only frames where both a vehicle and a plate were successfully detected
5. IF two or more frames produce the same highest average Confidence_Score, THEN THE Report_Generator SHALL select the frame with the lowest Frame Number as the Best_Frame
6. THE Report_Generator SHALL use the Best_Frame plate number as the final reported plate number in the output report

### Requirement 9: Output Report

**User Story:** As a forensic analyst, I want a clear, styled report of the detection results, so that I can use the findings for enforcement or documentation purposes.

#### Acceptance Criteria

1. THE Report_Generator SHALL display the detected vehicle type with a corresponding icon (🚗 for car, 🏍 for motorcycle, 🚌 for bus, 🚛 for truck)
2. THE Report_Generator SHALL display the detected plate number styled as an authentic Indian number plate: yellow background for vehicles detected as "truck" or "bus", white background for vehicles detected as "car" or "motorcycle"
3. THE Report_Generator SHALL display the Confidence_Score for the plate read as a percentage with one decimal place (e.g., "85.3%")
4. THE Report_Generator SHALL display a side-by-side before/after comparison of the plate region image (pre-enhancement on the left, post-enhancement on the right)
5. WHEN the user clicks the "Copy to Clipboard" button, THE Report_Generator SHALL copy the detected plate number text to the system clipboard and display a confirmation message for 3 seconds indicating the copy succeeded
6. IF the Confidence_Score is below 60%, THEN THE Report_Generator SHALL display a "Flag for Review" button adjacent to the result
7. WHEN the user clicks "Flag for Review", THE Report_Generator SHALL visually mark the result with a warning icon and change the result card border to indicate flagged status
8. IF the clipboard copy operation fails, THEN THE Report_Generator SHALL display an error message indicating the plate number could not be copied

### Requirement 10: User Experience Flow

**User Story:** As a forensic analyst, I want a clear step-by-step processing flow with progress feedback, so that I understand what the system is doing at each stage.

#### Acceptance Criteria

1. WHILE frames are being extracted from a video, THE Upload_Module SHALL display the message "Extracting frames..." with a progress bar showing percentage complete
2. WHILE vehicle detection is running, THE Vehicle_Detector SHALL display the message "Detecting vehicles..." with an animated loading spinner
3. WHILE OCR is running, THE OCR_Engine SHALL display the message "Reading number plate..." with a percentage progress indicator updated in real-time from Tesseract.js progress callbacks
4. WHEN all processing is complete, THE Report_Generator SHALL render the results dashboard with a slide-up animation lasting 300 milliseconds
5. THE Upload_Module SHALL display processing stages sequentially such that only one stage message is visible at a time, and each stage replaces the previous stage message

### Requirement 11: Client-Side Processing

**User Story:** As a forensic analyst, I want all processing to happen locally in the browser, so that sensitive vehicle data never leaves my device.

#### Acceptance Criteria

1. THE Upload_Module SHALL process all uploaded files locally and SHALL NOT transmit user-provided data (uploaded images, video files, extracted frames, plate regions, or OCR text) to any external server or endpoint
2. THE Vehicle_Detector SHALL load the COCO-SSD model from the TensorFlow.js CDN and run inference entirely in the browser without sending image data or detection results to any remote service
3. THE OCR_Engine SHALL load the Tesseract.js library from the CDN and run OCR processing entirely in the browser without sending plate images or recognized text to any remote service
4. THE Frame_Extractor SHALL extract video frames using the browser Canvas API without server-side processing
5. THE Upload_Module SHALL NOT make any outbound network requests that include user-uploaded file content, and a network traffic inspection during a complete processing session SHALL show no requests transmitting user data beyond static CDN asset fetches
6. IF the TensorFlow.js CDN or Tesseract.js CDN is unreachable, THEN THE Vehicle_Detector or OCR_Engine SHALL display an error message indicating that the required library could not be loaded and processing cannot proceed
7. THE Upload_Module SHALL NOT persist user-uploaded data or processing results to browser long-term storage (localStorage, IndexedDB, or cookies), and all data SHALL be discarded when the browser session ends or the page is closed

### Requirement 12: Visual Design

**User Story:** As a forensic analyst, I want a clean, professional forensic-tech interface, so that the tool feels trustworthy and suitable for official use.

#### Acceptance Criteria

1. THE Report_Generator SHALL use white (#ffffff) as the primary background color
2. THE Report_Generator SHALL use electric blue (#2563eb) as the primary accent color for buttons, active elements, and interactive highlights
3. THE Report_Generator SHALL use slate (#1e293b) as the secondary text and accent color for headings, labels, and borders
4. THE Report_Generator SHALL use the "Outfit" Google Font for all UI text elements with a fallback font stack of "system-ui, -apple-system, sans-serif"
5. THE Report_Generator SHALL use the "Space Mono" Google Font for plate numbers, Confidence_Scores, frame numbers, and file metadata with a fallback font stack of "Courier New, monospace"
6. THE Upload_Module SHALL display the upload zone with an animated border pulse effect that cycles the border color between transparent and electric blue (#2563eb) over a 2-second duration
7. THE Report_Generator SHALL use a card-based layout for displaying results sections where each card has rounded corners (8px border-radius), a subtle box shadow, and a minimum of 16px spacing between adjacent cards
