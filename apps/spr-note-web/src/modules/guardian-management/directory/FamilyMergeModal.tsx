import React, { useMemo, useState } from 'react';
import Modal from '@/components/ui/Modal';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import CustomButton from '@/components/ui/CustomButton';
import { ArrowsRightLeftIcon } from '@/components/ui/Icons';
import { mergeGuardianFamilies } from '@/api/guardians';
import { useToast } from '@/context/ToastContext';
import { useGuardianTranslation } from '../locales';
import type { GuardianRecord } from '../types';

export interface FamilyMergeModalProps {
  isOpen: boolean;
  guardians: GuardianRecord[];
  onClose: () => void;
  onMerged: () => void;
}

/**
 * Consolidates duplicate guardian profiles under one primary family account
 * while seamlessly transferring linked students and communication logs.
 */
export const FamilyMergeModal: React.FC<FamilyMergeModalProps> = ({
  isOpen,
  guardians,
  onClose,
  onMerged,
}) => {
  const { t } = useGuardianTranslation();
  const { showToast } = useToast();
  const [primaryId, setPrimaryId] = useState<string>('');
  const [duplicateIds, setDuplicateIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const guardianOptions = useMemo(
    () =>
      guardians.map((g) => ({
        value: String(g.id),
        label: `${g.name_en || g.name_bn || 'Guardian'} (${g.phone_number || g.guardian_code}) · ${g.wards_count} wards`,
      })),
    [guardians]
  );

  const duplicateCandidates = useMemo(
    () => guardians.filter((g) => String(g.id) !== String(primaryId)),
    [guardians, primaryId]
  );

  const toggleDuplicate = (id: number) => {
    setDuplicateIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryId || duplicateIds.length === 0) {
      showToast('Select a primary guardian and at least one duplicate profile.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await mergeGuardianFamilies(primaryId, duplicateIds);
      showToast(
        `Merged ${res.merged_profiles} profiles and consolidated ${res.moved_wards} student links.`,
        'success'
      );
      setDuplicateIds([]);
      setPrimaryId('');
      onMerged();
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Failed to merge duplicate guardians.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('familyMergeTitle', 'Merge Duplicate Guardian Families')} size="lg">
      <form onSubmit={handleSubmit} className="@container space-y-5">
        <p className="text-xs theme-text-secondary leading-relaxed">
          {t('familyMergeSubtitle', 'Consolidate duplicate guardian profiles into one primary family account without losing ward records.')}
        </p>

        <CustomSelect
          label={t('primaryGuardianLabel', 'Primary Guardian Account (Keep)')}
          options={guardianOptions}
          value={primaryId}
          onChange={(val: string) => {
            setPrimaryId(val);
            setDuplicateIds((prev) => prev.filter((id) => String(id) !== String(val)));
          }}
          searchable={false}
          required
        />

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('duplicateGuardiansLabel', 'Duplicate Profiles (Merge & Archive)')}
          </label>
          <div className="max-h-56 overflow-y-auto space-y-1.5 p-2 rounded-2xl theme-bg-app border-0">
            {duplicateCandidates.length === 0 ? (
              <p className="text-xs theme-text-secondary p-3 text-center">No duplicate profiles available.</p>
            ) : (
              duplicateCandidates.map((g) => {
                const checked = duplicateIds.includes(g.id);
                return (
                  <div
                    key={g.id}
                    onClick={() => toggleDuplicate(g.id)}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl cursor-pointer transition-colors ${
                      checked ? 'theme-bg-accent-soft' : 'theme-bg-surface hover:theme-bg-elevated/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CustomCheckbox checked={checked} onChange={() => toggleDuplicate(g.id)} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold theme-text-primary truncate">{g.name_en || g.name_bn}</p>
                        <p className="text-[11px] theme-text-secondary font-mono truncate">
                          {g.phone_number} {g.email ? `· ${g.email}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold theme-bg-sub theme-text-secondary shrink-0">
                      {g.wards_count} wards
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <CustomButton type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('cancel', 'Cancel')}
          </CustomButton>
          <CustomButton
            type="submit"
            variant="primary"
            size="sm"
            icon={ArrowsRightLeftIcon}
            isLoading={submitting}
            disabled={!primaryId || duplicateIds.length === 0}
          >
            {t('mergeNow', 'Merge Families')}
          </CustomButton>
        </div>
      </form>
    </Modal>
  );
};
