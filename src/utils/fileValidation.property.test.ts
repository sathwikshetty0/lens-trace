import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateFile } from './fileValidation';
import {
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_VIDEO_TYPES,
  MAX_FILE_SIZE_BYTES,
} from '../types/index';

/**
 * Feature: lenstrace-vehicle-plate-detector, Property 1: File Validation Correctness
 *
 * Validates: Requirements 1.3, 1.4, 1.5
 *
 * For any file metadata (type string and size in bytes), validateFile SHALL accept
 * the file (return null) if and only if the type is one of
 * [image/jpeg, image/png, image/webp, video/mp4, video/quicktime, video/x-msvideo]
 * AND the size is ≤ 100 MB (104,857,600 bytes).
 */
describe('Feature: lenstrace-vehicle-plate-detector, Property 1: File Validation Correctness', () => {
  const ALL_SUPPORTED_TYPES = [...SUPPORTED_IMAGE_TYPES, ...SUPPORTED_VIDEO_TYPES];

  /**
   * Generator for MIME types: mix of valid supported types and random strings
   */
  const mimeTypeArb = fc.oneof(
    fc.constantFrom(...ALL_SUPPORTED_TYPES),
    fc.string()
  );

  /**
   * Generator for file sizes: integers from 0 to 200 MB to test around the boundary
   */
  const fileSizeArb = fc.integer({ min: 0, max: 200 * 1024 * 1024 });

  /**
   * Helper to create a mock File object with a given type and size.
   */
  function createMockFile(type: string, size: number): File {
    return {
      type,
      size,
      name: 'test-file',
      lastModified: Date.now(),
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
      bytes: () => Promise.resolve(new Uint8Array(0)),
      slice: () => new Blob(),
      stream: () => new ReadableStream(),
      text: () => Promise.resolve(''),
      webkitRelativePath: '',
    } as unknown as File;
  }

  it('should accept a file if and only if type is supported AND size ≤ MAX_FILE_SIZE_BYTES', () => {
    fc.assert(
      fc.property(mimeTypeArb, fileSizeArb, (type, size) => {
        const file = createMockFile(type, size);
        const result = validateFile(file);

        const isTypeSupported = ALL_SUPPORTED_TYPES.includes(type);
        const isSizeValid = size <= MAX_FILE_SIZE_BYTES;
        const shouldAccept = isTypeSupported && isSizeValid;

        if (shouldAccept) {
          expect(result).toBeNull();
        } else {
          expect(result).not.toBeNull();
          // Verify correct error code is returned
          if (!isTypeSupported) {
            expect(result!.code).toBe('INVALID_TYPE');
          } else {
            expect(result!.code).toBe('SIZE_EXCEEDED');
          }
        }
      }),
      { numRuns: 200 }
    );
  });
});
