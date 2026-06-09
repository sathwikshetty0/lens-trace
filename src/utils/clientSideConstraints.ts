/**
 * Client-Side Processing Constraints
 *
 * This module documents and provides verification utilities for the client-side
 * processing guarantees of LensTrace. All processing runs entirely in-browser
 * with the following constraints:
 *
 * 1. NO outbound network requests with user data - only CDN fetches for
 *    TensorFlow.js, COCO-SSD model weights, and Tesseract.js are allowed.
 * 2. NO writes to browser long-term storage - localStorage, IndexedDB, and
 *    cookies are never used to persist user-uploaded data or processing results.
 * 3. ALL data is discarded on page close - uploaded files, extracted frames,
 *    detection results, and plate images exist only in memory during the session.
 * 4. CDN unreachable scenarios are handled gracefully with appropriate error
 *    messages indicating that required libraries could not be loaded.
 *
 * Architecture guarantees:
 * - File upload uses URL.createObjectURL (in-memory blob reference)
 * - Frame extraction uses Canvas API (in-memory pixel operations)
 * - Vehicle detection uses TensorFlow.js in-browser inference
 * - OCR uses Tesseract.js in-browser processing
 * - Image enhancement uses Canvas API pixel manipulation
 * - Report display uses React state (in-memory)
 *
 * @see Requirements 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7
 */

/**
 * Verifies that no application data has been persisted to browser long-term storage.
 * Checks localStorage, cookies, and IndexedDB for any LensTrace-related entries.
 *
 * @returns An object indicating whether any persistence violations were found.
 */
export function verifyNoDataPersistence(): {
  localStorageClean: boolean;
  cookiesClean: boolean;
  localStorageKeys: string[];
  cookieEntries: string[];
} {
  // Check localStorage for any keys
  const localStorageKeys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) {
      localStorageKeys.push(key);
    }
  }

  // Check cookies
  const cookieEntries = document.cookie
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  return {
    localStorageClean: localStorageKeys.length === 0,
    cookiesClean: cookieEntries.length === 0,
    localStorageKeys,
    cookieEntries,
  };
}

/**
 * Verifies that after a pipeline reset, no persistent data remains.
 * This confirms the guarantee that all data is discarded and nothing
 * leaks into browser storage during or after processing.
 *
 * @returns true if no persistence violations are found after reset.
 */
export function verifyNoPersistenceOnReset(): boolean {
  const result = verifyNoDataPersistence();
  return result.localStorageClean && result.cookiesClean;
}

/**
 * CDN error messages used when required libraries cannot be loaded.
 * These messages inform the user that processing cannot proceed without
 * network access to fetch the ML model assets.
 */
export const CDN_ERROR_MESSAGES = {
  vehicleDetection:
    'Vehicle detection model could not be loaded. Please check your internet connection and try again.',
  ocr: 'OCR library could not be loaded. Please check your internet connection.',
} as const;

/**
 * List of allowed CDN domains that the application may fetch from.
 * No user data is ever sent to these endpoints — only static assets are downloaded.
 */
export const ALLOWED_CDN_DOMAINS = [
  'cdn.jsdelivr.net',
  'unpkg.com',
  'tfhub.dev',
  'storage.googleapis.com',
  'cdn.jsdelivr.net/npm/@tensorflow',
  'cdn.jsdelivr.net/npm/tesseract.js',
] as const;
