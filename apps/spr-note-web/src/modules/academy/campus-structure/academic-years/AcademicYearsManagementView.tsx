/**
 * SPR Note — AcademicYearsManagementView Component
 * ==================================================
 * High-level enterprise orchestrator for academic years.
 * Displays all academic years as collapsible profile cards,
 * with line-by-line sessions/terms revealed upon expansion.
 * Scoped under active Tenant ID to safeguard institution-level academic data.
 * Fully localized with 4-language i18n support.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { SessionsIcon, PlusIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import CustomSelect from '@/components/ui/CustomSelect';
import FilterBox, { FILTER_GRID_COMPACT_CLASS } from '@/components/ui/FilterBox';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { getAcademicYearStatus } from '@/utils/localStore';
import { AcademicYear, AcademicYearsManagementViewProps } from './types';
import { useAcademicYears } from './hooks/useAcademicYears';
import { AcademicYearCard } from './components';
import { useTranslation } from '@/i18n';
import { useCampusStructureTranslation } from '../locales';

export default function AcademicYearsManagementView({
  hideHeader = false,
}: AcademicYearsManagementViewProps) {
  const { openDrawer } = useRightSidebar();
  const {
    academicYears,
    globalActiveYear,
    deleteAcademicYear,
    setAsActiveYear,
  } = useAcademicYears();

  const { t, formatNumber } = useTranslation('academy');
  const { t: tCampus } = useCampusStructureTranslation();

  const [searchQuery, setSearchQuery] = useGlobalPageSearch();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [systemFilter, setSystemFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: tCampus('allStatuses', 'All Statuses') },
      { value: 'ACTIVE', label: tCampus('statusActive', 'Active') },
      { value: 'UPCOMING', label: tCampus('statusUpcoming', 'Upcoming') },
      { value: 'PAST', label: tCampus('statusCompleted', 'Completed') },
    ],
    [tCampus]
  );

  const systemOptions = useMemo(
    () => [
      { value: 'ALL', label: tCampus('allTermSystems', 'All Term Systems') },
      { value: 'SEMESTER', label: t('semesterSystem', 'Semester System') },
      { value: 'TRIMESTER', label: t('trimesterSystem', 'Trimester System') },
      { value: 'QUARTER', label: t('quarterSystem', 'Quarter System') },
      { value: 'ANNUAL', label: t('annualSession', 'Annual Session') },
      { value: 'CUSTOM', label: t('customTermSystem', 'Custom Term System') },
    ],
    [t, tCampus]
  );

  const filteredYears = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return academicYears.filter((ay) => {
      if (statusFilter !== 'ALL') {
        const st = getAcademicYearStatus(ay.startDate, ay.endDate);
        const normalizedSt = st === 'COMPLETED' ? 'PAST' : st;
        if (normalizedSt !== statusFilter) return false;
      }
      if (systemFilter !== 'ALL' && ay.termSystem !== systemFilter) return false;
      if (!q) return true;
      const termsText = (ay.terms || []).map((term) => term.name).join(' ').toLowerCase();
      return (ay.name || '').toLowerCase().includes(q) || termsText.includes(q);
    });
  }, [academicYears, searchQuery, statusFilter, systemFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, systemFilter]);

  const paginatedYears = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredYears.slice(startIdx, startIdx + pageSize);
  }, [filteredYears, currentPage, pageSize]);

  const hasFilters = Boolean(searchQuery.trim() || statusFilter !== 'ALL' || systemFilter !== 'ALL');
  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setSystemFilter('ALL');
  };

  // Open Drawer for Add/Edit
  const handleOpenAdd = () => {
    openDrawer('campus-action', { action: 'academic_years', mode: 'add' });
  };

  const handleOpenEdit = (year: AcademicYear) => {
    openDrawer('campus-action', { action: 'academic_years', mode: 'edit', yearId: year.id, data: year });
  };

  const handleSwitchSession = (year: AcademicYear) => {
    openDrawer('campus-action', { action: 'switch_session', yearId: year.id });
  };

  return (
    <div className="@container flex flex-col w-full space-y-4 animate-fade-in">
      {/* ─── 0. Top Management Toolbar / Header ───────────────────────── */}
      {!hideHeader && (
        <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3 pb-3 border-0">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base @[520px]:text-lg font-bold theme-text-primary">
                {t('academicYears', 'Academic Years')}
              </h2>
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full theme-bg-app border-0 theme-accent shadow-2xs">
                {formatNumber(academicYears.length)} {t('academicYears', 'Years')}
              </span>
            </div>
            <p className="text-xs theme-text-secondary mt-0.5">
              {t(
                'manageAcademicYearsDesc',
                'Manage discrete institutional academic calendars, session boundaries, and semester terms.'
              )}
            </p>
          </div>

          <div className="shrink-0 self-start @[520px]:self-auto">
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={handleOpenAdd}
            >
              {t('createAcademicYear', 'Add Academic Year')}
            </CustomButton>
          </div>
        </div>
      )}

      {/* Compact Borderless FilterBox Toolbar (Search powered by Global Search) */}
      {academicYears.length > 0 && (
        <FilterBox
          variant="card"
          showCardWrapper={true}
          collapsible={false}
          inlineActions={true}
          hasActiveFilters={hasFilters}
          onResetFilters={handleResetFilters}
          resetLabel={tCampus('clearFilters', 'Reset')}
          className="!rounded-3xl p-3 @[520px]:p-4"
          primaryRow={
            <div className={FILTER_GRID_COMPACT_CLASS}>
              <CustomSelect
                label={tCampus('statusLabel', 'Status')}
                options={statusOptions}
                value={statusFilter}
                onChange={(val: any) => setStatusFilter(String(val || 'ALL'))}
                searchable={false}
                showBadge={false}
              />
              <CustomSelect
                label={tCampus('termSystemLabel', 'Term System')}
                options={systemOptions}
                value={systemFilter}
                onChange={(val: any) => setSystemFilter(String(val || 'ALL'))}
                searchable={false}
                showBadge={false}
              />
            </div>
          }
        />
      )}

      {/* ─── 1. EmptyState or Collapsible Academic Year Cards Stack ───── */}
      {filteredYears.length === 0 ? (
        <EmptyState
          icon={SessionsIcon}
          iconVariant="sub"
          title={
            hasFilters
              ? tCampus('noMatchingYears', 'No Matching Academic Years')
              : t('noAcademicYearsFound', 'No Academic Years Found')
          }
          description={
            hasFilters
              ? tCampus('emptyMatchDesc', 'No records match your current search and filter criteria.')
              : t(
                  'noAcademicYearsSubMessage',
                  'Configure an academic year to scope classes, admissions, routines, and exam schedules.'
                )
          }
          action={
            hasFilters
              ? {
                  label: tCampus('clearFilters', 'Clear Filters'),
                  onClick: handleResetFilters,
                }
              : {
                  label: t('createAcademicYear', 'Create Academic Year'),
                  icon: PlusIcon,
                  onClick: handleOpenAdd,
                }
          }
        />
      ) : (
        <div className="space-y-4">
          {paginatedYears.map((ay) => {
            const isAct = String(globalActiveYear?.id) === String(ay.id);

            return (
              <AcademicYearCard
                key={ay.id}
                year={ay}
                isGlobalActive={isAct}
                defaultExpanded={false}
                onEdit={handleOpenEdit}
                onDelete={deleteAcademicYear}
                onSwitchSession={handleSwitchSession}
                onSetActive={setAsActiveYear}
              />
            );
          })}
        </div>
      )}

      {filteredYears.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={filteredYears.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          itemLabel={tCampus('academicYearsFooterLabel', 'academic years')}
          className="mt-2"
        />
      )}
    </div>
  );
}
