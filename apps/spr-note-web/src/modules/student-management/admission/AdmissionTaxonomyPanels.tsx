import React from 'react';
import CompactTaxonomyManager from '@/components/common/CompactTaxonomyManager';
import { ChecklistIcon, SessionsIcon } from '@/components/ui/Icons';
import {
  classAdmissionRequirementsStore,
  documentTypesStore,
  INDIVIDUAL_DOCUMENT_FORMAT_OPTIONS,
  resolveAllowedFormatsConfig,
} from '@/utils/localStore';
import { useStudentAdmissionTranslation } from './locales';

export interface AdmissionTaxonomyProps {
  activeTenantId?: string | null;
  availableClassOptions?: Array<{ value: string; label: string }>;
  classesList?: any[];
  availableDocTitles?: Array<{ value: string; label: string }>;
}

export const documentTypesSectionConfig = {
  id: 'document-types',
  group: 'Admissions & Recruitment',
  title: 'Document Titles',
  description:
    'Manage pre-configured document titles, sanads, certificates, and identity credentials for staff and students',
  icon: SessionsIcon,
};

export const admissionDocRequirementsSectionConfig = {
  id: 'admission-doc-requirements',
  group: 'Admissions & Recruitment',
  title: 'Admission Requirements',
  description:
    'Configure mandatory admission document requirements by class level (e.g. Play-5th, Hifz, 6th-10th, Dawra-e Hadith)',
  icon: ChecklistIcon,
};

/**
 * Pre-configured Document Titles, Sanads, and Credentials Taxonomy Panel
 */
export const DocumentTypesPanel: React.FC<AdmissionTaxonomyProps> = ({ activeTenantId }) => {
  const { t } = useStudentAdmissionTranslation();

  return (
    <CompactTaxonomyManager
      title={t('policies.docTitlesTitle', 'Document Titles & Credentials')}
      description={t(
        'policies.docTitlesDesc',
        'Manage pre-configured document titles, sanads, academic certificates, and identity credentials across Staff Onboarding and Student Admissions.'
      )}
      fetchItems={async () => documentTypesStore.getTypes(activeTenantId || undefined)}
      createItem={async (payload: any) =>
        documentTypesStore.addType(activeTenantId || undefined, payload)
      }
      updateItem={async (id: any, payload: any) =>
        documentTypesStore.updateType(activeTenantId || undefined, id, payload)
      }
      deleteItem={async (id: any) =>
        documentTypesStore.deleteType(activeTenantId || undefined, id)
      }
      itemTypeName={t('policies.docTypeItemName', 'Document Type')}
      hideStatus={true}
      icon={SessionsIcon}
      extraFields={[
        {
          name: 'allowed_formats',
          label: t('policies.allowedFormatsLabel', 'Allowed File Formats'),
          type: 'multiselect',
          multiple: true,
          options: INDIVIDUAL_DOCUMENT_FORMAT_OPTIONS,
          defaultValue: ['PDF', 'JPG', 'PNG'],
          tableHeader: t('policies.allowedFormatsHeader', 'Allowed Formats'),
          renderBadge: (val: any) => {
            const config = resolveAllowedFormatsConfig(val);
            const tags: string[] =
              Array.isArray(config?.tags) && config.tags.length > 0
                ? config.tags
                : Array.isArray(val)
                  ? val
                  : ['PDF', 'JPG', 'PNG'];
            return (
              <div className="flex flex-wrap gap-1">
                {tags.map((fmt: string) => (
                  <span
                    key={fmt}
                    className="px-2 py-0.5 rounded-lg font-mono text-[10px] font-bold theme-bg-app theme-text-secondary border-0"
                  >
                    {fmt}
                  </span>
                ))}
              </div>
            );
          },
        },
      ]}
    />
  );
};

/**
 * Class-Level Mandatory Admission Document Requirements Taxonomy Panel
 */
export const ClassAdmissionRequirementsPanel: React.FC<AdmissionTaxonomyProps> = ({
  activeTenantId,
  availableClassOptions = [{ value: 'ALL', label: 'All Classes (General / Default)' }],
  classesList = [],
  availableDocTitles = [],
}) => {
  const { t } = useStudentAdmissionTranslation();

  return (
    <CompactTaxonomyManager
      title={t('policies.docReqsTitle', 'Admission Requirements by Class Level')}
      description={t(
        'policies.docReqsDesc',
        'Configure mandatory and optional verification documents required during admission enrollment, filtered by class.'
      )}
      fetchItems={async () =>
        classAdmissionRequirementsStore.getRequirements(activeTenantId || undefined)
      }
      createItem={async (payload: any) =>
        classAdmissionRequirementsStore.addRequirement(activeTenantId || undefined, payload)
      }
      updateItem={async (id: any, payload: any) =>
        classAdmissionRequirementsStore.updateRequirement(activeTenantId || undefined, id, payload)
      }
      deleteItem={async (id: any) =>
        classAdmissionRequirementsStore.deleteRequirement(activeTenantId || undefined, id)
      }
      itemTypeName={t('policies.classRuleItemName', 'Class Requirement Rule')}
      extraFields={[
        {
          name: 'student_class_id',
          label: t('policies.academicClassLabel', 'Academic Class Standard'),
          type: 'select',
          options: availableClassOptions,
          allowAll: true,
          allLabel: t('policies.allClassesGeneral', 'All Classes (General)'),
          allValue: 'ALL',
          defaultValue: 'ALL',
          searchable: false,
          tableHeader: t('policies.targetClassHeader', 'Target Class'),
          renderBadge: (val: any) => {
            if (
              !val ||
              val === 'ALL' ||
              (Array.isArray(val) && (val.length === 0 || val[0] === 'ALL'))
            ) {
              return (
                <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold theme-bg-app border-0 theme-text-secondary">
                  {t('policies.allClassesGeneral', 'All Classes (General)')}
                </span>
              );
            }
            const singleId = Array.isArray(val) ? val[0] : val;
            const matchedClass = classesList.find((c: any) => String(c.id) === String(singleId));
            const label = matchedClass
              ? matchedClass.code
                ? `${matchedClass.name} (${matchedClass.code})`
                : matchedClass.name
              : singleId;
            return (
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold theme-bg-app theme-text-primary border-0">
                {label}
              </span>
            );
          },
        },
        {
          name: 'required_docs',
          label: t('policies.mandatoryDocsLabel', 'Mandatory Required Documents'),
          type: 'multiselect',
          multiple: true,
          options: availableDocTitles,
          defaultValue: ['Birth Registration Certificate (BRN)', 'Guardian National ID (NID)'],
          tableHeader: t('policies.requiredDocsHeader', 'Required Document Checklists'),
          renderBadge: (val: any) => {
            const docs = Array.isArray(val) ? val : [];
            if (docs.length === 0) {
              return <span className="theme-text-secondary text-xs">—</span>;
            }
            return (
              <div className="flex flex-wrap gap-1">
                {docs.map((doc: string, i: number) => (
                  <span
                    key={`${doc}-${i}`}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent border-0"
                  >
                    {doc}
                  </span>
                ))}
              </div>
            );
          },
        },
      ]}
      hideStatus={true}
      icon={ChecklistIcon}
    />
  );
};
