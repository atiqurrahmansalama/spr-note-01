import React, { useState, useEffect } from 'react';
import CustomInput from './custom-input';
import CustomButton from './CustomButton';
import DocumentFilePicker from './DocumentFilePicker';
import { DocumentTextIcon, PlusIcon, TrashIcon } from './Icons';
import { documentTypesStore, resolveAllowedFormatsConfig } from '../../utils/localStore';
import { useTenant } from '../../context/TenantContext';

export interface DocumentManagerItem {
  id: string | number;
  title: string;
  is_required?: boolean;
  file_url?: string;
  url?: string;
  file_name?: string;
  file_size?: string;
}

export interface MultiDocumentManagerProps<T extends DocumentManagerItem = DocumentManagerItem> {
  title?: string;
  subTitle?: string;
  addButtonLabel?: string;
  itemLabelPrefix?: string;
  emptyTitle?: string;
  emptyDesc?: string;
  documentTitleLabel?: string;
  documentTitlePlaceholder?: string;
  mandatoryLabel?: string;
  removeLabel?: string;
  documents?: T[];
  onChange?: (docs: T[]) => void;
  targetCategory?: string | null;
  presetSuggestions?: string[];
  maxDocuments?: number;
  disabled?: boolean;
  className?: string;
}

/**
 * Enterprise Universal Multi-Document List Manager Component (TypeScript)
 *
 * Container-responsive, borderless soft-surface layout:
 * - Left column: Document Title (dynamically powered by Developer Tools documentTypesStore)
 * - Right column: Document File Picker with active dropzone border & MediaViewer cropper
 *
 * Supports:
 * - Mandatory / Required Documents (`is_required: true` -> locked via `readOnly` preserving normal text color)
 * - Dynamic Additional Documents (User can add & remove extra documents freely)
 */
export function MultiDocumentManager<T extends DocumentManagerItem = DocumentManagerItem>({
  title = 'DOCUMENTS & CREDENTIALS',
  subTitle = '',
  addButtonLabel = '+ Add Document',
  itemLabelPrefix = 'DOCUMENT',
  emptyTitle = 'No documents attached yet',
  emptyDesc = 'Click "Add Document" to attach your credentials, sanads, or certificates.',
  documentTitleLabel = 'Document Title',
  documentTitlePlaceholder = 'e.g. Academic Certificate, National ID, Experience Letter',
  mandatoryLabel = 'Mandatory',
  removeLabel = 'Remove',
  documents = [],
  onChange,
  targetCategory = null,
  presetSuggestions = [],
  maxDocuments = 15,
  disabled = false,
  className = '',
}: MultiDocumentManagerProps<T>) {
  const tenantContext = (useTenant ? useTenant() : {}) as { activeTenantId?: string | null };
  const activeTenantId = tenantContext?.activeTenantId || 'default';

  const [availableTypes, setAvailableTypes] = useState<any[]>(() =>
    documentTypesStore.getTypes(activeTenantId, targetCategory)
  );

  // Real-time synchronization with Developer Tools taxonomy changes
  useEffect(() => {
    const handleTypesUpdated = () => {
      setAvailableTypes(documentTypesStore.getTypes(activeTenantId, targetCategory));
    };
    window.addEventListener('spr_document_types_updated', handleTypesUpdated);
    return () => window.removeEventListener('spr_document_types_updated', handleTypesUpdated);
  }, [activeTenantId, targetCategory]);

  const activeSuggestions: string[] =
    presetSuggestions.length > 0
      ? presetSuggestions
      : (availableTypes || [])
          .filter((d) => d?.is_active !== false)
          .map((d) => String(d?.name || '').trim())
          .filter(Boolean);

  const getDocFormatConfig = (docTitle?: string) => {
    if (!docTitle) {
      return {
        accept: '.pdf,.doc,.docx,image/*,.jpg,.jpeg,.png,.webp',
        subLabel: 'PDF, JPG, PNG, WebP (Max 5MB)',
      };
    }
    const cleanTitle = docTitle.toLowerCase().trim();
    const matched = (availableTypes || []).find(
      (item) =>
        item?.name?.toLowerCase().trim() === cleanTitle ||
        (item?.name_bn && item.name_bn.toLowerCase().trim() === cleanTitle)
    );
    return resolveAllowedFormatsConfig(matched?.allowed_formats || matched?.allowed_format);
  };

  const handleAdd = () => {
    if (documents.length >= maxDocuments) return;
    const newDoc = {
      id: `doc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: '',
      is_required: false,
      file_url: '',
      file_name: '',
      file_size: '',
    } as T;
    onChange?.([...documents, newDoc]);
  };

  const handleUpdateTitle = (id: string | number | undefined, value: string) => {
    const updated = documents.map((doc) =>
      doc.id === id ? { ...doc, title: value } : doc
    );
    onChange?.(updated);
  };

  const handleFileChange = (id: string | number | undefined, fileData: any) => {
    const updated = documents.map((doc) =>
      doc.id === id
        ? {
            ...doc,
            file_url: fileData?.url || '',
            file_name: fileData?.name || '',
            file_size: fileData?.size || '',
          }
        : doc
    );
    onChange?.(updated);
  };

  const handleFileRemove = (id: string | number | undefined) => {
    const updated = documents.map((doc) =>
      doc.id === id
        ? {
            ...doc,
            file_url: '',
            file_name: '',
            file_size: '',
          }
        : doc
    );
    onChange?.(updated);
  };

  // Never allow accidental deletion of mandatory documents when removing an optional entry
  const handleRemove = (id: string | number | undefined) => {
    const updated = documents.filter((doc) => doc.id !== id || Boolean(doc.is_required));
    onChange?.(updated);
  };

  const cleanAddLabel = String(addButtonLabel || '').replace(/^\+\s*/, '');

  return (
    <div className={`@container space-y-5 border-0 ${className}`}>
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap min-w-0">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <DocumentTextIcon className="w-4 h-4 theme-accent shrink-0" />
          <div className="min-w-0 text-start">
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-primary truncate">
              {title}
            </h4>
            {subTitle ? (
              <p className="text-[11px] theme-text-secondary mt-0.5 leading-relaxed">
                {subTitle}
              </p>
            ) : null}
          </div>
        </div>

        {!disabled && documents.length < maxDocuments && (
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={handleAdd}
            className="shrink-0"
          >
            {cleanAddLabel}
          </CustomButton>
        )}
      </div>

      {/* Empty State */}
      {documents.length === 0 ? (
        <div className="p-6 @[480px]:p-8 rounded-3xl theme-bg-app border-0 text-center space-y-2.5 select-none">
          <div className="w-12 h-12 rounded-2xl theme-bg-accent-soft theme-accent border-0 flex items-center justify-center mx-auto shadow-xs">
            <DocumentTextIcon className="w-6 h-6" />
          </div>
          <p className="text-xs font-bold theme-text-primary">{emptyTitle}</p>
          <p className="text-[11px] theme-text-secondary max-w-sm mx-auto leading-relaxed">
            {emptyDesc}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {documents.map((doc, index) => {
            const formatConfig = getDocFormatConfig(doc.title);
            const isMandatoryTitleLocked = Boolean(doc.is_required && doc.title);
            return (
              <div
                key={doc.id || index}
                className="p-4 @[520px]:p-5 rounded-2xl theme-bg-app border-0 space-y-4 animate-fade-in"
              >
                {/* Row Header & Mandatory Badge / Remove Button */}
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold theme-accent uppercase tracking-wider">
                      {itemLabelPrefix} #{index + 1}
                    </span>
                    {doc.is_required && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider theme-bg-accent-soft theme-accent border-0">
                        {mandatoryLabel}
                      </span>
                    )}
                  </div>

                  {!disabled && !doc.is_required && (
                    <CustomButton
                      type="button"
                      variant="danger"
                      size="xs"
                      icon={TrashIcon}
                      onClick={() => handleRemove(doc.id)}
                    >
                      {removeLabel}
                    </CustomButton>
                  )}
                </div>

                {/* Container-Responsive 2-Column Row: Title + Suggestions | Active-Bordered File Picker */}
                <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-4 @[560px]:gap-5 items-start">
                  <div className="space-y-2.5">
                    <CustomInput
                      label={documentTitleLabel}
                      placeholder={documentTitlePlaceholder}
                      value={doc.title || ''}
                      onChange={(val: any) =>
                        handleUpdateTitle(doc.id, String(val ?? ''))
                      }
                      required
                      disabled={disabled}
                      readOnly={!disabled && isMandatoryTitleLocked}
                    />

                    {activeSuggestions.length > 0 && !doc.title && !doc.is_required && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {activeSuggestions.slice(0, 6).map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => handleUpdateTitle(doc.id, suggestion)}
                            className="px-2.5 py-1 rounded-xl theme-bg-surface hover:theme-bg-elevated border-0 shadow-2xs text-[11px] font-semibold theme-text-secondary hover:theme-text-primary transition cursor-pointer"
                          >
                            + {suggestion}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <DocumentFilePicker
                      label={doc.title || documentTitleLabel}
                      subLabel={formatConfig.subLabel}
                      accept={formatConfig.accept}
                      fileUrl={doc.file_url || doc.url || ''}
                      fileName={doc.file_name || ''}
                      fileSize={doc.file_size || ''}
                      onChange={(fileData: any) => handleFileChange(doc.id, fileData)}
                      onRemove={() => handleFileRemove(doc.id)}
                      disabled={disabled}
                      compact={true}
                      activeBorder={true}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MultiDocumentManager;
