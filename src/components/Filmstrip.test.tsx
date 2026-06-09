import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Filmstrip from './Filmstrip';
import type { ExtractedFrame } from '../types';

function createMockFrame(frameNumber: number): ExtractedFrame {
  return {
    frameNumber,
    timestamp: frameNumber - 1,
    imageData: { width: 1, height: 1, data: new Uint8ClampedArray(4), colorSpace: 'srgb' } as ImageData,
    thumbnailUrl: `blob:thumb-${frameNumber}`,
    fullResUrl: `blob:full-${frameNumber}`,
  };
}

describe('Filmstrip', () => {
  const mockFrames: ExtractedFrame[] = [
    createMockFrame(1),
    createMockFrame(2),
    createMockFrame(3),
  ];

  it('renders all frame thumbnails', () => {
    render(
      <Filmstrip frames={mockFrames} selectedIndex={0} onFrameSelect={() => {}} />
    );

    expect(screen.getByAltText('Frame 1')).toBeInTheDocument();
    expect(screen.getByAltText('Frame 2')).toBeInTheDocument();
    expect(screen.getByAltText('Frame 3')).toBeInTheDocument();
  });

  it('displays frame numbers below thumbnails', () => {
    render(
      <Filmstrip frames={mockFrames} selectedIndex={0} onFrameSelect={() => {}} />
    );

    expect(screen.getByText('Frame 1')).toBeInTheDocument();
    expect(screen.getByText('Frame 2')).toBeInTheDocument();
    expect(screen.getByText('Frame 3')).toBeInTheDocument();
  });

  it('highlights the selected frame', () => {
    render(
      <Filmstrip frames={mockFrames} selectedIndex={1} onFrameSelect={() => {}} />
    );

    const options = screen.getAllByRole('option');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveClass('filmstrip__item--selected');
    expect(options[0]).toHaveAttribute('aria-selected', 'false');
    expect(options[0]).not.toHaveClass('filmstrip__item--selected');
  });

  it('calls onFrameSelect with clicked frame data', () => {
    const onFrameSelect = vi.fn();
    render(
      <Filmstrip frames={mockFrames} selectedIndex={0} onFrameSelect={onFrameSelect} />
    );

    fireEvent.click(screen.getByAltText('Frame 2'));
    expect(onFrameSelect).toHaveBeenCalledTimes(1);
    expect(onFrameSelect).toHaveBeenCalledWith(mockFrames[1]);
  });

  it('renders an empty filmstrip when no frames provided', () => {
    render(
      <Filmstrip frames={[]} selectedIndex={0} onFrameSelect={() => {}} />
    );

    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('uses thumbnailUrl as image src', () => {
    render(
      <Filmstrip frames={mockFrames} selectedIndex={0} onFrameSelect={() => {}} />
    );

    const img = screen.getByAltText('Frame 1') as HTMLImageElement;
    expect(img.src).toContain('blob:thumb-1');
  });
});
