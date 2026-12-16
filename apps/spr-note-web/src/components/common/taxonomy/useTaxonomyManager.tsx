import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ActionMenu from '../../ui/ActionMenu';
import { CheckIcon, EditIcon, EyeIcon, TrashIcon } from '../../ui/Icons';
import { useToast } from '../../../context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';
import { useTranslation } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import { TaxonomyDetailDrawer } from './TaxonomyDetailDrawer';
import { TaxonomyDrawerForm } from './TaxonomyDrawerForm';
import type { CompactTaxonomyManagerProps, TaxonomyItem } from './types';

/**
 * State, cloud load/save, drawer orchestration, and DataTable column builder
 * for CompactTaxonomyManager.
 */
export function useTaxonomyManager({
  fetchItems,
  createItem,
  updateItem,
  deleteItem,
  itemTypeName = 'Category',
  typeOptions = null,
  typeLabel = 'Type',
  hideStatus = false,
  multiLanguage = false,
  refreshEvents = [],
  extraFields = null,
  onManageTypes = null,
  customDrawerForm = null,
}: CompactTaxonomyManagerProps) {
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;
  const { language, formatNumber } = useTranslation('common');

  const fetchItemsRef = useRef(fetchItems);
  fetchItemsRef.current = fetchItems;
  const createItemRef = useRef(createItem);
  createItemRef.current = createItem;
  const updateItemRef = useRef(updateItem);
  updateItemRef.current = updateItem;
  const deleteItemRef = useRef(deleteItem);
  deleteItemRef.current = deleteItem;

  const [items, setItems] = useState<TaxonomyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingItem, setDeletingItem] = useState<TaxonomyItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = useCallback(async () => {
    const fetcher = fetchItemsRef.current;
    if (!fetcher) return;
    setIsLoading(true);
    try {
      const data = await fetcher({ all: true });
      setItems(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error(`[CompactTaxonomyManager] Error loading ${itemTypeName}:`, err);
      showToast(err?.message || `Failed to load ${itemTypeName.toLowerCase()} items`, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [itemTypeName, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, fetchItems]);

  const refreshEventsKey = refreshEvents.join('|');
  useEffect(() => {
    const events = ['spr_taxonomies_synced', ...refreshEvents];
    const handler = () => {
      loadData();
    };
    events.forEach((evt) => window.addEventListener(evt, handler));
    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handler));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshEventsKey, loadData]);

  const taxonomyDrawerKey = `taxonomy-${itemTypeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const DrawerFormComponent = customDrawerForm || TaxonomyDrawerForm;

  useDrawerRegistration(
    taxonomyDrawerKey,
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const itemId = params.get('id');
      const foundItem = itemId ? items.find((i) => String(i.id) === String(itemId)) || null : null;

      if (mode === 'detail') {
        return {
          title: `${itemTypeName} Details`,
          category: 'Taxonomy & Settings',
          width: 480,
          content: (
            <TaxonomyDetailDrawer
              key={`taxonomy-detail-${foundItem?.id || 'none'}`}
              item={foundItem}
              itemTypeName={itemTypeName}
              typeOptions={typeOptions}
              typeLabel={typeLabel}
              hideStatus={hideStatus}
              extraFields={extraFields}
              onEdit={(targetItem) => {
                openDrawer(taxonomyDrawerKey, { mode: 'edit', id: targetItem.id });
              }}
              onClose={closeDrawer}
            />
          ),
        };
      }

      if (mode === 'edit') {
        return {
          title: `Edit ${itemTypeName}`,
          category: 'Taxonomy & Settings',
          width: 480,
          content: (
            <DrawerFormComponent
              key={`taxonomy-form-edit-${foundItem?.id || 'edit'}`}
              initialData={foundItem}
              itemTypeName={itemTypeName}
              typeOptions={typeOptions}
              typeLabel={typeLabel}
              hideStatus={hideStatus}
              multiLanguage={multiLanguage}
              defaultOrder={foundItem?.order ?? items.length + 1}
              extraFields={extraFields}
              onManageTypes={onManageTypes}
              onSave={async (payload) => {
                try {
                  const safePayload = {
                    ...payload,
                    id: foundItem?.id,
                    code: foundItem?.code || payload.code,
                  };
                  if (updateItemRef.current) {
                    const updated = await updateItemRef.current(foundItem?.id, safePayload);
                    if (Array.isArray(updated)) {
                      setItems(updated);
                    }
                  }
                  showToast(`${itemTypeName} updated successfully!`, 'success');
                  closeDrawer();
                  await loadData();
                } catch (err: any) {
                  showToast(err?.message || `Failed to update ${itemTypeName.toLowerCase()}`, 'error');
                }
              }}
              onCancel={closeDrawer}
            />
          ),
        };
      }

      return {
        title: `Add New ${itemTypeName}`,
        category: 'Taxonomy & Settings',
        width: 480,
        content: (
          <DrawerFormComponent
            key={`taxonomy-form-add-${itemTypeName}`}
            itemTypeName={itemTypeName}
            typeOptions={typeOptions}
            typeLabel={typeLabel}
            hideStatus={hideStatus}
            multiLanguage={multiLanguage}
            defaultOrder={items.length + 1}
            extraFields={extraFields}
            onManageTypes={onManageTypes}
            onSave={async (payload) => {
              try {
                if (createItemRef.current) {
                  const created = await createItemRef.current(payload);
                  if (created && typeof created === 'object' && !Array.isArray(created)) {
                    setItems((prev) => {
                      const next = prev.some((x) => String(x.id) === String(created.id))
                        ? prev.map((x) => (String(x.id) === String(created.id) ? created : x))
                        : [...prev, created];
                      return [...next].sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
                    });
                  }
                }
                showToast(`${itemTypeName} created successfully!`, 'success');
                closeDrawer();
                await loadData();
              } catch (err: any) {
                showToast(err?.message || `Failed to create ${itemTypeName.toLowerCase()}`, 'error');
              }
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [
      taxonomyDrawerKey,
      items,
      itemTypeName,
      typeOptions,
      typeLabel,
      hideStatus,
      multiLanguage,
      extraFields,
      onManageTypes,
      loadData,
      closeDrawer,
      showToast,
      DrawerFormComponent,
    ]
  );

  const handleOpenDetailDrawer = useCallback(
    (item: TaxonomyItem) => {
      openDrawer(taxonomyDrawerKey, { mode: 'detail', id: item.id });
    },
    [openDrawer, taxonomyDrawerKey]
  );

  const handleOpenAddDrawer = useCallback(() => {
    openDrawer(taxonomyDrawerKey, { mode: 'add' });
  }, [openDrawer, taxonomyDrawerKey]);

  const handleOpenEditDrawer = useCallback(
    (item: TaxonomyItem) => {
      openDrawer(taxonomyDrawerKey, { mode: 'edit', id: item.id });
    },
    [openDrawer, taxonomyDrawerKey]
  );

  const handleToggleActive = useCallback(
    async (item: TaxonomyItem) => {
      if (!updateItemRef.current) return;
      try {
        await updateItemRef.current(item.id, { is_active: !item.is_active });
        const displayName = getLocalizedValue(item.name_i18n, language) || item.name;
        showToast(`"${displayName}" marked as ${!item.is_active ? 'Active' : 'Inactive'}`, 'info');
        await loadData();
      } catch (err: any) {
        showToast(err?.message || 'Failed to update status', 'error');
      }
    },
    [language, showToast, loadData]
  );

  const handleDelete = useCallback(async () => {
    if (!deletingItem || !deleteItemRef.current) return;
    setIsDeleting(true);
    try {
      const displayName = getLocalizedValue(deletingItem.name_i18n, language) || deletingItem.name;
      await deleteItemRef.current(deletingItem.id);
      showToast(`"${displayName}" deleted successfully!`, 'success');
      setDeletingItem(null);
      await loadData();
    } catch (err: any) {
      showToast(err?.message || `Failed to delete ${itemTypeName.toLowerCase()}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [deletingItem, language, showToast, loadData, itemTypeName]);

  const columns = useMemo(
    () => [
      {
        header: '#',
        key: 'order',
        align: 'center',
        headerClassName: 'w-12',
        render: (item: TaxonomyItem, idx?: number) => (
          <span className="font-mono theme-text-secondary text-[11px]">
            {formatNumber(item.order ?? (idx ?? 0) + 1)}
          </span>
        ),
      },
      {
        header: `${itemTypeName} Name`,
        key: 'name',
        render: (item: TaxonomyItem) => {
          const displayName = getLocalizedValue(item.name_i18n, language) || item.name;
          const displayDesc = getLocalizedValue(item.description_i18n, language) || item.description;
          return (
            <div className="space-y-0.5">
              <div className="font-bold theme-text-primary text-xs">{displayName}</div>
              {displayDesc && (
                <div className="text-[11px] theme-text-secondary line-clamp-1">{displayDesc}</div>
              )}
            </div>
          );
        },
      },
      ...(Array.isArray(typeOptions)
        ? [
            {
              header: typeLabel,
              key: 'type',
              render: (item: TaxonomyItem) => {
                const matched = typeOptions.find((t) => t.value === item.type);
                return (
                  <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold theme-bg-app border-0 theme-text-primary">
                    {matched ? matched.label : item.type || '—'}
                  </span>
                );
              },
            },
          ]
        : []),
      ...(Array.isArray(extraFields)
        ? extraFields
            .filter((f) => !f.hideInTable)
            .map((field) => ({
              header: field.tableHeader || field.header || field.label,
              key: field.name,
              render: (item: TaxonomyItem) => {
                const val = item[field.name];
                if (field.renderBadge) {
                  return field.renderBadge(val, item);
                }
                if (field.type === 'boolean' || field.type === 'switch' || field.type === 'toggle') {
                  const enabled = val !== undefined ? Boolean(val) : Boolean(field.defaultValue);
                  return (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border-0 ${
                        enabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'theme-bg-app theme-text-secondary'
                      }`}
                    >
                      {enabled ? 'Yes' : 'No'}
                    </span>
                  );
                }
                const opt = Array.isArray(field.options)
                  ? field.options.find((o) => o.value === val)
                  : null;
                return (
                  <span className="px-2.5 py-0.5 rounded-lg theme-bg-app border-0 text-[11px] font-semibold theme-text-primary">
                    {opt ? opt.label : val || '—'}
                  </span>
                );
              },
            }))
        : []),
      ...(!hideStatus
        ? [
            {
              header: 'Status',
              key: 'is_active',
              headerClassName: 'w-28',
              render: (item: TaxonomyItem) => (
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
              ),
            },
          ]
        : []),
      {
        header: '',
        key: 'actions',
        headerClassName: 'w-16 text-right',
        render: (item: TaxonomyItem) => {
          const actionItems: any[] = [
            {
              label: 'Edit',
              icon: EditIcon,
              onClick: () => handleOpenEditDrawer(item),
            },
            {
              label: 'View Details',
              icon: EyeIcon,
              onClick: () => handleOpenDetailDrawer(item),
            },
            ...(!hideStatus
              ? [
                  {
                    label: item.is_active ? 'Mark Inactive' : 'Mark Active',
                    icon: CheckIcon,
                    onClick: () => handleToggleActive(item),
                  },
                ]
              : []),
            {
              label: 'Delete',
              icon: TrashIcon,
              variant: 'danger' as const,
              divider: true,
              onClick: () => setDeletingItem(item),
            },
          ];

          return <ActionMenu items={actionItems} align="right" />;
        },
      },
    ],
    [
      itemTypeName,
      typeOptions,
      typeLabel,
      extraFields,
      hideStatus,
      handleOpenEditDrawer,
      handleOpenDetailDrawer,
      handleToggleActive,
      language,
      formatNumber,
    ]
  );

  return {
    items,
    isLoading,
    deletingItem,
    setDeletingItem,
    isDeleting,
    columns,
    handleOpenAddDrawer,
    handleOpenEditDrawer,
    handleDelete,
  };
}
