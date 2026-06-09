import type { DetectionReport } from '../types/index';
import { VEHICLE_ICONS } from '../types/index';
import './ReportGenerator.css';

export interface ReportGeneratorProps {
  results: DetectionReport;
  onCopyPlate: () => void;
  onFlagForReview: () => void;
}

/**
 * ReportGenerator component that displays the final detection results dashboard.
 * Shows vehicle type with icon, plate number styled by vehicle category,
 * confidence score, and before/after plate image comparison.
 *
 * Validates: Requirements 9.1, 9.2, 9.3, 9.4, 10.4
 */
export function ReportGenerator({
  results,
  onCopyPlate,
  onFlagForReview,
}: ReportGeneratorProps) {
  const { vehicleType, plateNumber, confidenceScore, originalPlateImage, enhancedPlateImage } =
    results;

  const vehicleIcon = VEHICLE_ICONS[vehicleType];

  // Commercial vehicles (truck/bus) get yellow background; private (car/motorcycle) get white
  const isCommercial = vehicleType === 'truck' || vehicleType === 'bus';
  const plateClassName = isCommercial
    ? 'plate-number plate-number--commercial'
    : 'plate-number plate-number--private';

  return (
    <div className="report-generator animate-slide-up" role="region" aria-label="Detection results">
      {/* Vehicle Type */}
      <div className="card">
        <div className="report-generator__vehicle-type">
          <span className="report-generator__vehicle-icon" aria-hidden="true">
            {vehicleIcon}
          </span>
          <span className="report-generator__vehicle-label">{vehicleType}</span>
        </div>
      </div>

      {/* Plate Number */}
      <div className="card">
        <div className="report-generator__plate-section">
          <span className="report-generator__plate-label">Detected Plate</span>
          <span className={plateClassName} data-testid="plate-number">
            {plateNumber.formattedPlate}
          </span>
        </div>
      </div>

      {/* Confidence Score */}
      <div className="card">
        <div className="report-generator__confidence">
          <span className="report-generator__confidence-label">Confidence</span>
          <span
            className="report-generator__confidence-value confidence-score font-data"
            data-testid="confidence-score"
          >
            {confidenceScore.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Before/After Plate Image Comparison */}
      <div className="card">
        <div className="report-generator__images">
          <span className="report-generator__images-label">Plate Region Comparison</span>
          <div className="report-generator__image-comparison">
            <div className="report-generator__image-panel">
              <img
                src={originalPlateImage}
                alt="Original plate region before enhancement"
              />
              <span className="report-generator__image-caption">Before</span>
            </div>
            <div className="report-generator__image-panel">
              <img
                src={enhancedPlateImage}
                alt="Enhanced plate region after processing"
              />
              <span className="report-generator__image-caption">After</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="report-generator__actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onCopyPlate}
          aria-label="Copy plate number to clipboard"
        >
          Copy to Clipboard
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onFlagForReview}
          aria-label="Flag result for review"
        >
          Flag for Review
        </button>
      </div>
    </div>
  );
}
