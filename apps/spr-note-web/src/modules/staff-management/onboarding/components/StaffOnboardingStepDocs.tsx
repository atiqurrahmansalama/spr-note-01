import React, { useEffect, useMemo } from 'react';
import MultiDocumentManager from '@/components/ui/MultiDocumentManager';
import { useStaffTranslation } from '../../locales';
import { ensureMandatoryStaffDocuments } from '../utils/candidateIdentity';
import type { StaffOnboardingPayload } from '../../types';

interface StaffOnboardingStepDocsProps {
  formData: StaffOnboardingPayload;
  onChange: (field: keyof StaffOnboardingPayload, val: any) => void;
}

/**
 * Unified CV & Verified Credentials Vault composed inside Final Step (Vault & Review).
 * Keeps mandatory Resume / Bio-Data (CV) inside MultiDocumentManager without subtitles or inner bg wrappers.
 */
export const StaffOnboardingStepDocs: React.FC<StaffOnboardingStepDocsProps> = ({
  formData,
  onChange,
}) => {
  const { t } = useStaffTranslation();

  const normalizedDocs = useMemo(
    () =>
      ensureMandatoryStaffDocuments(
        formData.documents || [],
        formData.cv_url || '',
        formData.cv_name || '',
        formData.cv_size || ''
      ),
    [formData.documents, formData.cv_url, formData.cv_name, formData.cv_size]
  );

  useEffect(() => {
    const raw = formData.documents || [];
    const hasMandatory = raw.some(
      (d) => d?.id === 'staff_doc_req_cv' || d?.is_required
    );
    if (!hasMandatory) {
      onChange('documents', normalizedDocs);
    }
  }, [formData.documents, normalizedDocs, onChange]);

  return (
    <div
      data-field-id="documents_vault"
      className="theme-bg-surface rounded-3xl p-5 @[560px]:p-6 shadow-xs border-0 animate-fade-in"
    >
      <MultiDocumentManager
        title={t('docsSectionTitle', 'Documents & Credentials Vault')}
        addButtonLabel={t('addDocumentBtn', '+ Add Document')}
        itemLabelPrefix={t('documentItemPrefix', 'DOCUMENT')}
        emptyTitle={t('docsEmptyTitle', 'No documents attached yet')}
        emptyDesc={t(
          'docsEmptyDesc',
          'Click "Add Document" to attach your CV, sanads, or academic certificates.'
        )}
        documentTitleLabel={t('documentTitleLabel', 'Document Title')}
        documentTitlePlaceholder={t(
          'documentTitlePlaceholder',
          'e.g. Academic Certificate, National ID, Experience Letter'
        )}
        mandatoryLabel={t('mandatoryBadge', 'Mandatory')}
        removeLabel={t('common.remove', 'Remove')}
        documents={normalizedDocs}
        onChange={(docs: any) => onChange('documents', docs)}
      />
    </div>
  );
};
