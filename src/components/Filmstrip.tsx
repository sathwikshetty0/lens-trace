import type { ExtractedFrame } from '../types';
import './Filmstrip.css';

interface FilmstripProps {
  frames: ExtractedFrame[];
  selectedIndex: number;
  onFrameSelect: (frame: ExtractedFrame) => void;
}

/**
 * Filmstrip displays a horizontal scrollable strip of frame thumbnails.
 * Clicking a thumbnail selects it and triggers onFrameSelect with the full frame data.
 */
function Filmstrip({ frames, selectedIndex, onFrameSelect }: FilmstripProps) {
  return (
    <div className="filmstrip" role="listbox" aria-label="Extracted video frames">
      {frames.map((frame, index) => (
        <button
          key={frame.frameNumber}
          type="button"
          role="option"
          aria-selected={index === selectedIndex}
          className={`filmstrip__item${index === selectedIndex ? ' filmstrip__item--selected' : ''}`}
          onClick={() => onFrameSelect(frame)}
        >
          <img
            className="filmstrip__thumbnail"
            src={frame.thumbnailUrl}
            alt={`Frame ${frame.frameNumber}`}
          />
          <span className="filmstrip__frame-number">
            Frame {frame.frameNumber}
          </span>
        </button>
      ))}
    </div>
  );
}

export default Filmstrip;
