import {
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_VIDEO_TYPES,
  MAX_FILE_SIZE_BYTES,
  type UploadError,
} from '../types/index.ts';

/**
 * Pure synchronous validation of file type and size.
 * Does NOT check for file corruption (that requires async FileReader).
 *
 * Returns null if the file passes validation, or an UploadError describing the failure.
 */
export function validateFile(file: File): UploadError | null {
  const allSupportedTypes = [
    ...SUPPORTED_IMAGE_TYPES,
    ...SUPPORTED_VIDEO_TYPES,
  ];

  if (!allSupportedTypes.includes(file.type)) {
    return {
      code: 'INVALID_TYPE',
      message:
        'Unsupported file format. Please upload JPG, PNG, WebP, MP4, MOV, or AVI files.',
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      code: 'SIZE_EXCEEDED',
      message: 'File exceeds the 100 MB limit. Please upload a smaller file.',
    };
  }

  return null;
}

/**
 * Determines the file category from its MIME type.
 */
export function getFileCategory(file: File): 'image' | 'video' | null {
  if (file.type.startsWith('image/')) {
    return 'image';
  }
  if (file.type.startsWith('video/')) {
    return 'video';
  }
  return null;
}
