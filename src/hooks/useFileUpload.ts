import { useState, useCallback } from 'react';
import type { UploadError } from '../types/index.ts';
import { validateFile, getFileCategory } from '../utils/fileValidation.ts';

interface UseFileUploadReturn {
  file: File | null;
  fileType: 'image' | 'video' | null;
  error: UploadError | null;
  isValidating: boolean;
  handleFile: (file: File) => void;
  reset: () => void;
}

/**
 * Checks whether a file is readable by attempting to read its first bytes
 * via the FileReader API. Returns a promise that resolves to true if the file
 * is readable, or false if a read error occurs (corrupt/unreadable file).
 */
function checkFileReadability(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve(true);
    };

    reader.onerror = () => {
      resolve(false);
    };

    // Read a small slice to verify the file is accessible
    const slice = file.slice(0, Math.min(file.size, 1024));
    reader.readAsArrayBuffer(slice);
  });
}

/**
 * Hook for managing file upload state with full validation:
 * - MIME type validation (JPG, PNG, WebP, MP4, MOV, AVI)
 * - File size validation (≤ 100 MB)
 * - File readability/corruption check (async via FileReader)
 */
export function useFileUpload(): UseFileUploadReturn {
  const [file, setFile] = useState<File | null>(null);
  const [fileType, setFileType] = useState<'image' | 'video' | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  const handleFile = useCallback((incoming: File) => {
    // Clear previous state
    setFile(null);
    setFileType(null);
    setError(null);

    // Synchronous validation (type + size)
    const syncError = validateFile(incoming);
    if (syncError) {
      setError(syncError);
      return;
    }

    // Async corruption check
    setIsValidating(true);
    checkFileReadability(incoming).then((isReadable) => {
      setIsValidating(false);

      if (!isReadable) {
        setError({
          code: 'CORRUPT_FILE',
          message:
            'The file could not be read. It may be corrupted or in an unsupported encoding.',
        });
        return;
      }

      // All checks passed
      const category = getFileCategory(incoming);
      setFile(incoming);
      setFileType(category);
    });
  }, []);

  const reset = useCallback(() => {
    setFile(null);
    setFileType(null);
    setError(null);
    setIsValidating(false);
  }, []);

  return {
    file,
    fileType,
    error,
    isValidating,
    handleFile,
    reset,
  };
}
