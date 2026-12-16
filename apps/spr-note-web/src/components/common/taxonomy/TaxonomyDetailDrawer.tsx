import React from 'react';
import { EditIcon } from '../../ui/Icons';
import { DrawerContainer } from '../../layout';
import { useTranslation } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import type { TaxonomyDetailDrawerProps } from './types';

/**
 * Detail View Drawer for inspecting taxonomy configuration inside the Right Sidebar.
 * Strictly borderless soft-surface design with @container responsiveness.
 */
export const TaxonomyDetailDrawer: React.FC<TaxonomyDetailDrawerProps> = ({
  item,
  itemTypeName = 'Category',
  typeOptions = null,
  typeLabel = 'Type',
  hideStatus = false,
  extraFields = null,
  onEdit,
  onClose,
}) => {
  const { language } = useTranslation('common');
  if (!item) return null;

  const displayName = getLocalizedValue(item.name_i18n, language) || item.name;
  const displayDesc = getLocalizedValue(item.description_i18n, language) || item.description;
  const i18nEntries =
    item.name_i18n && typeof item.name_i18n === 'object'
      ? Object.entries(item.name_i18n).filter(([, val]) => Boolean(String(val || '').trim()))
      : [];

  const matchedType = Array.isArray(typeOptions)
    ? typeOptions.find((t) => t.value === item.type)
    : null;

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="@container flex flex-col justify-between min-h-full space-y-6 pt-2">
        <div className="space-y-5">
          {/* Header Hero Card */}
          <div className="p-5 rounded-3xl theme-bg-surface shadow-xs border-0 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[var(--accent-main)]/15 theme-accent-text">
                {itemTypeName} Details
              </span>
              {!hideStatus && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border-0 ${
                    item.is_active
                      ? 'bg-[var(--accent-main)]/15 theme-accent-text'
                      : 'theme-bg-app theme-text-secondary'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      item.is_active ? 'theme-bg-accent' : 'bg-zinc-400'
                    }`}
                  />
                  {item.is_active ? 'Active' : 'Inactive'}
                </span>
              )}
            </div>
            <h3 className="text-base font-bold theme-text-primary leading-snug">
              {displayName}
            </h3>
            {i18nEntries.length > 1 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {i18nEntries.map(([langCode, val]) => (
                  <span
                    key={langCode}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] theme-bg-app theme-text-secondary border-0"
                  >
                    <strong className="uppercase text-[9px] opacity-70">{langCode}</strong>
                    <span>{String(val)}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Structured Metadata Rows */}
          <div className="space-y-2.5 text-xs">
            {Array.isArray(typeOptions) && (
              <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3">
                <span className="theme-text-secondary font-medium shrink-0">{typeLabel}</span>
                <span className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-[var(--accent-main)]/15 theme-accent-text">
                  {matchedType ? matchedType.label : item.type || 'General'}
                </span>
              </div>
            )}

            {Array.isArray(extraFields) &&
              extraFields.map((field) => {
                const val = item[field.name];
                let displayContent: React.ReactNode = null;

                if (field.renderBadge) {
                  displayContent = field.renderBadge(val, item);
                } else if (field.type === 'boolean' || field.type === 'switch' || field.type === 'toggle') {
                  const isEnabled = val !== undefined ? Boolean(val) : Boolean(field.defaultValue);
                  displayContent = (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border-0 ${
                        isEnabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'theme-bg-surface theme-text-secondary shadow-xs'
                      }`}
                    >
                      {isEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  );
                } else if (Array.isArray(val)) {
                  displayContent = (
                    <div className="flex flex-wrap gap-1.5 justify-end max-w-[280px]">
                      {val.length === 0 ? (
                        <span className="theme-text-secondary">—</span>
                      ) : (
                        val.map((v) => {
                          const opt = Array.isArray(field.options)
                            ? field.options.find((o) => o.value === v)
                            : null;
                          return (
                            <span
                              key={String(v)}
                              className="px-2.5 py-0.5 rounded-lg font-mono text-[10.5px] font-bold theme-bg-surface theme-text-primary shadow-xs border-0"
                            >
                              {opt ? opt.tag || opt.label.split('(')[0].trim() : String(v)}
                            </span>
                          );
                        })
                      )}
                    </div>
                  );
                } else {
                  const matchedOpt = Array.isArray(field.options)
                    ? field.options.find((o) => o.value === val)
                    : null;
                  displayContent = (
                    <span className="px-2.5 py-1 rounded-xl text-[11px] font-semibold theme-bg-surface theme-text-primary shadow-xs border-0">
                      {matchedOpt ? matchedOpt.label : val !== undefined && val !== '' ? String(val) : '—'}
                    </span>
                  );
                }

                return (
                  <div
                    key={field.name}
                    className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3"
                  >
                    <span className="theme-text-secondary font-medium shrink-0">{field.label}</span>
                    {displayContent}
                  </div>
                );
              })}

            <div className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3">
              <span className="theme-text-secondary font-medium">Display Priority / Order</span>
              <span className="font-mono font-bold theme-text-primary px-2.5 py-0.5 rounded-lg theme-bg-surface shadow-xs">
                {item.order ?? 0}
              </span>
            </div>

            <div className="space-y-2 pt-2">
              <span className="text-[11px] font-bold uppercase tracking-wider theme-text-secondary block">
                Full Description &amp; Remarks
              </span>
              <div className="p-4 rounded-2xl theme-bg-app border-0 text-xs leading-relaxed theme-text-primary whitespace-pre-wrap min-h-[76px]">
                {displayDesc ? (
                  displayDesc
                ) : (
                  <span className="italic theme-text-secondary">
                    No additional description or remarks provided for this {itemTypeName.toLowerCase()}.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="pt-4 pb-2 flex items-center justify-end gap-2.5 mt-auto">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl theme-bg-app hover:opacity-85 theme-text-secondary text-xs font-semibold transition border-0 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="flex-1 py-2.5 rounded-xl theme-bg-accent text-white font-bold text-xs uppercase tracking-wider shadow-xs hover:opacity-90 transition flex items-center justify-center gap-2 border-0 cursor-pointer"
          >
            <EditIcon className="w-3.5 h-3.5" />
            <span>Edit {itemTypeName}</span>
          </button>
        </div>
      </div>
    </DrawerContainer>
  );
};
