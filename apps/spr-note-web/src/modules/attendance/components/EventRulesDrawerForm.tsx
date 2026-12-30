import React, { useMemo, useState } from 'react';
import { DrawerContainer, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomButton from '@/components/ui/CustomButton';
import {
  CalendarIcon,
  CheckIcon,
  CloseIcon,
  EditIcon,
  PlusIcon,
  SaveIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { EventColorPickerDropdown } from '@/modules/academy/calendar-events/components/EventColorPickerDropdown';
import { resolveCanonicalEventColor, EVENT_COLORS } from '@/modules/academy/calendar-events/constants/eventColors';
import { useTranslation } from '@/i18n';
import { getLocalizedValue, normalizeLocalizedValue } from '@/i18n/localizedEntity';
import './locales';

export type EventRuleDrawerMode = 'add-event' | 'edit-event';

export interface EventRulesDrawerFormProps {
  mode: EventRuleDrawerMode;
  initialData?: any;
  presetTypeCode?: string;
  initialManageTypesOpen?: boolean;
  initialEditTypeCode?: string;
  eventKinds: any[];
  onSaveType: (payload: {
    mode: 'add' | 'edit';
    oldValue?: string;
    value: string;
    label: string;
    label_i18n: Record<string, string>;
    color: string;
  }) => Promise<string | false> | string | false;
  onDeleteType: (code: string, replacementCode?: string) => Promise<boolean> | boolean;
  onSaveEvent: (payload: {
    mode: 'add' | 'edit';
    id?: string;
    name: string;
    name_i18n: Record<string, string>;
    type: string;
    color: string;
    description: string;
    description_i18n: Record<string, string>;
    sourceEventId?: string;
  }) => Promise<boolean> | boolean;
  onCancel: () => void;
}

/**
 * Unified borderless @container Drawer Form for creating & editing Calendar Events
 * with built-in inline Event Type management (Add / Rename / Recolor / Delete).
 */
export const EventRulesDrawerForm: React.FC<EventRulesDrawerFormProps> = ({
  mode,
  initialData,
  presetTypeCode,
  initialManageTypesOpen = false,
  initialEditTypeCode = '',
  eventKinds: initialEventKinds,
  onSaveType,
  onDeleteType,
  onSaveEvent,
  onCancel,
}) => {
  const { t, language, formatNumber } = useTranslation('classAttendanceOffEvents');
  const isEditMode = mode === 'edit-event';

  // Local mirror so inline type creation/edit/delete updates dropdown instantly inside open drawer
  const [kindsList, setKindsList] = useState<any[]>(() => initialEventKinds || []);
  const [isManageOpen, setIsManageOpen] = useState<boolean>(
    Boolean(initialManageTypesOpen || initialEditTypeCode)
  );

  // Event fields
  const [nameMap, setNameMap] = useState<Record<string, string>>(() =>
    normalizeLocalizedValue(initialData?.name_i18n || initialData?.name || '', language)
  );
  const [descMap, setDescMap] = useState<Record<string, string>>(() =>
    normalizeLocalizedValue(initialData?.description_i18n || initialData?.description || '', language)
  );
  const [selectedParentType, setSelectedParentType] = useState<string>(() =>
    String(
      initialData?.type ||
        presetTypeCode ||
        initialEventKinds?.[0]?.value ||
        initialEventKinds?.[0]?.id ||
        ''
    ).toUpperCase()
  );
  const [color, setColor] = useState<string>(() =>
    resolveCanonicalEventColor(
      initialData?.color ||
        initialEventKinds?.find(
          (k) =>
            String(k.value || k.id || '').toUpperCase() ===
            String(initialData?.type || presetTypeCode || '').toUpperCase()
        )?.color,
      'eucalyptus'
    )
  );
  const [isSaving, setIsSaving] = useState(false);

  // Inline Type Manager states
  const [newTypeNameMap, setNewTypeNameMap] = useState<Record<string, string>>({});
  const [newTypeColor, setNewTypeColor] = useState<string>('eucalyptus');
  const [editingKindCode, setEditingKindCode] = useState<string | null>(() =>
    initialEditTypeCode ? initialEditTypeCode.toUpperCase() : null
  );
  const [editKindNameMap, setEditKindNameMap] = useState<Record<string, string>>(() => {
    if (!initialEditTypeCode) return {};
    const target = (initialEventKinds || []).find(
      (k) => String(k.value || k.id || '').toUpperCase() === initialEditTypeCode.toUpperCase()
    );
    return target ? normalizeLocalizedValue(target.label_i18n || target.label || '', language) : {};
  });
  const [editKindColor, setEditKindColor] = useState<string>(() => {
    if (!initialEditTypeCode) return 'eucalyptus';
    const target = (initialEventKinds || []).find(
      (k) => String(k.value || k.id || '').toUpperCase() === initialEditTypeCode.toUpperCase()
    );
    return resolveCanonicalEventColor(target?.color, 'eucalyptus');
  });
  const [deletingKindObj, setDeletingKindObj] = useState<any | null>(null);
  const [replacementCode, setReplacementCode] = useState<string>('');

  const parentTypeOptions = useMemo(
    () =>
      (kindsList || []).map((k: any) => {
        const code = String(k.value || k.id || '').toUpperCase();
        const label = getLocalizedValue(k.label_i18n, language) || k.label || code;
        return { value: code, label };
      }),
    [kindsList, language]
  );

  const getColorHex = (colorId?: string) => {
    const canon = resolveCanonicalEventColor(colorId, EVENT_COLORS[0].id);
    return EVENT_COLORS.find((c) => c.id === canon)?.hex || EVENT_COLORS[0].hex;
  };

  const handleAddInlineType = async () => {
    const primaryLabel = (
      newTypeNameMap.en ||
      getLocalizedValue(newTypeNameMap, language) ||
      Object.values(newTypeNameMap).find((v) => String(v || '').trim()) ||
      ''
    ).trim();
    if (!primaryLabel) return;

    const autoCode = primaryLabel
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
    const finalCode = autoCode || `TYPE_${Date.now()}`;

    const savedCode = await onSaveType({
      mode: 'add',
      value: finalCode,
      label: primaryLabel,
      label_i18n: newTypeNameMap,
      color: newTypeColor,
    });

    if (savedCode) {
      const nextItem = {
        id: savedCode,
        value: savedCode,
        label: primaryLabel,
        label_i18n: newTypeNameMap,
        color: newTypeColor,
      };
      setKindsList((prev) => [...prev, nextItem]);
      setSelectedParentType(savedCode);
      setColor(newTypeColor);
      setNewTypeNameMap({});
      setNewTypeColor('eucalyptus');
    }
  };

  const handleStartEditKind = (k: any) => {
    const code = String(k.value || k.id || '').toUpperCase();
    setDeletingKindObj(null);
    setEditingKindCode(code);
    setEditKindNameMap(normalizeLocalizedValue(k.label_i18n || k.label || '', language));
    setEditKindColor(resolveCanonicalEventColor(k.color, 'eucalyptus'));
  };

  const handleSaveInlineEditKind = async (oldCode: string) => {
    const primaryLabel = (
      editKindNameMap.en ||
      getLocalizedValue(editKindNameMap, language) ||
      Object.values(editKindNameMap).find((v) => String(v || '').trim()) ||
      ''
    ).trim();
    if (!primaryLabel) return;

    const savedCode = await onSaveType({
      mode: 'edit',
      oldValue: oldCode,
      value: oldCode,
      label: primaryLabel,
      label_i18n: editKindNameMap,
      color: editKindColor,
    });

    if (savedCode) {
      setKindsList((prev) =>
        prev.map((k) =>
          String(k.value || k.id || '').toUpperCase() === oldCode
            ? { ...k, label: primaryLabel, label_i18n: editKindNameMap, color: editKindColor }
            : k
        )
      );
      setEditingKindCode(null);
    }
  };

  const handlePromptDeleteKind = (k: any) => {
    const code = String(k.value || k.id || '').toUpperCase();
    const remaining = kindsList.filter(
      (item) => String(item.value || item.id || '').toUpperCase() !== code
    );
    setEditingKindCode(null);
    setDeletingKindObj(k);
    setReplacementCode(remaining[0] ? String(remaining[0].value || remaining[0].id || '').toUpperCase() : '');
  };

  const handleConfirmInlineDeleteKind = async () => {
    if (!deletingKindObj) return;
    const code = String(deletingKindObj.value || deletingKindObj.id || '').toUpperCase();
    const ok = await onDeleteType(code, replacementCode || undefined);
    if (ok) {
      setKindsList((prev) =>
        prev.filter((k) => String(k.value || k.id || '').toUpperCase() !== code)
      );
      if (selectedParentType === code) {
        setSelectedParentType(replacementCode || '');
      }
      setDeletingKindObj(null);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const primaryName = (
        nameMap.en ||
        getLocalizedValue(nameMap, language) ||
        Object.values(nameMap).find((v) => String(v || '').trim()) ||
        ''
      ).trim();

      const primaryDesc = (
        descMap.en ||
        getLocalizedValue(descMap, language) ||
        Object.values(descMap).find((v) => String(v || '').trim()) ||
        ''
      ).trim();

      const ok = await onSaveEvent({
        mode: isEditMode ? 'edit' : 'add',
        id: initialData?.id,
        name: primaryName,
        name_i18n: nameMap,
        type: selectedParentType,
        color,
        description: primaryDesc,
        description_i18n: descMap,
        sourceEventId: initialData?.sourceEventId,
      });
      if (ok) onCancel();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DrawerContainer padding="none" className="@container flex flex-col h-full">
      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
        <div className="flex-1 overflow-y-auto space-y-6 pt-2 pb-4">
          {/* Section 1: Event Details + Inline Event Type Manager */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2">
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
              <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                {t('drawerSectionDetails', 'Event Details')}
              </h4>
            </div>

            <CustomInput
              multiLanguage={true}
              label={t('eventNameLabel', 'Event Name')}
              value={nameMap}
              onChange={(val: any) => setNameMap(normalizeLocalizedValue(val, language))}
              placeholder={t('eventNamePlaceholder', 'e.g. Eid-ul-Fitr Holiday')}
              autoFocus={!initialManageTypesOpen && !initialEditTypeCode}
            />

            {/* Event Type Select with Inline Manage Types Toggle */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold theme-text-secondary uppercase tracking-wider select-none">
                  {t('eventTypeSelectLabel', 'Event Type')}
                </label>
                <button
                  type="button"
                  onClick={() => setIsManageOpen((prev) => !prev)}
                  className="text-[11px] font-semibold theme-accent hover:underline cursor-pointer border-0 bg-transparent shrink-0"
                >
                  {isManageOpen
                    ? t('closeManager', 'Close Manager')
                    : t('manageTypes', 'Manage Types')}
                </button>
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-3 items-end">
                <CustomSelect
                  placeholder={
                    kindsList.length === 0
                      ? t('noTypesYet', 'No event types added yet')
                      : t('eventTypeSelectPlaceholder', 'Select event type...')
                  }
                  options={parentTypeOptions}
                  value={selectedParentType}
                  onChange={(val: any) => {
                    const nextCode = String(val || '').toUpperCase();
                    setSelectedParentType(nextCode);
                    const matched = kindsList.find(
                      (k) => String(k.value || k.id || '').toUpperCase() === nextCode
                    );
                    if (matched?.color && !isEditMode) {
                      setColor(resolveCanonicalEventColor(matched.color, color));
                    }
                  }}
                  searchable={false}
                  size="md"
                />
                <EventColorPickerDropdown
                  label={t('eventColorLabel', 'Color')}
                  value={color}
                  onChange={setColor}
                />
              </div>

              {/* Inline Event Type Manager (reuses TaxonomyDrawerForm inline pattern) */}
              {isManageOpen && (
                <div className="mt-2 p-4 rounded-2xl theme-bg-app border-0 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold theme-text-primary">
                      {t('manageTypes', 'Manage Types')}
                    </span>
                    <span className="text-[11px] font-mono theme-text-secondary">
                      {formatNumber(kindsList.length, { useGrouping: false })}
                    </span>
                  </div>

                  {/* Quick Add Inline Type */}
                  <div className="space-y-2.5 p-3 rounded-2xl theme-bg-surface border-0 shadow-2xs">
                    <CustomInput
                      multiLanguage={true}
                      value={newTypeNameMap}
                      onChange={(val: any) => setNewTypeNameMap(normalizeLocalizedValue(val, language))}
                      placeholder={t('quickAddTypePlaceholder', 'New event type name...')}
                      compact
                    />
                    <div className="flex items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <EventColorPickerDropdown
                          label={t('eventColorLabel', 'Color')}
                          value={newTypeColor}
                          onChange={setNewTypeColor}
                        />
                      </div>
                      <CustomButton
                        type="button"
                        variant="primary"
                        size="sm"
                        icon={PlusIcon}
                        className="h-[44px] px-4 shrink-0 whitespace-nowrap"
                        onClick={handleAddInlineType}
                      >
                        {t('addTypeBtn', 'Add Type')}
                      </CustomButton>
                    </div>
                  </div>

                  {/* Delete Confirmation Inline */}
                  {deletingKindObj && (
                    <div className="p-3 rounded-2xl bg-rose-500/10 border-0 space-y-2.5">
                      <p className="text-xs theme-text-primary leading-relaxed">
                        {t(
                          'confirmDeleteTypeSubtitle',
                          'Are you sure you want to delete "{{name}}"? Existing events under it can be moved to another type.',
                          {
                            name:
                              getLocalizedValue(deletingKindObj.label_i18n, language) ||
                              deletingKindObj.label,
                          }
                        )}
                      </p>
                      <CustomSelect
                        label={t('moveEventsToLabel', 'Move existing events to')}
                        value={replacementCode}
                        onChange={(val: any) => setReplacementCode(String(val || ''))}
                        searchable={false}
                        size="sm"
                        options={[
                          { value: '', label: t('moveEventsNone', 'Unassigned') },
                          ...kindsList
                            .filter(
                              (k) =>
                                String(k.value || k.id || '').toUpperCase() !==
                                String(deletingKindObj.value || deletingKindObj.id || '').toUpperCase()
                            )
                            .map((k) => ({
                              value: String(k.value || k.id || '').toUpperCase(),
                              label: getLocalizedValue(k.label_i18n, language) || k.label || k.value,
                            })),
                        ]}
                      />
                      <div className="flex items-center justify-end gap-2">
                        <CustomButton
                          type="button"
                          variant="sub"
                          size="sm"
                          onClick={() => setDeletingKindObj(null)}
                        >
                          {t('cancel', 'Cancel')}
                        </CustomButton>
                        <CustomButton
                          type="button"
                          variant="danger"
                          size="sm"
                          icon={TrashIcon}
                          onClick={handleConfirmInlineDeleteKind}
                        >
                          {t('delete', 'Delete')}
                        </CustomButton>
                      </div>
                    </div>
                  )}

                  {/* Existing Types Inline List */}
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {kindsList.map((k) => {
                      const code = String(k.value || k.id || '').toUpperCase();
                      const label = getLocalizedValue(k.label_i18n, language) || k.label || code;

                      if (editingKindCode === code) {
                        return (
                          <div
                            key={code}
                            className="p-3 rounded-2xl theme-bg-surface border-0 shadow-xs space-y-2.5"
                          >
                            <CustomInput
                              multiLanguage={true}
                              value={editKindNameMap}
                              onChange={(val: any) =>
                                setEditKindNameMap(normalizeLocalizedValue(val, language))
                              }
                              autoFocus
                              compact
                            />
                            <div className="flex items-end gap-2">
                              <div className="flex-1 min-w-0">
                                <EventColorPickerDropdown
                                  label={t('eventColorLabel', 'Color')}
                                  value={editKindColor}
                                  onChange={setEditKindColor}
                                />
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleSaveInlineEditKind(code)}
                                  className="h-[44px] px-3.5 rounded-2xl theme-bg-accent theme-accent-text text-xs font-bold border-0 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                                >
                                  <CheckIcon className="w-3.5 h-3.5" />
                                  <span>{t('saveTypeBtn', 'Save')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingKindCode(null)}
                                  className="h-[44px] w-[44px] rounded-2xl theme-bg-app theme-text-secondary border-0 cursor-pointer flex items-center justify-center shrink-0"
                                  aria-label={t('cancel', 'Cancel')}
                                >
                                  <CloseIcon className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={code}
                          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl theme-bg-surface border-0 shadow-2xs text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border-0"
                              style={{ backgroundColor: getColorHex(k.color) }}
                            />
                            <span className="font-semibold theme-text-primary truncate">{label}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditKind(k)}
                              className="p-1.5 rounded-lg hover:theme-bg-app theme-text-secondary hover:theme-text-primary transition border-0 cursor-pointer"
                              title={t('editEventType', 'Edit Event Type')}
                            >
                              <EditIcon className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePromptDeleteKind(k)}
                              className="p-1.5 rounded-lg hover:theme-bg-app theme-text-secondary hover:text-rose-500 transition border-0 cursor-pointer"
                              title={t('deleteEventType', 'Delete Event Type')}
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Description */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2">
              <CalendarIcon className="w-4 h-4 theme-accent shrink-0" />
              <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                {t('drawerSectionAppearance', 'Appearance & Description')}
              </h4>
            </div>

            <CustomInput
              type="textarea"
              multiLanguage={true}
              label={t('descriptionLabel', 'Description')}
              value={descMap}
              onChange={(val: any) => setDescMap(normalizeLocalizedValue(val, language))}
              placeholder={t('descriptionPlaceholder', 'Short note about this event...')}
              rows={3}
            />
          </div>
        </div>

        <DrawerFooter className="pt-3 flex items-center justify-end gap-2">
          <CustomButton type="button" variant="sub" onClick={onCancel} disabled={isSaving}>
            {t('cancel', 'Cancel')}
          </CustomButton>
          <CustomButton type="submit" variant="primary" icon={SaveIcon} loading={isSaving}>
            {isEditMode
              ? t('saveChanges', 'Save Changes')
              : t('createEvent', 'Create Event')}
          </CustomButton>
        </DrawerFooter>
      </form>
    </DrawerContainer>
  );
};

export default EventRulesDrawerForm;
