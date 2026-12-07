import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ActionMenu from '../../ui/ActionMenu';
import { CheckIcon, EditIcon, EyeIcon, TrashIcon } from '../../ui/Icons';
import { useToast } from '../../../context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '../../../context/RightSidebarContext';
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
  extraFields = null,
  onManageTypes = null,
  customDrawerForm = null,
}: CompactTaxonomyManagerProps) {
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar() as any;

  const [items, setItems] = useState<TaxonomyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingItem, setDeletingItem] = useState<TaxonomyItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!fetchItems) return;
    setIsLoading(true);
    try {
      const data = await fetchItems({ all: true });
      setItems(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error(`[CompactTaxonomyManager] Error loading ${itemTypeName}:`, err);
      showToast(err?.message || `Failed to load ${itemTypeName.toLowerCase()} items`, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [fetchItems, itemTypeName, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
              extraFields={extraFields}
              onManageTypes={onManageTypes}
              onSave={async (payload) => {
                try {
                  const safePayload = {
                    ...payload,
                    id: foundItem?.id,
                    code: foundItem?.code || payload.code,
                  };
                  if (updateItem) await updateItem(foundItem?.id, safePayload);
                  showToast(`${itemTypeName} updated successfully!`, 'success');
                  closeDrawer();
                  loadData();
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
            extraFields={extraFields}
            onManageTypes={onManageTypes}
            onSave={async (payload) => {
              try {
                if (createItem) await createItem(payload);
                showToast(`${itemTypeName} created successfully!`, 'success');
                closeDrawer();
                loadData();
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
      extraFields,
      onManageTypes,
      createItem,
      updateItem,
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
      if (!updateItem) return;
      try {
        await updateItem(item.id, { is_active: !item.is_active });
        showToast(`"${item.name}" marked as ${!item.is_active ? 'Active' : 'Inactive'}`, 'info');
        loadData();
      } catch (err: any) {
        showToast(err?.message || 'Failed to update status', 'error');
      }
    },
    [updateItem, showToast, loadData]
  );

  const handleDelete = useCallback(async () => {
    if (!deletingItem || !deleteItem) return;
    setIsDeleting(true);
    try {
      await deleteItem(deletingItem.id);
      showToast(`"${deletingItem.name}" deleted successfully!`, 'success');
      setDeletingItem(null);
      loadData();
    } catch (err: any) {
      showToast(err?.message || `Failed to delete ${itemTypeName.toLowerCase()}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [deletingItem, deleteItem, showToast, loadData, itemTypeName]);

  const columns = useMemo(
    () => [
      {
        header: '#',
        key: 'order',
        align: 'center',
        headerClassName: 'w-12',
        render: (item: TaxonomyItem, idx?: number) => (
          <span className="font-mono theme-text-secondary text-[11px]">
            {item.order ?? (idx ?? 0) + 1}
          </span>
        ),
      },
      {
        header: `${itemTypeName} Name`,
        key: 'name',
        render: (item: TaxonomyItem) => (
          <div className="font-bold theme-text-primary text-xs">{item.name}</div>
        ),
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
