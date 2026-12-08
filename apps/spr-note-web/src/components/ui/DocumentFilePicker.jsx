import React, { useRef, useState } from 'react';
import {
  TrashIcon,
  EyeIcon,
  CropIcon,
  SessionsIcon,
  UploadIcon,
} from './Icons';
import MediaViewerModal from './MediaViewerModal';
import { compressImageFile } from '../../utils/imageCompressor';

/**
 * Format raw bytes into human readable size
 */
export function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes)) return '';
  const k = 1024;
  if (bytes < k) return `${bytes} B`;
  const kb = bytes / k;
  if (kb < k) return `${kb.toFixed(1)} KB`;
  return `${(kb / k).toFixed(2)} MB`;
}

function isImageDataOrUrl(fileUrl = '', fileName = '') {
  if (!fileUrl && !fileName) return false;
  if (fileUrl.startsWith('data:image/')) return true;
  return /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(fileName || fileUrl);
}

/**
 * Enterprise Reusable Single Document & Media Picker with Built-In Media Viewer & Crop Editor
 * Uses 100% theme tokens and project Icon components (zero inline SVG / zero hardcoded colors).
 */
export default function DocumentFilePicker({
  label = 'Click to Upload Document',
  subLabel = 'PDF, DOC, DOCX, PNG, JPG (Max 5MB)',
  accept = '.pdf,.doc,.docx,image/*',
  maxSizeMB = 5,
  fileUrl = '',
  fileName = '',
  fileSize = '',
  onChange,
  onRemove,
  disabled = false,
  compact = false,
  enableCrop = true,
  cropOnSelect = false,
  defaultAspect = 'square',
  viewerTitle = 'Media Viewer & Cropper',
  activeBorder = false,
  className = '',
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);

  const isImage = isImageDataOrUrl(fileUrl, fileName);

  const handleFile = (file) => {
    if (!file) return;
    setError('');

    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`File size exceeds maximum limit of ${maxSizeMB}MB`);
      return;
    }

    if (accept && accept !== '*') {
      const allowedPatterns = accept.split(',').map((s) => s.trim().toLowerCase());
      const fileNameLower = (file.name || '').toLowerCase();
      const fileTypeLower = (file.type || '').toLowerCase();

      const isAllowed = allowedPatterns.some((pattern) => {
        if (pattern.startsWith('.')) {
          return fileNameLower.endsWith(pattern);
        }
        if (pattern.includes('/*')) {
          const baseType = pattern.split('/')[0];
          return fileTypeLower.startsWith(`${baseType}/`);
        }
        return fileTypeLower === pattern;
      });

      if (!isAllowed) {
        setError(`Invalid file format. Allowed: ${subLabel || accept}`);
        return;
      }
    }

    const processFile = async (rawFile) => {
      let finalFile = rawFile;
      const isImg = rawFile.type && rawFile.type.startsWith('image/');
      if (isImg) {
        try {
          finalFile = await compressImageFile(rawFile, {
            maxWidth: 1600,
            maxHeight: 1600,
            quality: 0.85,
          });
        } catch {
          finalFile = rawFile;
        }
      }

      const reader = new FileReader();
      reader.onload = () => {
        onChange?.({
          file: finalFile,
          url: reader.result,
          name: finalFile.name,
          size: formatFileSize(finalFile.size),
        });
        if (isImg && enableCrop && cropOnSelect && !disabled) {
          setViewerOpen(true);
        }
      };
      reader.onerror = () => {
        setError('Failed to read file. Please try again.');
      };
      reader.readAsDataURL(finalFile);
    };

    processFile(file);
  };

  const handleInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemove = (e) => {
    e?.stopPropagation();
    if (fileInputRef.current) fileInputRef.current.value = '';
    setError('');
    setViewerOpen(false);
    onRemove?.();
  };

  const handleOpenPreview = (e) => {
    e?.stopPropagation();
    if (!fileUrl) return;
    setViewerOpen(true);
  };

  const handleSaveCropped = (result) => {
    onChange?.({
      file: result.file,
      url: result.url,
      name: result.name,
      size: result.size,
    });
  };

  const viewerModal = fileUrl ? (
    <MediaViewerModal
      isOpen={viewerOpen}
      onClose={() => setViewerOpen(false)}
      src={fileUrl}
      fileName={fileName || 'attachment'}
      fileSize={fileSize}
      title={viewerTitle}
      enableCrop={enableCrop && !disabled && isImage}
      defaultAspect={defaultAspect}
      onSave={handleSaveCropped}
    />
  ) : null;

  // Attached file state
  if (fileUrl || fileName) {
    if (compact) {
      return (
        <>
          <div
            className={`p-3 rounded-2xl theme-bg-app ${
              activeBorder ? 'border border-[var(--accent-main)]/30' : 'border-0'
            } flex items-center justify-between gap-3 ${className}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleOpenPreview}
                disabled={!fileUrl}
                className="w-9 h-9 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 overflow-hidden border-0 cursor-pointer"
                title="Open Media Viewer"
              >
                {isImage && fileUrl ? (
                  <img
                    src={fileUrl}
                    alt={fileName || 'Preview'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <SessionsIcon className="w-4 h-4 theme-accent" />
                )}
              </button>
              <div className="min-w-0">
                <div className="text-xs font-bold theme-text-primary truncate">
                  {fileName || 'Document Attached'}
                </div>
                {fileSize && (
                  <div className="text-[10px] theme-text-secondary">{fileSize}</div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {fileUrl && (
                <button
                  type="button"
                  onClick={handleOpenPreview}
                  className="p-1.5 rounded-lg theme-bg-surface hover:theme-bg-elevated border-0 text-xs font-semibold theme-text-secondary hover:theme-text-primary transition cursor-pointer"
                  title={isImage && enableCrop ? 'View & Crop' : 'Preview File'}
                >
                  {isImage && enableCrop ? (
                    <CropIcon className="w-3.5 h-3.5" />
                  ) : (
                    <EyeIcon className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              {!disabled && (
                <button
                  type="button"
                  onClick={handleRemove}
                  className="p-1.5 rounded-lg theme-bg-danger-soft theme-danger border-0 text-xs font-bold hover:opacity-80 transition cursor-pointer"
                  title="Remove File"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          {viewerModal}
        </>
      );
    }

    return (
      <>
        <div
          className={`p-4 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3 ${className}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleOpenPreview}
              disabled={!fileUrl}
              className="w-12 h-12 rounded-2xl theme-bg-surface flex items-center justify-center shrink-0 overflow-hidden border-0 shadow-2xs cursor-pointer hover:scale-105 transition-transform"
              title="Open Media Viewer"
            >
              {isImage && fileUrl ? (
                <img
                  src={fileUrl}
                  alt={fileName || 'Preview'}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <SessionsIcon className="w-5 h-5 theme-accent" />
              )}
            </button>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold theme-text-primary truncate">
                {fileName || 'Document Attached'}
              </div>
              <div className="text-[10px] sm:text-xs theme-text-secondary flex items-center gap-2 mt-0.5">
                <span>{fileSize || 'Attached File'}</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  Ready
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {fileUrl && (
              <button
                type="button"
                onClick={handleOpenPreview}
                className="px-3 py-1.5 rounded-xl theme-bg-surface hover:theme-bg-elevated border-0 text-xs font-bold theme-text-primary transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                title={isImage && enableCrop ? 'Open Media Viewer & Crop' : 'Preview Document'}
              >
                {isImage && enableCrop ? (
                  <>
                    <CropIcon className="w-3.5 h-3.5 theme-accent" />
                    <span className="hidden sm:inline">View &amp; Crop</span>
                  </>
                ) : (
                  <>
                    <EyeIcon className="w-3.5 h-3.5 theme-accent" />
                    <span className="hidden sm:inline">Preview</span>
                  </>
                )}
              </button>
            )}

            {!disabled && (
              <button
                type="button"
                onClick={handleRemove}
                className="p-2 rounded-xl theme-bg-danger-soft theme-danger border-0 text-xs font-bold hover:opacity-80 transition cursor-pointer"
                title="Remove File"
              >
                <TrashIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {viewerModal}
      </>
    );
  }

  // Empty Dropzone State
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div
        onClick={() => !disabled && fileInputRef.current && fileInputRef.current.click()}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`p-5 sm:p-6 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center gap-2 text-center group select-none ${
          disabled
            ? 'opacity-50 cursor-not-allowed theme-border theme-bg-app/50'
            : isDragging
            ? 'border-[var(--accent-main)] bg-[var(--accent-main)]/10 scale-[0.99] cursor-copy'
            : activeBorder
            ? 'border-[var(--accent-main)]/35 hover:border-[var(--accent-main)]/75 theme-bg-app hover:theme-bg-elevated/40 cursor-pointer'
            : 'border-transparent hover:border-[var(--accent-main)]/50 theme-bg-app hover:theme-bg-elevated/40 cursor-pointer'
        } ${compact ? 'p-3.5 sm:p-4' : ''}`}
      >
        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center group-hover:scale-105 transition-transform border-0">
          <UploadIcon className="w-5 h-5 theme-accent" />
        </div>

        <div className="text-xs sm:text-sm font-bold theme-text-primary">
          {label}
        </div>

        {subLabel && (
          <span className="text-[10px] sm:text-xs theme-text-secondary">
            {subLabel}
          </span>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={handleInputChange}
          className="hidden"
        />
      </div>

      {error && (
        <span className="text-[11px] font-medium text-[var(--danger-text)] block text-center animate-fade-in">
          {error}
        </span>
      )}
    </div>
  );
}
