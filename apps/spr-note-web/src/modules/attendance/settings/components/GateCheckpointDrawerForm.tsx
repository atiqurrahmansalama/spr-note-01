import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { GateIcon, PlusIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFormAutoSave } from '@/hooks/useFormAutoSave';
import {
  gateCheckpointsStore,
  type GateCheckpointItem,
} from '@/stores/gateCheckpointsStore';

export interface GateCheckpointDrawerFormProps {
  activeTenantId?: string | null;
  initialGate?: GateCheckpointItem | null;
  onSaved?: () => void;
  onClose: () => void;
}

export const GateCheckpointDrawerForm: React.FC<GateCheckpointDrawerFormProps> = ({
  activeTenantId,
  initialGate = null,
  onSaved,
  onClose,
}) => {
  const { showToast } = useToast() as any;

  const [name, setName] = useState(initialGate?.name || '');
  const [code, setCode] = useState(initialGate?.code || '');
  const [description, setDescription] = useState(initialGate?.description || '');
  const [isActive, setIsActive] = useState(initialGate?.isActive ?? true);
  const [submitting, setSubmitting] = useState(false);

  const draftData = useMemo(
    () => ({ name, code, description, isActive }),
    [name, code, description, isActive]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof draftData) => typeof draftData) => {
      const next = updater(draftData);
      if (next.name !== undefined) setName(next.name);
      if (next.code !== undefined) setCode(next.code);
      if (next.description !== undefined) setDescription(next.description);
      if (next.isActive !== undefined) setIsActive(Boolean(next.isActive));
    },
    [draftData]
  );

  const autoSave = useFormAutoSave({
    formData: draftData,
    setFormData: restoreDraft as any,
    storageKey: `attendance_gate_${activeTenantId || 'default'}_${initialGate?.id || 'new'}`,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Gate / Checkpoint name is required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (initialGate?.id) {
        gateCheckpointsStore.updateCheckpoint(activeTenantId, initialGate.id, {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim(),
          isActive,
        });
        showToast('Gate / Checkpoint updated cleanly.', 'success');
      } else {
        gateCheckpointsStore.addCheckpoint(activeTenantId, {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim(),
        });
        showToast('Gate / Checkpoint saved cleanly.', 'success');
      }
      autoSave.clearDraft();
      onSaved?.();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title="Campus Gate & Checkpoint Details" icon={GateIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomInput
              label="Checkpoint / Gate Name"
              value={name}
              onChange={(val) => setName(String(val ?? ''))}
              placeholder="e.g. Library Gate"
              required
            />
            <CustomInput
              label="Short Code"
              value={code}
              onChange={(val) => setCode(String(val ?? ''))}
              placeholder="e.g. LIB"
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4 items-center">
            <CustomInput
              label="Location / Description"
              value={description}
              onChange={(val) => setDescription(String(val ?? ''))}
              placeholder="West Wing Entrance"
            />
            <div className="pt-4">
              <CustomCheckbox
                label="Active in Entry & Exit Lists"
                checked={isActive}
                onChange={(checked: boolean) => setIsActive(checked)}
              />
            </div>
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={initialGate ? 'Update Checkpoint' : 'Save Checkpoint'}
        isSubmitting={submitting}
        saveIcon={PlusIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
