import { useState, useCallback, useRef } from 'react';
import './ReportActions.css';

export interface ReportActionsProps {
  plateNumber: string;
  confidence: number;
}

/**
 * ReportActions provides clipboard copy and flag-for-review actions
 * for the detection report.
 *
 * - "Copy to Clipboard" copies the plate number and shows confirmation for 3s
 * - "Flag for Review" appears when confidence < 60% and toggles flagged state
 */
export function ReportActions({ plateNumber, confidence }: ReportActionsProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [isFlagged, setIsFlagged] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopy = useCallback(async () => {
    // Clear any existing timer
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    try {
      await navigator.clipboard.writeText(plateNumber);
      setCopyStatus('success');
    } catch {
      setCopyStatus('error');
    }

    // Reset status after 3 seconds
    copyTimerRef.current = setTimeout(() => {
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, 3000);
  }, [plateNumber]);

  const handleFlag = useCallback(() => {
    setIsFlagged((prev) => !prev);
  }, []);

  const showFlagButton = confidence < 60;

  return (
    <div
      className={`report-actions${isFlagged ? ' report-actions--flagged' : ''}`}
      data-flagged={isFlagged}
    >
      {/* Copy to Clipboard */}
      <div className="report-actions__copy-wrapper">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleCopy}
          aria-label="Copy plate number to clipboard"
        >
          📋 Copy to Clipboard
        </button>

        {copyStatus === 'success' && (
          <span
            className="report-actions__copy-status report-actions__copy-status--success"
            role="status"
            aria-live="polite"
          >
            Copied!
          </span>
        )}

        {copyStatus === 'error' && (
          <span
            className="report-actions__copy-status report-actions__copy-status--error"
            role="status"
            aria-live="polite"
          >
            Failed to copy
          </span>
        )}
      </div>

      {/* Flag for Review — only visible when confidence < 60% */}
      {showFlagButton && (
        <button
          type="button"
          className={`btn report-actions__flag-btn${isFlagged ? ' report-actions__flag-btn--flagged' : ''}`}
          onClick={handleFlag}
          aria-label={isFlagged ? 'Remove review flag' : 'Flag for review'}
          aria-pressed={isFlagged}
        >
          {isFlagged ? '⚠️ Flagged for Review' : 'Flag for Review'}
        </button>
      )}
    </div>
  );
}
