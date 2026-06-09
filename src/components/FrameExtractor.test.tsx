import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FrameExtractor } from './FrameExtractor';

// Mock the useFrameExtraction hook to control its output
vi.mock('../hooks/useFrameExtraction', () => ({
  useFrameExtraction: vi.fn(),
}));

import { useFrameExtraction } from '../hooks/useFrameExtraction';

const mockUseFrameExtraction = vi.mocked(useFrameExtraction);

// ImageData is not available in jsdom, use a plain object stub
const fakeImageData = { width: 1, height: 1, data: new Uint8ClampedArray(4) } as unknown as ImageData;

describe('FrameExtractor', () => {
  const mockProps = {
    videoFile: new File(['video content'], 'test.mp4', { type: 'video/mp4' }),
    onProgress: vi.fn(),
    onComplete: vi.fn(),
    onFrameSelect: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows progress bar during extraction', () => {
    mockUseFrameExtraction.mockReturnValue({
      frames: [],
      progress: 45,
      isExtracting: true,
      error: null,
      exceedsDuration: false,
    });

    render(<FrameExtractor {...mockProps} />);

    expect(screen.getByText('Extracting frames...')).toBeInTheDocument();
    expect(screen.getByText('45%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45');
  });

  it('shows error message on extraction failure', () => {
    mockUseFrameExtraction.mockReturnValue({
      frames: [],
      progress: 0,
      isExtracting: false,
      error: 'Failed to load video file',
      exceedsDuration: false,
    });

    render(<FrameExtractor {...mockProps} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Failed to load video file/)).toBeInTheDocument();
  });

  it('shows duration notice when video exceeds 60 seconds', () => {
    mockUseFrameExtraction.mockReturnValue({
      frames: [
        {
          frameNumber: 0,
          timestamp: 0,
          imageData: fakeImageData,
          thumbnailUrl: 'blob:thumb-0',
          fullResUrl: 'blob:full-0',
        },
      ],
      progress: 100,
      isExtracting: false,
      error: null,
      exceedsDuration: true,
    });

    render(<FrameExtractor {...mockProps} />);

    expect(screen.getByText('Only the first 60 seconds were analyzed')).toBeInTheDocument();
  });

  it('does not show duration notice when video is within 60 seconds', () => {
    mockUseFrameExtraction.mockReturnValue({
      frames: [
        {
          frameNumber: 0,
          timestamp: 0,
          imageData: fakeImageData,
          thumbnailUrl: 'blob:thumb-0',
          fullResUrl: 'blob:full-0',
        },
      ],
      progress: 100,
      isExtracting: false,
      error: null,
      exceedsDuration: false,
    });

    render(<FrameExtractor {...mockProps} />);

    expect(screen.queryByText('Only the first 60 seconds were analyzed')).not.toBeInTheDocument();
  });

  it('renders filmstrip with thumbnails on completion', () => {
    const frames = [
      {
        frameNumber: 0,
        timestamp: 0,
        imageData: fakeImageData,
        thumbnailUrl: 'blob:thumb-0',
        fullResUrl: 'blob:full-0',
      },
      {
        frameNumber: 1,
        timestamp: 1,
        imageData: fakeImageData,
        thumbnailUrl: 'blob:thumb-1',
        fullResUrl: 'blob:full-1',
      },
    ];

    mockUseFrameExtraction.mockReturnValue({
      frames,
      progress: 100,
      isExtracting: false,
      error: null,
      exceedsDuration: false,
    });

    render(<FrameExtractor {...mockProps} />);

    const filmstrip = screen.getByRole('list', { name: 'Extracted frames' });
    expect(filmstrip).toBeInTheDocument();

    const thumbnails = screen.getAllByRole('listitem');
    expect(thumbnails).toHaveLength(2);
  });

  it('renders nothing when no frames and not extracting', () => {
    mockUseFrameExtraction.mockReturnValue({
      frames: [],
      progress: 0,
      isExtracting: false,
      error: null,
      exceedsDuration: false,
    });

    const { container } = render(<FrameExtractor {...mockProps} />);
    expect(container.innerHTML).toBe('');
  });

  describe('progress reporting accuracy', () => {
    it('calls onProgress with the current percentage from the hook', () => {
      mockUseFrameExtraction.mockReturnValue({
        frames: [],
        progress: 25,
        isExtracting: true,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      expect(mockProps.onProgress).toHaveBeenCalledWith(25);
    });

    it('reports 0% progress at the start of extraction', () => {
      mockUseFrameExtraction.mockReturnValue({
        frames: [],
        progress: 0,
        isExtracting: true,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      expect(mockProps.onProgress).toHaveBeenCalledWith(0);
      expect(screen.getByText('0%')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    });

    it('reports 100% progress when extraction reaches the end', () => {
      mockUseFrameExtraction.mockReturnValue({
        frames: [],
        progress: 100,
        isExtracting: true,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      expect(mockProps.onProgress).toHaveBeenCalledWith(100);
      expect(screen.getByText('100%')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    });

    it('reports progress matching current frame / total frames formula', () => {
      // Simulating 3 out of 5 frames extracted: Math.round((3/5)*100) = 60
      mockUseFrameExtraction.mockReturnValue({
        frames: [],
        progress: 60,
        isExtracting: true,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      expect(mockProps.onProgress).toHaveBeenCalledWith(60);
      expect(screen.getByText('60%')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
    });
  });

  describe('frame skip on decode error', () => {
    it('displays only successfully extracted frames (skipped frames not included)', () => {
      // Simulating a 5-second video where frame 2 failed to decode:
      // Only frames 0, 1, 3, 4 are present (frame 2 was skipped)
      const frames = [
        { frameNumber: 0, timestamp: 0, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-0', fullResUrl: 'blob:full-0' },
        { frameNumber: 1, timestamp: 1, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-1', fullResUrl: 'blob:full-1' },
        { frameNumber: 3, timestamp: 3, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-3', fullResUrl: 'blob:full-3' },
        { frameNumber: 4, timestamp: 4, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-4', fullResUrl: 'blob:full-4' },
      ];

      mockUseFrameExtraction.mockReturnValue({
        frames,
        progress: 100,
        isExtracting: false,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      const thumbnails = screen.getAllByRole('listitem');
      // Only 4 frames displayed — frame 2 was skipped due to decode error
      expect(thumbnails).toHaveLength(4);
    });

    it('calls onComplete with only successfully decoded frames', () => {
      // 3 out of 5 frames were successfully extracted (2 skipped)
      const frames = [
        { frameNumber: 0, timestamp: 0, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-0', fullResUrl: 'blob:full-0' },
        { frameNumber: 2, timestamp: 2, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-2', fullResUrl: 'blob:full-2' },
        { frameNumber: 4, timestamp: 4, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-4', fullResUrl: 'blob:full-4' },
      ];

      mockUseFrameExtraction.mockReturnValue({
        frames,
        progress: 100,
        isExtracting: false,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      // onComplete should be called with only the frames that were successfully decoded
      expect(mockProps.onComplete).toHaveBeenCalledWith(frames);
      expect(mockProps.onComplete.mock.calls[0][0]).toHaveLength(3);
    });

    it('still completes extraction successfully when some frames are skipped', () => {
      // Even with skipped frames, extraction completes (no error state)
      const frames = [
        { frameNumber: 0, timestamp: 0, imageData: fakeImageData, thumbnailUrl: 'blob:thumb-0', fullResUrl: 'blob:full-0' },
      ];

      mockUseFrameExtraction.mockReturnValue({
        frames,
        progress: 100,
        isExtracting: false,
        error: null,
        exceedsDuration: false,
      });

      render(<FrameExtractor {...mockProps} />);

      // No error should be displayed even if frames were skipped
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      // The filmstrip is still shown with available frames
      expect(screen.getByRole('list', { name: 'Extracted frames' })).toBeInTheDocument();
    });
  });
});
