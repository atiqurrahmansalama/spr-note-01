import React from 'react';
import DataTable from '../ui/DataTable';
import { useTranslation } from '@/i18n';
import { getLocalizedValue } from '@/i18n/localizedEntity';
import {
  AlertTriangleIcon,
  BuildingOfficeIcon,
  PlusIcon,
} from '../ui/Icons';
import {
  TaxonomyDetailDrawer,
  TaxonomyDrawerForm,
  useTaxonomyManager,
  type CompactTaxonomyManagerProps,
} from './taxonomy';

export { TaxonomyDetailDrawer, TaxonomyDrawerForm };

/**
 * Reusable Compact Taxonomy / Category Manager.
 * Strictly borderless soft-surface design with @container responsiveness.
 */
export default function CompactTaxonomyManager(props: CompactTaxonomyManagerProps) {
  const {
    title = 'Categories',
    description = 'Manage categories, taxonomy tags, and system classifications.',
    itemTypeName = 'Category',
    headerExtra = null,
    hideCountBadge = false,
    icon: HeaderIcon = BuildingOfficeIcon,
    className = '',
  } = props;

  const { language, formatNumber } = useTranslation('common');
  const {
    items,
    isLoading,
    deletingItem,
    setDeletingItem,
    isDeleting,
    columns,
    handleOpenAddDrawer,
    handleOpenEditDrawer,
    handleDelete,
  } = useTaxonomyManager(props);

  return (
    <div className={`@container space-y-5 animate-fade-in ${className}`}>
      {/* Clean Borderless Header Card */}
      <div className="p-5 @[560px]:p-6 rounded-3xl border-0 theme-bg-surface shadow-xs flex flex-col @[560px]:flex-row items-start @[560px]:items-center justify-between gap-4 min-w-0">
        <div className="flex items-start @[560px]:items-center gap-3.5 min-w-0 flex-1">
          {HeaderIcon && (
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-main)]/15 theme-accent shrink-0 flex items-center justify-center border-0">
              <HeaderIcon className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base @[560px]:text-lg font-bold theme-text-primary tracking-tight">
                {title}
              </h2>
              {!hideCountBadge && (
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg theme-bg-app border-0 theme-text-secondary">
                  {formatNumber(items.length)}
                </span>
              )}
            </div>
            {description && (
              <p className="text-xs theme-text-secondary mt-1 max-w-2xl leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>

        {/* Right-aligned Header Actions */}
        <div className="flex items-center gap-2 w-full @[560px]:w-auto justify-end shrink-0">
          {headerExtra}
          <button
            type="button"
            onClick={handleOpenAddDrawer}
            className="w-full @[560px]:w-auto px-4 py-2.5 rounded-2xl theme-bg-accent text-white font-bold text-xs shadow-xs hover:opacity-90 transition flex items-center justify-center gap-2 border-0 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Add {itemTypeName}</span>
          </button>
        </div>
      </div>

      {/* Main Records DataTable */}
      <DataTable
        columns={columns as any}
        data={items}
        isLoading={isLoading}
        emptyTitle={`No ${itemTypeName}s Registered`}
        emptySubMessage={`Click the "Add ${itemTypeName}" button above to register your first item.`}
        emptyIcon={HeaderIcon}
        onRowClick={(item: any) => handleOpenEditDrawer(item)}
      />

      {/* Borderless Delete Confirmation Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-sm theme-bg-surface border-0 rounded-3xl p-6 shadow-2xl space-y-4 animate-scale-in text-start">
            <div className="flex items-center gap-3 theme-danger">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center border-0 shrink-0">
                <AlertTriangleIcon className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold theme-text-primary">Delete {itemTypeName}</h4>
                <p className="text-[11px] theme-text-secondary">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs theme-text-secondary leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="theme-text-primary">
                &ldquo;{getLocalizedValue(deletingItem.name_i18n, language) || deletingItem.name}&rdquo;
              </strong>
              ?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl theme-bg-app hover:opacity-85 theme-text-secondary text-xs font-semibold border-0 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition border-0 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
