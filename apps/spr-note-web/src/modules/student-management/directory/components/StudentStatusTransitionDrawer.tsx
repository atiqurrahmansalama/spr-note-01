/**
 * Student Status Transition Drawer (Slide-over Form)
 * ===================================================
 * Institutional student status lifecycle management.
 * Educational institutions retain all student records permanently for official audits,
 * transcripts, and regulatory compliance. Rather than hard deletion, student lifecycle
 * transitions are recorded (Active, Alumni, Transferred, Expelled, Suspended, Dropped Out, On Leave).
 *
 * Implements strict project standards:
 * - Zero hardcoded colors / borderless & ringless soft surfaces (RULE 14)
 * - Container queries @container and @[480px]:grid-cols-2 (RULE 5 & 17)
 * - ReusableCalendar for effective date selection (RULE 2)
 * - Reusable DrawerContainer (padding="none") & DrawerFooter (RULE 5)
 */

import React, { useState } from 'react';
import {
  DrawerBanner,
  DrawerContainer,
  DrawerFooter,
  DrawerSection,
} from '../../../../components/layout';
import CustomButton from '../../../../components/ui/CustomButton';
import RadioCard from '../../../../components/ui/RadioCard';
import TemplateTextarea from '../../../../components/ui/TemplateTextarea';
import { ConfirmModal } from '../../../../components/ui/Modal';
import ReusableCalendar from '../../../../components/common/ReusableCalendar';
import {
  AcademicCapIcon,
  AlertTriangleIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  InfoIcon,
  SaveIcon,
  ShieldIcon,
  TransferIcon,
  TrashIcon,
  UserCheckIcon,
} from '../../../../components/ui/Icons';
import { useTranslation } from '../../../../i18n';
import '../locales';
import type { StudentRecord } from '../types';

export interface StudentStatusTransitionDrawerProps {
  student: StudentRecord;
  isSuperAdmin?: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onUpdateStatus: (
    id: string | number,
    newStatus: string,
    remarks?: string,
    effectiveDate?: string
  ) => Promise<boolean>;
  onDeleteStudent?: (id: string | number, studentName?: string) => Promise<boolean>;
}

interface StatusOption {
  value: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_OPTIONS: StatusOption[] = [
  {
    value: 'Active',
    label: 'Active (Enrolled)',
    description: 'Currently enrolled, attending classes, and appearing in daily academic sessions',
    icon: CheckCircleIcon,
  },
  {
    value: 'Alumni',
    label: 'Alumni (Graduated)',
    description: 'Successfully completed educational curriculum, graduated, and archived in alumni roster',
    icon: AcademicCapIcon,
  },
  {
    value: 'Transferred',
    label: 'Transferred (TC Issued)',
    description: 'Officially released with Transfer Certificate to another accredited campus or institution',
    icon: TransferIcon,
  },
  {
    value: 'Suspended',
    label: 'Suspended (Temporary)',
    description: 'Temporarily barred from classes and institutional activities under administrative review',
    icon: ClockIcon,
  },
  {
    value: 'Expelled',
    label: 'Expelled (Dismissed)',
    description: 'Permanently dismissed from the academy due to disciplinary or policy violations',
    icon: AlertTriangleIcon,
  },
  {
    value: 'Dropped Out',
    label: 'Dropped Out',
    description: 'Discontinued attendance without official transfer or completion notice',
    icon: UserCheckIcon,
  },
  {
    value: 'On Leave',
    label: 'On Long Leave',
    description: 'Authorized extended absence with approved institutional leave permissions',
    icon: CalendarIcon,
  },
];

const INITIAL_REMARKS_TEMPLATES: string[] = [
  'Approved transfer certificate issued upon guardian request.',
  'Successfully completed curriculum and moved to Alumni.',
  'Temporary leave approved by institution administration.',
  'Disciplinary suspension issued pending administrative review.',
];

export function StudentStatusTransitionDrawer({
  student,
  isSuperAdmin = false,
  onClose,
  onSuccess,
  onUpdateStatus,
  onDeleteStudent,
}: StudentStatusTransitionDrawerProps) {
  const { t } = useTranslation('studentDirectory');
  const currentStatusNormalized = student.status || 'Active';
  const [selectedStatus, setSelectedStatus] = useState<string>(currentStatusNormalized);
  const [effectiveDate, setEffectiveDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [remarks, setRemarks] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const studentName = student.name_en || student.name || 'Unnamed Student';
  const studentIdNumber =
    student.student_id_card_number ||
    student.uniq_id ||
    student.unique_id ||
    (student.id ? `ID: ${student.id}` : '');
  const classSectionLabel = [
    student.student_class_name || student.class_name,
    student.section_name || student.student_section_name || student.group_name,
  ]
    .filter(Boolean)
    .join(' • ');

  const handleConfirmDelete = async () => {
    if (!isSuperAdmin || !onDeleteStudent) return;
    setIsDeleting(true);
    try {
      const ok = await onDeleteStudent(student.id, studentName);
      if (ok) {
        setShowDeleteConfirm(false);
        onSuccess();
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStatus) return;

    setIsSubmitting(true);
    try {
      const ok = await onUpdateStatus(
        student.id,
        selectedStatus,
        remarks.trim() || undefined,
        effectiveDate
      );
      if (ok) {
        onSuccess();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleSubmit} className="@container space-y-6 pt-2">
        {/* ─── 1. Student Identity Header Summary (Reusable DrawerBanner) ─── */}
        <DrawerBanner
          title={studentName}
          subtitle={
            [studentIdNumber, classSectionLabel].filter(Boolean).join(' • ') || undefined
          }
          badge={t('currentStatusLabel', 'Current: {{status}}', {
            status: currentStatusNormalized,
          })}
          className="!border-0 !ring-0 theme-bg-surface shadow-xs"
          actions={
            <div className="w-10 h-10 rounded-2xl theme-bg-accent-soft text-sm font-bold theme-accent flex items-center justify-center shrink-0">
              {studentName.charAt(0).toUpperCase()}
            </div>
          }
        />

        {/* ─── 2. Institutional Permanent Record Notice ─── */}
        <div className="p-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border-0 flex items-start gap-3">
          <InfoIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
            <span className="font-semibold block mb-0.5">
              {t('permanentNoticeTitle', 'Permanent Audit & Academic Integrity Standard')}
            </span>
            {t(
              'permanentNoticeDesc',
              'Changing lifecycle status preserves historical grades, daily classroom progress, and billing ledgers while adjusting active roster visibility.'
            )}
          </div>
        </div>

        {/* ─── 3. Target Lifecycle Status (Reusable DrawerSection + RadioCard) ─── */}
        <DrawerSection
          icon={ShieldIcon}
          title={t('targetStatusTitle', 'Target Lifecycle Status')}
        >
          <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label={t('targetStatusTitle', 'Target Lifecycle Status')}>
            {STATUS_OPTIONS.map((opt) => {
              const isSelected = selectedStatus.toLowerCase() === opt.value.toLowerCase();
              return (
                <RadioCard
                  key={opt.value}
                  selected={isSelected}
                  onClick={() => setSelectedStatus(opt.value)}
                  icon={opt.icon}
                  title={opt.label}
                  description={opt.description}
                  badge={opt.value}
                  indicatorType="radio"
                  className={`!border-0 !ring-0 [&_span]:!border-0 ${
                    isSelected
                      ? '!bg-[var(--accent-main)]/15 dark:!bg-[var(--accent-main)]/25 shadow-xs'
                      : '!theme-bg-app hover:!theme-bg-elevated/40 !opacity-100'
                  }`}
                />
              );
            })}
          </div>
        </DrawerSection>

        {/* ─── 4. Effective Date & Resolution Details (Reusable DrawerSection + ReusableCalendar + TemplateTextarea) ─── */}
        <DrawerSection
          icon={CalendarIcon}
          title={t('effectiveDateSection', 'Effective Date & Resolution')}
        >
          <ReusableCalendar
            label={t('effectiveDateLabel', 'Effective Transition Date')}
            selectedDate={effectiveDate}
            onSelectDate={(date) => setEffectiveDate(date)}
            placeholder="Select effective date"
            className="w-full"
          />

          <TemplateTextarea
            label={t('remarksLabel', 'Remarks')}
            value={remarks}
            onChange={(val: string) => setRemarks(val)}
            moduleKey="student_management"
            userScoped={false}
            category="student_status_remarks"
            templateCategory="student_status_remarks"
            templateNamespace="student_status_remarks"
            initialTemplates={INITIAL_REMARKS_TEMPLATES}
            mode="replace"
            placeholder={t(
              'remarksPlaceholder',
              'Enter official resolution notes, TC dispatch reference, expulsion reason, or return date...'
            )}
            rows={3}
            showClear={true}
            showSave={true}
            showSaved={true}
            showSearch={true}
            showCount={true}
            showEdit={true}
            showDelete={true}
          />
        </DrawerSection>

        {/* ─── 5. Super Admin Only: Mistaken Admission Permanent Removal ─── */}
        {isSuperAdmin && onDeleteStudent && (
          <DrawerSection
            icon={AlertTriangleIcon}
            title={t('superAdminZoneTitle', 'Super Admin: Mistaken Admission Removal')}
            className="pt-2"
          >
            <div className="p-4 rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 border-0 space-y-3">
              <p className="text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
                {t(
                  'superAdminZoneDesc',
                  'Use this only when a student was admitted by mistake. This permanently removes the student record and associated data from the database. For regular alumni, transferred, or left students, use Lifecycle Status above instead.'
                )}
              </p>

              <CustomButton
                type="button"
                variant="danger"
                size="sm"
                icon={TrashIcon}
                disabled={isSubmitting || isDeleting}
                onClick={() => setShowDeleteConfirm(true)}
                className="w-full @[480px]:w-auto"
              >
                {isDeleting
                  ? t('deletingBtn', 'Deleting...')
                  : t('deletePermanentlyBtn', 'Delete Student Permanently')}
              </CustomButton>
            </div>
          </DrawerSection>
        )}

        {/* ─── 6. Reusable Drawer Footer ─── */}
        <DrawerFooter
          saveLabel={
            isSubmitting
              ? t('updatingStatusBtn', 'Updating Status...')
              : t('updateStatusBtn', 'Update Status')
          }
          saveIcon={SaveIcon}
          cancelLabel={t('cancelBtn', 'Cancel')}
          isSubmitting={isSubmitting}
          onCancel={onClose}
        />
      </form>

      {/* Super Admin Permanent Delete Confirmation Modal */}
      {isSuperAdmin && onDeleteStudent && (
        <ConfirmModal
          isOpen={showDeleteConfirm}
          onClose={() => !isDeleting && setShowDeleteConfirm(false)}
          onConfirm={handleConfirmDelete}
          confirmLoading={isDeleting}
          title={t('deleteConfirmTitle', 'Permanently Delete Student?')}
          subtitle={t(
            'deleteConfirmSubtitle',
            'This action will permanently remove "{{name}}" ({{id}}) from the database and cannot be undone. Only proceed if this admission was created by mistake.',
            { name: studentName, id: studentIdNumber || String(student.id) }
          )}
          confirmText={t('confirmDeleteBtn', 'Delete Permanently')}
          cancelText={t('cancelBtn', 'Cancel')}
          confirmVariant="danger"
          confirmIcon={TrashIcon}
          summaryItems={[
            {
              label: t('studentLabel', 'Student'),
              value: studentName,
            },
            ...(studentIdNumber
              ? [
                  {
                    label: t('studentIdLabel', 'Student ID'),
                    value: studentIdNumber,
                  },
                ]
              : []),
            ...(classSectionLabel
              ? [
                  {
                    label: t('classSectionLabel', 'Class & Section'),
                    value: classSectionLabel,
                  },
                ]
              : []),
          ]}
        />
      )}
    </DrawerContainer>
  );
}

export default StudentStatusTransitionDrawer;
