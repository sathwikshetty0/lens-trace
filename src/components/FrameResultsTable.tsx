import type { FrameResult } from '../types';
import './FrameResultsTable.css';

interface FrameResultsTableProps {
  frameResults: FrameResult[];
}

/**
 * FrameResultsTable displays a summary of detection results across all
 * extracted video frames. The Best_Frame row is highlighted with a
 * differentiated background color for easy identification.
 *
 * Validates: Requirements 8.2, 8.3
 */
function FrameResultsTable({ frameResults }: FrameResultsTableProps) {
  return (
    <div className="card">
      <table className="frame-results-table" aria-label="Frame detection results">
        <thead>
          <tr>
            <th scope="col">Frame Number</th>
            <th scope="col">Vehicle Detected</th>
            <th scope="col">Plate Read</th>
            <th scope="col">Confidence Score</th>
          </tr>
        </thead>
        <tbody>
          {frameResults.map((result) => (
            <tr
              key={result.frameNumber}
              className={result.isBestFrame ? 'frame-results-table__best-frame' : undefined}
              aria-label={result.isBestFrame ? `Frame ${result.frameNumber} (Best Frame)` : undefined}
            >
              <td className="font-data">{result.frameNumber}</td>
              <td className="font-data">{result.vehicleDetected ? 'Yes' : 'No'}</td>
              <td className="font-data">{result.plateRead ?? '—'}</td>
              <td className="font-data">{result.confidence}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default FrameResultsTable;
