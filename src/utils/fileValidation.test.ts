import { describe, it, expect } from 'vitest';
import { validateFile, getFileCategory } from './fileValidation.ts';
import { MAX_FILE_SIZE_BYTES } from '../types/index.ts';

function createMockFile(type: string, size: number): File {
  const content = new Uint8Array(Math.min(size, 64));
  const blob = new Blob([content], { type });
  const file = new File([blob], 'test-file', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('validateFile', () => {
  describe('MIME type validation', () => {
    it('accepts image/jpeg', () => {
      const file = createMockFile('image/jpeg', 1024);
      expect(validateFile(file)).toBeNull();
    });

    it('accepts image/png', () => {
      const file = createMockFile('image/png', 1024);
      expect(validateFile(file)).toBeNull();
    });

    it('accepts image/webp', () => {
      const file = createMockFile('image/webp', 1024);
      expect(validateFile(file)).toBeNull();
    });

    it('accepts video/mp4', () => {
      const file = createMockFile('video/mp4', 1024);
      expect(validateFile(file)).toBeNull();
    });

    it('accepts video/quicktime (MOV)', () => {
      const file = createMockFile('video/quicktime', 1024);
      expect(validateFile(file)).toBeNull();
    });

    it('accepts video/x-msvideo (AVI)', () => {
      const file = createMockFile('video/x-msvideo', 1024);
      expect(validateFile(file)).toBeNull();
    });

    it('rejects unsupported MIME type', () => {
      const file = createMockFile('application/pdf', 1024);
      const result = validateFile(file);
      expect(result).not.toBeNull();
      expect(result!.code).toBe('INVALID_TYPE');
      expect(result!.message).toBe(
        'Unsupported file format. Please upload JPG, PNG, WebP, MP4, MOV, or AVI files.'
      );
    });

    it('rejects empty MIME type', () => {
      const file = createMockFile('', 1024);
      const result = validateFile(file);
      expect(result).not.toBeNull();
      expect(result!.code).toBe('INVALID_TYPE');
    });
  });

  describe('file size validation', () => {
    it('accepts file exactly at 100 MB limit', () => {
      const file = createMockFile('image/jpeg', MAX_FILE_SIZE_BYTES);
      expect(validateFile(file)).toBeNull();
    });

    it('rejects file exceeding 100 MB limit', () => {
      const file = createMockFile('image/jpeg', MAX_FILE_SIZE_BYTES + 1);
      const result = validateFile(file);
      expect(result).not.toBeNull();
      expect(result!.code).toBe('SIZE_EXCEEDED');
      expect(result!.message).toBe(
        'File exceeds the 100 MB limit. Please upload a smaller file.'
      );
    });

    it('accepts zero-byte file with valid type', () => {
      const file = createMockFile('image/png', 0);
      expect(validateFile(file)).toBeNull();
    });
  });

  describe('validation priority', () => {
    it('returns INVALID_TYPE before SIZE_EXCEEDED when both fail', () => {
      const file = createMockFile('text/plain', MAX_FILE_SIZE_BYTES + 1);
      const result = validateFile(file);
      expect(result!.code).toBe('INVALID_TYPE');
    });
  });
});

describe('getFileCategory', () => {
  it('returns "image" for image MIME types', () => {
    expect(getFileCategory(createMockFile('image/jpeg', 1))).toBe('image');
    expect(getFileCategory(createMockFile('image/png', 1))).toBe('image');
    expect(getFileCategory(createMockFile('image/webp', 1))).toBe('image');
  });

  it('returns "video" for video MIME types', () => {
    expect(getFileCategory(createMockFile('video/mp4', 1))).toBe('video');
    expect(getFileCategory(createMockFile('video/quicktime', 1))).toBe('video');
    expect(getFileCategory(createMockFile('video/x-msvideo', 1))).toBe('video');
  });

  it('returns null for unknown MIME types', () => {
    expect(getFileCategory(createMockFile('application/pdf', 1))).toBeNull();
    expect(getFileCategory(createMockFile('', 1))).toBeNull();
  });
});
