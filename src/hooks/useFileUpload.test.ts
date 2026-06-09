import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useFileUpload } from './useFileUpload.ts';

function createMockFile(
  name: string,
  type: string,
  size: number
): File {
  const content = new Uint8Array(Math.min(size, 64));
  const blob = new Blob([content], { type });
  // Object.defineProperty used to mock the size since small blobs won't match large sizes
  const file = new File([blob], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('useFileUpload', () => {
  it('starts with null state', () => {
    const { result } = renderHook(() => useFileUpload());

    expect(result.current.file).toBeNull();
    expect(result.current.fileType).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isValidating).toBe(false);
  });

  it('accepts a valid image file', async () => {
    const { result } = renderHook(() => useFileUpload());
    const file = createMockFile('photo.jpg', 'image/jpeg', 5000);

    act(() => {
      result.current.handleFile(file);
    });

    await waitFor(() => {
      expect(result.current.isValidating).toBe(false);
    });

    expect(result.current.file).toBe(file);
    expect(result.current.fileType).toBe('image');
    expect(result.current.error).toBeNull();
  });

  it('accepts a valid video file', async () => {
    const { result } = renderHook(() => useFileUpload());
    const file = createMockFile('clip.mp4', 'video/mp4', 5000);

    act(() => {
      result.current.handleFile(file);
    });

    await waitFor(() => {
      expect(result.current.isValidating).toBe(false);
    });

    expect(result.current.file).toBe(file);
    expect(result.current.fileType).toBe('video');
    expect(result.current.error).toBeNull();
  });

  it('rejects invalid MIME type synchronously', () => {
    const { result } = renderHook(() => useFileUpload());
    const file = createMockFile('doc.pdf', 'application/pdf', 1024);

    act(() => {
      result.current.handleFile(file);
    });

    expect(result.current.error).not.toBeNull();
    expect(result.current.error!.code).toBe('INVALID_TYPE');
    expect(result.current.file).toBeNull();
    expect(result.current.isValidating).toBe(false);
  });

  it('rejects file exceeding size limit synchronously', () => {
    const { result } = renderHook(() => useFileUpload());
    const file = createMockFile('big.jpg', 'image/jpeg', 200 * 1024 * 1024);

    act(() => {
      result.current.handleFile(file);
    });

    expect(result.current.error).not.toBeNull();
    expect(result.current.error!.code).toBe('SIZE_EXCEEDED');
    expect(result.current.file).toBeNull();
    expect(result.current.isValidating).toBe(false);
  });

  it('resets all state', async () => {
    const { result } = renderHook(() => useFileUpload());
    const file = createMockFile('photo.png', 'image/png', 2048);

    act(() => {
      result.current.handleFile(file);
    });

    await waitFor(() => {
      expect(result.current.file).not.toBeNull();
    });

    act(() => {
      result.current.reset();
    });

    expect(result.current.file).toBeNull();
    expect(result.current.fileType).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isValidating).toBe(false);
  });

  it('clears previous error when a new valid file is provided', async () => {
    const { result } = renderHook(() => useFileUpload());

    // First, submit an invalid file
    act(() => {
      result.current.handleFile(createMockFile('bad.txt', 'text/plain', 100));
    });
    expect(result.current.error).not.toBeNull();

    // Then submit a valid file
    const validFile = createMockFile('good.jpg', 'image/jpeg', 1024);
    act(() => {
      result.current.handleFile(validFile);
    });

    await waitFor(() => {
      expect(result.current.isValidating).toBe(false);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.file).toBe(validFile);
  });
});
