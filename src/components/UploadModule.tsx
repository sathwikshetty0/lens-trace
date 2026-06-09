import { useCallback, useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import type { UploadError } from '../types/index';
import {
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_VIDEO_TYPES,
  MAX_FILE_SIZE_BYTES,
} from '../types/index';
import './UploadModule.css';

export interface UploadModuleProps {
  onFileAccepted: (file: File, type: 'image' | 'video') => void;
  onError: (error: UploadError) => void;
}

export function UploadModule({ onFileAccepted, onError }: UploadModuleProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearPreview = useCallback(() => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  }, [previewUrl]);

  const validateAndAccept = useCallback(
    (file: File) => {
      const isImage = SUPPORTED_IMAGE_TYPES.includes(file.type);
      const isVideo = SUPPORTED_VIDEO_TYPES.includes(file.type);

      if (!isImage && !isVideo) {
        onError({
          code: 'INVALID_TYPE',
          message:
            'Unsupported file format. Please upload JPG, PNG, WebP, MP4, MOV, or AVI files.',
        });
        return;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        onError({
          code: 'SIZE_EXCEEDED',
          message: 'File exceeds the 100 MB limit. Please upload a smaller file.',
        });
        return;
      }

      // Reset previous results by clearing preview
      clearPreview();

      const fileType: 'image' | 'video' = isImage ? 'image' : 'video';

      // Show image preview
      if (isImage) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      }

      onFileAccepted(file, fileType);
    },
    [onFileAccepted, onError, clearPreview]
  );

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        validateAndAccept(files[0]);
      }
    },
    [validateAndAccept]
  );

  const handleClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        validateAndAccept(files[0]);
      }
      // Reset input so the same file can be re-selected
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [validateAndAccept]
  );

  const acceptString = [...SUPPORTED_IMAGE_TYPES, ...SUPPORTED_VIDEO_TYPES].join(',');

  return (
    <div className="upload-module">
      <div
        className={`upload-zone${isDragOver ? ' upload-zone--drag-over' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        aria-label="Upload file by dragging and dropping or clicking to browse"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
      >
        <div className="upload-zone__content">
          <svg
            className="upload-zone__icon"
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <p className="upload-zone__text">Drag &amp; drop or click to upload</p>
          <p className="upload-zone__hint">
            Supports JPG, PNG, WebP, MP4, MOV, AVI (max 100 MB)
          </p>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={acceptString}
        onChange={handleFileChange}
        className="upload-zone__input"
        aria-hidden="true"
        tabIndex={-1}
      />

      {previewUrl && (
        <div className="upload-preview">
          <img
            src={previewUrl}
            alt="Uploaded image preview"
            className="upload-preview__image"
          />
        </div>
      )}
    </div>
  );
}
