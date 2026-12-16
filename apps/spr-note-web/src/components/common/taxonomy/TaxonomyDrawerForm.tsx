import React, { useEffect, useState } from 'react';
import { EditIcon, PlusIcon, SaveIcon, TrashIcon } from '../../ui/Icons';
import { useToast } from '../../../context/ToastContext';
import { useTenant } from '../../../context/TenantContext';
import { useTranslation } from '@/i18n';
import type { LanguageCode } from '@/i18n/types';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import {
  calendarEventKindsStore,
  calendarWorkingScheduleKindsStore,
  staffCategoriesStore,
} from '../../../utils/localStore';
import { DrawerContainer } from '../../layout';
import CustomInput from '../../ui/custom-input';
import CustomSelect from '../../ui/CustomSelect';
import ClassSelect from '../../selectors/ClassSelect';
import type { TaxonomyDrawerFormProps, TaxonomyTypeOption } from './types';

function buildInitialFormState(
  initialData: TaxonomyDrawerFormProps['initialData'],
  typeOptions: TaxonomyDrawerFormProps['typeOptions'],
  extraFields: TaxonomyDrawerFormProps['extraFields'],
  language: LanguageCode = 'en',
  defaultOrder: number = 0
): Record<string, any> {
  const nameMap = normalizeLocalizedValue(
    initialData?.name_i18n || initialData?.name || '',
    language
  );
  const descMap = normalizeLocalizedValue(
    initialData?.description_i18n || initialData?.description || '',
    language
  );
  const resolvedName = getLocalizedValue(nameMap, language) || initialData?.name || '';
  const resolvedDesc = getLocalizedValue(descMap, language) || initialData?.description || '';

  const base: Record<string, any> = {
    name: resolvedName,
    name_i18n: nameMap,
    type: initialData?.type || (typeOptions && typeOptions.length > 0 ? typeOptions[0].value : ''),
    description: resolvedDesc,
    description_i18n: descMap,
    order: initialData?.order ?? defaultOrder,
    is_active: initialData?.is_active ?? true,
  };
  if (Array.isArray(extraFields)) {
    extraFields.forEach((f) => {
      base[f.name] = initialData?.[f.name] !== undefined ? initialData[f.name] : f.defaultValue ?? '';
    });
  }
  return base;
}

/**
 * Drawer Form for creating and editing taxonomy items inside the Right Sidebar.
 * Strictly borderless soft-surface design with @container responsiveness.
 */
export const TaxonomyDrawerForm: React.FC<TaxonomyDrawerFormProps> = ({
  initialData = null,
  itemTypeName = 'Category',
  typeOptions = null,
  typeLabel = 'Type',
  hideStatus = false,
  multiLanguage = false,
  defaultOrder = 0,
  extraFields = null,
  onManageTypes = null,
  onSave,
  onCancel,
}) => {
  const { activeTenantId } = useTenant() as any;
  const { showToast } = useToast() as any;
  const { language } = useTranslation('common');

  const hasTypes = Array.isArray(typeOptions);
  const [kindsList, setKindsList] = useState<TaxonomyTypeOption[]>(() => (hasTypes ? typeOptions! : []));
  const [isManageOpen, setIsManageOpen] = useState(false);

  const [editingKindVal, setEditingKindVal] = useState<string | null>(null);
  const [editKindLabel, setEditKindLabel] = useState('');
  const [deletingKindObj, setDeletingKindObj] = useState<TaxonomyTypeOption | null>(null);
  const [kindReplacementVal, setKindReplacementVal] = useState('');
  const [newKindName, setNewKindName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState<Record<string, any>>(() =>
    buildInitialFormState(initialData, typeOptions, extraFields, language, defaultOrder)
  );

  useEffect(() => {
    setKindsList(Array.isArray(typeOptions) ? typeOptions : []);
  }, [typeOptions]);

  const initialId = initialData?.id ?? null;
  useEffect(() => {
    setFormData(buildInitialFormState(initialData, typeOptions, extraFields, language, defaultOrder));
    setIsManageOpen(false);
    setEditingKindVal(null);
    setDeletingKindObj(null);
    // Re-initialize only when switching target record ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);

  const refreshKinds = () => {
    if (itemTypeName === 'Staff Rank') {
      const stored = staffCategoriesStore.getCategories(activeTenantId);
      setKindsList(Array.isArray(stored) ? stored : []);
    } else if (itemTypeName === 'Working Schedule' && onManageTypes) {
      const stored = calendarWorkingScheduleKindsStore.getKinds(activeTenantId);
      setKindsList(Array.isArray(stored) ? stored : []);
    } else if (itemTypeName === 'Event Type' && onManageTypes) {
      const stored = calendarEventKindsStore.getKinds(activeTenantId);
      setKindsList(Array.isArray(stored) ? stored : []);
    }
  };

  const handleAddKind = (e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();
    if (!newKindName.trim()) return;
    try {
      if (itemTypeName === 'Staff Rank') {
        const val = newKindName.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        staffCategoriesStore.addCategory(activeTenantId, {
          value: val,
          label: newKindName.trim(),
          badge: val.slice(0, 5),
        });
      } else if (itemTypeName === 'Working Schedule') {
        calendarWorkingScheduleKindsStore.addKind(activeTenantId, { label: newKindName.trim() });
      } else {
        calendarEventKindsStore.addKind(activeTenantId, { label: newKindName.trim() });
      }
      setNewKindName('');
      refreshKinds();
      showToast(`Added new ${typeLabel.toLowerCase()}`, 'success');
    } catch {
      showToast('Failed to add type', 'error');
    }
  };

  const handleSaveEditKind = (oldVal: string) => {
    if (!editKindLabel.trim()) return;
    try {
      if (itemTypeName === 'Staff Rank') {
        staffCategoriesStore.updateCategory(activeTenantId, oldVal, editKindLabel.trim());
      } else if (itemTypeName === 'Working Schedule') {
        calendarWorkingScheduleKindsStore.updateKind(activeTenantId, oldVal, { label: editKindLabel.trim() });
      } else {
        calendarEventKindsStore.updateKind(activeTenantId, oldVal, { label: editKindLabel.trim() });
      }
      setEditingKindVal(null);
      refreshKinds();
      showToast('Updated successfully', 'success');
    } catch {
      showToast('Failed to update', 'error');
    }
  };

  const handlePromptDeleteKind = (k: TaxonomyTypeOption) => {
    const remaining = kindsList.filter((item) => item.value !== k.value);
    setEditingKindVal(null);
    setDeletingKindObj(k);
    setKindReplacementVal(remaining[0]?.value || '');
  };

  const handleConfirmDeleteKind = () => {
    if (!deletingKindObj) return;
    try {
      if (itemTypeName === 'Staff Rank') {
        staffCategoriesStore.deleteCategory(activeTenantId, deletingKindObj.value, kindReplacementVal);
      } else if (itemTypeName === 'Working Schedule') {
        calendarWorkingScheduleKindsStore.deleteKind(activeTenantId, deletingKindObj.value, kindReplacementVal);
      } else {
        calendarEventKindsStore.deleteKind(activeTenantId, deletingKindObj.value, kindReplacementVal);
      }
      if (formData.type === deletingKindObj.value) {
        setFormData((prev) => ({ ...prev, type: kindReplacementVal || '' }));
      }
      setDeletingKindObj(null);
      refreshKinds();
      showToast(`Deleted "${deletingKindObj.label}".`, 'info');
    } catch {
      showToast('Failed to delete type', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameMap = multiLanguage
      ? normalizeLocalizedValue(formData.name_i18n || formData.name, language)
      : null;
    const resolvedName = multiLanguage
      ? String(nameMap?.en || getLocalizedValue(nameMap, language) || formData.name || '').trim()
      : String(formData.name || '').trim();

    if (!resolvedName) {
      showToast(`${itemTypeName} name is required.`, 'warning');
      return;
    }

    const descMap = multiLanguage
      ? normalizeLocalizedValue(formData.description_i18n || formData.description, language)
      : null;
    const resolvedDesc = multiLanguage
      ? String(descMap?.en || getLocalizedValue(descMap, language) || formData.description || '').trim()
      : formData.description
      ? String(formData.description).trim()
      : '';

    let itemCode = initialData?.code;
    if (!itemCode) {
      const latinSource = nameMap?.en || resolvedName;
      const latinOnly = String(latinSource)
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 35);
      itemCode =
        latinOnly && latinOnly.length >= 2
          ? latinOnly
          : `ITEM_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    }

    setIsSubmitting(true);
    try {
      if (onSave) {
        await onSave({
          ...formData,
          ...(initialData?.id ? { id: initialData.id } : {}),
          name: resolvedName,
          ...(multiLanguage ? { name_i18n: nameMap, badge: initialData?.badge || resolvedName.slice(0, 32) } : {}),
          code: itemCode,
          type: formData.type || undefined,
          description: resolvedDesc,
          ...(multiLanguage ? { description_i18n: descMap } : {}),
          order: parseInt(formData.order, 10) || 0,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container flex flex-col justify-between flex-1 space-y-6 pt-2">
        {/* Main Form Section */}
        <div className="space-y-4">
          {multiLanguage ? (
            <CustomInput
              multiLanguage={true}
              label={`${itemTypeName} Display Name`}
              required
              value={formData.name_i18n}
              onChange={(val: any) => {
                const map = normalizeLocalizedValue(val, language);
                const primary = map.en || getLocalizedValue(map, language) || '';
                setFormData((prev) => ({ ...prev, name: primary, name_i18n: map }));
              }}
              placeholder={`Enter ${itemTypeName.toLowerCase()} name`}
            />
          ) : (
            <CustomInput
              label={`${itemTypeName} Display Name`}
              required
              value={formData.name}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, name: val }))}
              placeholder={`Enter ${itemTypeName.toLowerCase()} name`}
            />
          )}

          {/* Optional Type Selector + Inline Manager */}
          {hasTypes && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider select-none">
                  {typeLabel}
                </label>
                {Boolean(onManageTypes) && (
                  <button
                    type="button"
                    onClick={() => setIsManageOpen((prev) => !prev)}
                    className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer border-0 bg-transparent"
                  >
                    {isManageOpen ? 'Close Manager' : `Manage ${typeLabel}s`}
                  </button>
                )}
              </div>

              <CustomSelect
                value={formData.type}
                onChange={(val: any) => setFormData((prev) => ({ ...prev, type: val }))}
                options={kindsList}
                placeholder={
                  kindsList.length === 0
                    ? `No ${typeLabel.toLowerCase()}s added yet â€” click Manage ${typeLabel}s`
                    : `Select ${typeLabel}...`
                }
                searchable={kindsList.length > 4}
              />

              {isManageOpen && (
                <div className="mt-2 p-4 rounded-2xl theme-bg-app border-0 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-xs font-bold theme-text-primary">Manage {typeLabel}s</span>
                    <span className="text-[10.5px] font-mono theme-text-secondary">{kindsList.length} items</span>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar">
                    {kindsList.map((k) => {
                      if (editingKindVal === k.value) {
                        return (
                          <div key={k.value} className="flex items-center gap-2 p-2.5 rounded-xl theme-bg-surface border-0 shadow-xs">
                            <div className="flex-1 min-w-0">
                              <CustomInput
                                value={editKindLabel}
                                onChange={(val: string) => setEditKindLabel(val)}
                                autoFocus
                                compact
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveEditKind(k.value)}
                              className="px-3 py-1.5 rounded-xl theme-bg-accent text-white text-xs font-bold cursor-pointer border-0 shrink-0"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKindVal(null)}
                              className="px-2.5 py-1.5 rounded-xl theme-bg-app text-xs theme-text-secondary cursor-pointer border-0 shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={k.value}
                          className="flex items-center justify-between p-2.5 rounded-xl theme-bg-surface border-0 shadow-xs text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full theme-bg-accent shrink-0" />
                            <span className="font-semibold theme-text-primary truncate">{k.label}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKindVal(k.value);
                                setEditKindLabel(k.label);
                                setDeletingKindObj(null);
                              }}
                              className="p-1.5 rounded-lg hover:theme-bg-app theme-text-secondary hover:theme-text-primary transition border-0 cursor-pointer"
                              title="Edit Type"
                            >
                              <EditIcon className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePromptDeleteKind(k)}
                              className="p-1.5 rounded-lg hover:theme-bg-app theme-text-secondary hover:text-rose-500 transition border-0 cursor-pointer"
                              title="Delete Type with Replacement"
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {deletingKindObj && (
                    <div className="p-3.5 rounded-2xl theme-bg-surface border-0 shadow-xs space-y-2.5 text-xs">
                      <div className="theme-text-primary font-bold">
                        Delete &ldquo;{deletingKindObj.label}&rdquo;?
                      </div>
                      <p className="text-[11px] theme-text-secondary">
                        Select replacement type for existing items:
                      </p>
                      <CustomSelect
                        value={kindReplacementVal}
                        onChange={(val: any) => setKindReplacementVal(val)}
                        options={kindsList.filter((k) => k.value !== deletingKindObj.value)}
                        placeholder="Select replacement..."
                      />
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setDeletingKindObj(null)}
                          className="px-3 py-1.5 rounded-xl theme-bg-app text-xs theme-text-secondary border-0 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDeleteKind}
                          className="px-3.5 py-1.5 rounded-xl theme-bg-accent text-white text-xs font-bold border-0 cursor-pointer"
                        >
                          Confirm &amp; Replace
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomInput
                        value={newKindName}
                        onChange={(val: string) => setNewKindName(val)}
                        placeholder={`Add new ${typeLabel.toLowerCase()}...`}
                        compact
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddKind}
                      disabled={!newKindName.trim()}
                      className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl theme-bg-accent text-white text-xs font-bold disabled:opacity-40 border-0 cursor-pointer shrink-0"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dynamic Extra Config Fields */}
          {Array.isArray(extraFields) &&
            extraFields.map((field) => {
              if (field.type === 'class_select' || field.type === 'class') {
                return (
                  <ClassSelect
                    key={field.name}
                    label={field.label}
                    value={formData[field.name] !== undefined ? formData[field.name] : field.defaultValue}
                    onChange={(val: any) => setFormData((prev) => ({ ...prev, [field.name]: val }))}
                    allowAll={field.allowAll !== undefined ? field.allowAll : true}
                    allLabel={field.allLabel || 'All Classes (General / Default)'}
                    allValue={field.allValue || 'ALL'}
                    searchable={Boolean(field.searchable)}
                    placeholder={field.placeholder || `Select ${field.label.toLowerCase()}...`}
                  />
                );
              }

              if (field.type === 'boolean' || field.type === 'switch' || field.type === 'toggle') {
                const isChecked =
                  formData[field.name] !== undefined ? Boolean(formData[field.name]) : Boolean(field.defaultValue);
                return (
                  <div
                    key={field.name}
                    className={`p-3.5 rounded-2xl border-0 ring-0 flex items-start justify-between gap-3 cursor-pointer transition ${
                      isChecked
                        ? 'bg-[var(--accent-main)]/12 dark:bg-[var(--accent-main)]/20'
                        : 'theme-bg-app hover:opacity-90'
                    }`}
                    onClick={() => setFormData((prev) => ({ ...prev, [field.name]: !isChecked }))}
                  >
                    <div className="min-w-0 pe-2">
                      <label className="text-xs font-bold theme-text-primary block cursor-pointer select-none">
                        {field.label}
                      </label>
                      {field.description && (
                        <p className="text-[11px] theme-text-secondary mt-0.5 leading-relaxed select-none">
                          {field.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isChecked}
                      onClick={(e) => {
                        e.stopPropagation();
                        setFormData((prev) => ({ ...prev, [field.name]: !isChecked }));
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-0 ring-0 transition-colors focus:outline-none ${
                        isChecked ? 'theme-bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                          isChecked ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              }

              if (field.type === 'select' || field.type === 'multiselect' || field.multiple) {
                return (
                  <CustomSelect
                    key={field.name}
                    label={field.label}
                    value={formData[field.name] || field.defaultValue}
                    onChange={(val: any) => setFormData((prev) => ({ ...prev, [field.name]: val }))}
                    options={field.options || []}
                    multiple={Boolean(field.multiple || field.type === 'multiselect')}
                    searchable={Boolean(field.searchable)}
                    placeholder={field.placeholder || `Select ${field.label.toLowerCase()}...`}
                  />
                );
              }

              return (
                <CustomInput
                  key={field.name}
                  label={field.label}
                  value={formData[field.name] || ''}
                  onChange={(val: string) => setFormData((prev) => ({ ...prev, [field.name]: val }))}
                  placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
                />
              );
            })}

          {multiLanguage ? (
            <CustomInput
              type="textarea"
              multiLanguage={true}
              label="Description / Remarks (Optional)"
              value={formData.description_i18n}
              onChange={(val: any) => {
                const map = normalizeLocalizedValue(val, language);
                const primary = map.en || getLocalizedValue(map, language) || '';
                setFormData((prev) => ({ ...prev, description: primary, description_i18n: map }));
              }}
              placeholder={`Optional details about this ${itemTypeName.toLowerCase()}...`}
              rows={3}
            />
          ) : (
            <CustomInput
              type="textarea"
              label="Description / Remarks (Optional)"
              value={formData.description}
              onChange={(val: string) => setFormData((prev) => ({ ...prev, description: val }))}
              placeholder={`Optional details about this ${itemTypeName.toLowerCase()}...`}
              rows={3}
            />
          )}

          <div className={hideStatus ? 'block' : 'grid grid-cols-1 @[460px]:grid-cols-2 gap-3'}>
            <CustomInput
              label="Display Order"
              type="number"
              min={0}
              value={formData.order}
              onChange={(val: any) => setFormData((prev) => ({ ...prev, order: val }))}
            />

            {!hideStatus && (
              <CustomSelect
                label="Status"
                value={formData.is_active ? 'YES' : 'NO'}
                onChange={(val: string) => setFormData((prev) => ({ ...prev, is_active: val === 'YES' }))}
                options={[
                  { value: 'YES', label: 'Active' },
                  { value: 'NO', label: 'Inactive' },
                ]}
              />
            )}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="pt-4 pb-2 flex items-center justify-end gap-2.5 mt-auto">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl theme-bg-app hover:opacity-85 theme-text-secondary text-xs font-semibold transition border-0 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 py-2.5 rounded-xl theme-bg-accent text-white font-bold text-xs uppercase tracking-wider shadow-xs hover:opacity-90 transition flex items-center justify-center gap-2 border-0 cursor-pointer disabled:opacity-50"
          >
            <SaveIcon className="w-3.5 h-3.5" />
            <span>{initialData ? 'Save Changes' : `Create ${itemTypeName}`}</span>
          </button>
        </div>
      </form>
    </DrawerContainer>
  );
};
