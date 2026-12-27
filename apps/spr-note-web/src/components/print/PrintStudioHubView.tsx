import React, { useState, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import UniversalPrintStudio from './UniversalPrintStudio';
import { useTranslation } from '../../i18n';
import type { TemplatePlaceholderKey } from './docxTemplateEngine';
import {
  DAILY_PROGRESS_SCOPE_ID,
  DAILY_PROGRESS_DOCLAB_KEYS,
} from '../../modules/learning/daily-classroom/progress-management';
import {
  SUBJECT_ROUTINE_SCOPE_ID,
  SUBJECT_ROUTINE_DOCLAB_KEYS,
} from '../../modules/examinations/exam-schedules/subject-routine';
import {
  getRegisteredDocLabScope,
  readDocLabScopeSessionData,
} from './docLabRegistry';
import { registerFinanceDocLabScopes } from '../../modules/finance/docLabSchemas';
import { registerGuardianDocLabScopes } from '../../modules/guardian-management/docLabSchemas';
import { registerAdmissionDocLabScopes } from '../../modules/student-management/admission/docLabSchemas';

registerFinanceDocLabScopes();
registerGuardianDocLabScopes();
registerAdmissionDocLabScopes();

export type PrintStudioTab = 'canvas' | 'templates' | 'history' | 'settings';

export interface PrintStudioProps {
  initialTab?: PrintStudioTab;
  className?: string;
}

/**
 * Enterprise DocLab Studio Hub View
 * 
 * Directly mounts and orchestrates the Universal DocLab Studio,
 * powered by PaginatedDocumentEditor, LayoutDocumentRenderer, and UniversalPrintEngine.
 */
export default function PrintStudioHubView({
  className = '',
}: PrintStudioProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const scopeParam = searchParams.get('scope') || 'general_document';
  const returnUrlParam = searchParams.get('returnUrl');

  const { t } = useTranslation('navigation');
  const [isOpen, setIsOpen] = useState(true);

  const isDailyProgressScope = scopeParam === DAILY_PROGRESS_SCOPE_ID;
  const isSubjectRoutineScope = scopeParam === SUBJECT_ROUTINE_SCOPE_ID;
  const dynamicScope = useMemo(() => getRegisteredDocLabScope(scopeParam), [scopeParam]);

  // Standard SPR Note Placeholder Taxonomy for Docx Templates & Custom Sheets
  const standardPlaceholderKeys: TemplatePlaceholderKey[] = useMemo(
    () => [
      { key: 'student_name', label: 'Student Full Name', category: 'student', example: 'Abdullah Al Mamun' },
      { key: 'roll_number', label: 'Roll Number', category: 'student', example: '01' },
      { key: 'admission_no', label: 'Admission Number', category: 'student', example: 'ADM-2026-089' },
      { key: 'guardian_name', label: 'Father / Guardian Name', category: 'student', example: 'Mohammad Ali' },
      { key: 'guardian_phone', label: 'Guardian Contact', category: 'student', example: '+880 1712-345678' },
      { key: 'class_name', label: 'Class / Grade', category: 'academic', example: 'Hifzul Quran' },
      { key: 'section_name', label: 'Section / Branch', category: 'academic', example: 'Section A (Morning)' },
      { key: 'department_name', label: 'Department', category: 'academic', example: 'Tahfiz & Qiraat' },
      { key: 'academic_session', label: 'Academic Session', category: 'academic', example: '2025 - 2026' },
      { key: 'institution_name', label: 'Institution Name', category: 'general', example: 'Jamia Islamia Markaz' },
      { key: 'campus_address', label: 'Campus Address', category: 'general', example: 'Dhaka, Bangladesh' },
      { key: 'issue_date', label: 'Document Issue Date', category: 'general', example: new Date().toLocaleDateString() },
      { key: 'total_marks', label: 'Total Marks', category: 'exam', example: '100' },
      { key: 'obtained_marks', label: 'Obtained Marks', category: 'exam', example: '95' },
      { key: 'grade', label: 'Final Grade', category: 'exam', example: 'A+ (Mumtaz)' },
    ],
    []
  );

  // Check if tenant-scoped session storage has data forwarded from user-picked modal
  const forwardedScopeData = useMemo(() => {
    return readDocLabScopeSessionData(scopeParam);
  }, [scopeParam]);

  // Strictly user-picked data: blank if not selected by user
  const activeData = useMemo(() => {
    return forwardedScopeData || [];
  }, [forwardedScopeData]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    if (returnUrlParam) {
      navigate(returnUrlParam);
    } else {
      navigate(-1);
    }
  }, [navigate, returnUrlParam]);

  const studioTitle = dynamicScope?.name
    ? `${dynamicScope.name} Studio`
    : isDailyProgressScope
    ? 'Daily Progress & Hifz Report Studio'
    : isSubjectRoutineScope
    ? 'Examination Subject Routine Studio'
    : 'Universal Print & Document Studio';

  const studioSubtitle = dynamicScope?.description
    ? dynamicScope.description
    : isDailyProgressScope
    ? 'Design, Upload, and Customize Daily Progress Document Templates'
    : isSubjectRoutineScope
    ? 'Design, Upload, and Customize Examination Routine Document Templates'
    : 'Universal Document, Template & Report Publishing Studio';

  const activePlaceholderKeys = dynamicScope?.tokens?.length
    ? (dynamicScope.tokens as TemplatePlaceholderKey[])
    : isDailyProgressScope
    ? DAILY_PROGRESS_DOCLAB_KEYS
    : isSubjectRoutineScope
    ? SUBJECT_ROUTINE_DOCLAB_KEYS
    : standardPlaceholderKeys;

  const templateIdParam = searchParams.get('templateId') || searchParams.get('template') || null;

  return (
    <div className={`w-full min-h-screen ${className}`}>
      <UniversalPrintStudio
        isOpen={isOpen}
        onClose={handleClose}
        title={studioTitle}
        subtitle={studioSubtitle}
        columns={[]}
        data={activeData}
        metaItems={[]}
        templates={[]}
        placeholderKeys={activePlaceholderKeys}
        showSectionsAndBars={true}
        showSectionsBar={true}
        showDisplayBars={true}
        showDataDisplay={true}
        showColumns={false}
        showRows={false}
        showHeaderSection={true}
        showWatermarkSection={true}
        showSignaturesSection={true}
        scopeId={scopeParam}
        scopeName={
          dynamicScope?.name ||
          (isDailyProgressScope
            ? 'Daily Progress & Hifz Report'
            : isSubjectRoutineScope
            ? 'Examination Subject Routine'
            : 'General Document')
        }
        scopeDescription={
          dynamicScope?.description ||
          (isDailyProgressScope
            ? 'Daily attendance, memorization progress, and revision report templates.'
            : isSubjectRoutineScope
            ? 'Exam schedule, routine, and session timetable templates.'
            : 'Universal document templates and print layouts.')
        }
        activeTemplateId={templateIdParam || undefined}
        showPrint={true}
        showPDF={true}
        showWord={true}
        showExcel={true}
        showTxt={true}
        showImages={true}
      />
    </div>
  );
}

