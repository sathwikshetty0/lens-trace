import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { UploadModule } from './UploadModule';

function createMockFile(name: string, size: number, type: string): File {
  const content = new Uint8Array(Math.min(size, 1024));
  const file = new File([content], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('UploadModule', () => {
  const defaultProps = {
    onFileAccepted: vi.fn(),
    onError: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the upload zone with prompt text', () => {
    render(<UploadModule {...defaultProps} />);
    expect(screen.getByText('Drag & drop or click to upload')).toBeInTheDocument();
  });

  it('renders supported formats hint', () => {
    render(<UploadModule {...defaultProps} />);
    expect(
      screen.getByText('Supports JPG, PNG, WebP, MP4, MOV, AVI (max 100 MB)')
    ).toBeInTheDocument();
  });

  it('applies drag-over class when dragging over', () => {
    render(<UploadModule {...defaultProps} />);
    const zone = screen.getByRole('button');
    fireEvent.dragOver(zone);
    expect(zone).toHaveClass('upload-zone--drag-over');
  });

  it('removes drag-over class when drag leaves', () => {
    render(<UploadModule {...defaultProps} />);
    const zone = screen.getByRole('button');
    fireEvent.dragOver(zone);
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveClass('upload-zone--drag-over');
  });

  it('calls onFileAccepted with image type for valid image file on drop', () => {
    const onFileAccepted = vi.fn();
    render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} />);
    const zone = screen.getByRole('button');

    const file = createMockFile('test.jpg', 1024, 'image/jpeg');

    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    expect(onFileAccepted).toHaveBeenCalledWith(file, 'image');
  });

  it('calls onFileAccepted with video type for valid video file on drop', () => {
    const onFileAccepted = vi.fn();
    render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} />);
    const zone = screen.getByRole('button');

    const file = createMockFile('test.mp4', 1024, 'video/mp4');

    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    expect(onFileAccepted).toHaveBeenCalledWith(file, 'video');
  });

  describe('accepts all valid file types (Requirement 1.3)', () => {
    it.each([
      ['image/jpeg', 'photo.jpg', 'image'],
      ['image/png', 'photo.png', 'image'],
      ['image/webp', 'photo.webp', 'image'],
      ['video/mp4', 'clip.mp4', 'video'],
      ['video/quicktime', 'clip.mov', 'video'],
      ['video/x-msvideo', 'clip.avi', 'video'],
    ] as const)(
      'accepts %s files',
      (mimeType, filename, expectedType) => {
        const onFileAccepted = vi.fn();
        render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} />);
        const zone = screen.getByRole('button');

        const file = createMockFile(filename, 2048, mimeType);

        fireEvent.drop(zone, {
          dataTransfer: { files: [file] },
        });

        expect(onFileAccepted).toHaveBeenCalledWith(file, expectedType);
      }
    );
  });

  it('calls onError for invalid file type', () => {
    const onError = vi.fn();
    render(<UploadModule {...defaultProps} onError={onError} />);
    const zone = screen.getByRole('button');

    const file = createMockFile('test.txt', 1024, 'text/plain');

    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    expect(onError).toHaveBeenCalledWith({
      code: 'INVALID_TYPE',
      message:
        'Unsupported file format. Please upload JPG, PNG, WebP, MP4, MOV, or AVI files.',
    });
  });

  it('calls onError for file exceeding size limit', () => {
    const onError = vi.fn();
    render(<UploadModule {...defaultProps} onError={onError} />);
    const zone = screen.getByRole('button');

    const file = createMockFile('large.jpg', 101 * 1024 * 1024, 'image/jpeg');

    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    expect(onError).toHaveBeenCalledWith({
      code: 'SIZE_EXCEEDED',
      message: 'File exceeds the 100 MB limit. Please upload a smaller file.',
    });
  });

  describe('file size boundary (Requirement 1.3, 1.5)', () => {
    it('accepts a file at exactly 100 MB', () => {
      const onFileAccepted = vi.fn();
      const onError = vi.fn();
      render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} onError={onError} />);
      const zone = screen.getByRole('button');

      const exactLimit = 100 * 1024 * 1024; // exactly 100 MB
      const file = createMockFile('exact.jpg', exactLimit, 'image/jpeg');

      fireEvent.drop(zone, {
        dataTransfer: { files: [file] },
      });

      expect(onFileAccepted).toHaveBeenCalledWith(file, 'image');
      expect(onError).not.toHaveBeenCalled();
    });

    it('rejects a file at 100 MB + 1 byte with SIZE_EXCEEDED', () => {
      const onFileAccepted = vi.fn();
      const onError = vi.fn();
      render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} onError={onError} />);
      const zone = screen.getByRole('button');

      const overLimit = 100 * 1024 * 1024 + 1; // 100 MB + 1 byte
      const file = createMockFile('oversize.jpg', overLimit, 'image/jpeg');

      fireEvent.drop(zone, {
        dataTransfer: { files: [file] },
      });

      expect(onError).toHaveBeenCalledWith({
        code: 'SIZE_EXCEEDED',
        message: 'File exceeds the 100 MB limit. Please upload a smaller file.',
      });
      expect(onFileAccepted).not.toHaveBeenCalled();
    });
  });

  it('shows image preview when valid image is uploaded', () => {
    const objectUrl = 'blob:http://localhost/mock-url';
    vi.spyOn(URL, 'createObjectURL').mockReturnValue(objectUrl);

    render(<UploadModule {...defaultProps} />);
    const zone = screen.getByRole('button');

    const file = createMockFile('test.png', 2048, 'image/png');

    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    const preview = screen.getByAltText('Uploaded image preview');
    expect(preview).toBeInTheDocument();
    expect(preview).toHaveAttribute('src', objectUrl);
  });

  it('does not show preview for video files', () => {
    render(<UploadModule {...defaultProps} />);
    const zone = screen.getByRole('button');

    const file = createMockFile('test.mp4', 2048, 'video/mp4');

    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    expect(screen.queryByAltText('Uploaded image preview')).not.toBeInTheDocument();
  });

  describe('reset behavior on re-upload (Requirement 1.8)', () => {
    it('replaces previous image preview when a new file is uploaded', () => {
      const objectUrl1 = 'blob:http://localhost/first-url';
      const objectUrl2 = 'blob:http://localhost/second-url';
      const createObjectURLSpy = vi
        .spyOn(URL, 'createObjectURL')
        .mockReturnValueOnce(objectUrl1)
        .mockReturnValueOnce(objectUrl2);
      const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      render(<UploadModule {...defaultProps} />);
      const zone = screen.getByRole('button');

      // Upload first image
      const file1 = createMockFile('first.png', 1024, 'image/png');
      fireEvent.drop(zone, {
        dataTransfer: { files: [file1] },
      });

      expect(screen.getByAltText('Uploaded image preview')).toHaveAttribute('src', objectUrl1);

      // Upload second image (replaces the first)
      const file2 = createMockFile('second.jpg', 2048, 'image/jpeg');
      fireEvent.drop(zone, {
        dataTransfer: { files: [file2] },
      });

      // Previous object URL should be revoked
      expect(revokeObjectURLSpy).toHaveBeenCalledWith(objectUrl1);
      // New preview should be shown
      expect(screen.getByAltText('Uploaded image preview')).toHaveAttribute('src', objectUrl2);

      createObjectURLSpy.mockRestore();
      revokeObjectURLSpy.mockRestore();
    });

    it('calls onFileAccepted with new file data when re-uploading', () => {
      const onFileAccepted = vi.fn();
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/mock');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} />);
      const zone = screen.getByRole('button');

      // Upload first file
      const file1 = createMockFile('first.png', 1024, 'image/png');
      fireEvent.drop(zone, {
        dataTransfer: { files: [file1] },
      });

      // Upload second file
      const file2 = createMockFile('second.jpg', 2048, 'image/jpeg');
      fireEvent.drop(zone, {
        dataTransfer: { files: [file2] },
      });

      expect(onFileAccepted).toHaveBeenCalledTimes(2);
      expect(onFileAccepted).toHaveBeenLastCalledWith(file2, 'image');
    });
  });

  it('opens file dialog on click', () => {
    render(<UploadModule {...defaultProps} />);
    const zone = screen.getByRole('button');

    // The hidden input should exist
    const input = document.querySelector('input[type="file"]');
    expect(input).toBeInTheDocument();

    const clickSpy = vi.spyOn(input as HTMLInputElement, 'click');
    fireEvent.click(zone);
    expect(clickSpy).toHaveBeenCalled();
  });

  it('accepts file from input change event', () => {
    const onFileAccepted = vi.fn();
    render(<UploadModule {...defaultProps} onFileAccepted={onFileAccepted} />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = createMockFile('photo.webp', 5000, 'image/webp');

    fireEvent.change(input, { target: { files: [file] } });

    expect(onFileAccepted).toHaveBeenCalledWith(file, 'image');
  });

  it('has accessible keyboard support', () => {
    render(<UploadModule {...defaultProps} />);
    const zone = screen.getByRole('button');

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, 'click');

    fireEvent.keyDown(zone, { key: 'Enter' });
    expect(clickSpy).toHaveBeenCalled();
  });
});
