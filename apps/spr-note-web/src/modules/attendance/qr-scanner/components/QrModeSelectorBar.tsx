import React from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import type { QrDirection, QrScanMode } from '@/api/qrAttendance';
import {
  QrCodeIcon,
  MatrixIcon,
  BuildingIcon,
  DutyIcon,
  ChecklistIcon,
} from '@/components/ui/Icons';

export interface QrModeSelectorBarProps {
  mode: QrScanMode;
  onModeChange: (next: QrScanMode) => void;
  direction: QrDirection;
  onDirectionChange: (next: QrDirection) => void;
  selectedSlotId: string;
  onSlotChange: (next: string) => void;
  selectedHeadcountId: string;
  onHeadcountChange: (next: string) => void;
  periodSlots: Array<{ id: string | number; label: string }>;
  sessionSlots: Array<{ id: string | number; label: string }>;
  headcountSessions: Array<{ id: string | number; label: string }>;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
}

export const QrModeSelectorBar: React.FC<QrModeSelectorBarProps> = ({
  mode,
  onModeChange,
  direction,
  onDirectionChange,
  selectedSlotId,
  onSlotChange,
  selectedHeadcountId,
  onHeadcountChange,
  periodSlots,
  sessionSlots,
  headcountSessions,
  t,
}) => {
  const modes: Array<{
    code: QrScanMode;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { code: 'GATE', label: t('modeGate', 'Campus Gate'), Icon: BuildingIcon },
    { code: 'CLASS', label: t('modeClass', 'Class Register'), Icon: MatrixIcon },
    { code: 'RESIDENTIAL', label: t('modeResidential', 'Residential Roll Call'), Icon: QrCodeIcon },
    { code: 'STAFF', label: t('modeStaff', 'Staff Daily'), Icon: DutyIcon },
    { code: 'HEADCOUNT', label: t('modeHeadcount', 'Ad-Hoc Headcount'), Icon: ChecklistIcon },
  ];

  const activeSlots =
    mode === 'CLASS' ? periodSlots : mode === 'RESIDENTIAL' ? sessionSlots : [];

  return (
    <div className="@container rounded-3xl theme-bg-surface border-0 shadow-xs p-4 space-y-4">
      <div className="flex flex-wrap gap-2">
        {modes.map(({ code, label, Icon }) => {
          const isActive = mode === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => onModeChange(code)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold border-0 cursor-pointer transition-all duration-150 ${
                isActive
                  ? 'theme-bg-accent theme-accent-text shadow-xs'
                  : 'theme-bg-app theme-text-secondary hover:theme-bg-elevated/40 hover:theme-text-primary'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {(mode === 'GATE' || mode === 'STAFF' || mode === 'CLASS' || mode === 'RESIDENTIAL' || mode === 'HEADCOUNT') && (
        <div className="grid grid-cols-1 @[520px]:grid-cols-2 gap-3">
          {(mode === 'GATE' || mode === 'STAFF') && (
            <CustomSelect
              label={t('directionAuto', 'Entry / Exit Direction')}
              value={direction}
              onChange={(val) => onDirectionChange((val || 'AUTO') as QrDirection)}
              options={[
                { value: 'AUTO', label: t('directionAuto', 'Auto Toggle (In/Out)') },
                { value: 'ENTRY', label: t('directionEntry', 'Entry / In Only') },
                { value: 'EXIT', label: t('directionExit', 'Exit / Out Only') },
              ]}
              size="sm"
            />
          )}

          {(mode === 'CLASS' || mode === 'RESIDENTIAL') && (
            <CustomSelect
              label={t('slotSelectLabel', 'Target Period / Session')}
              value={selectedSlotId}
              onChange={(val) => onSlotChange(String(val || 'ALL'))}
              options={[
                { value: 'ALL', label: t('allGeneralSlot', 'Daily General') },
                ...activeSlots.map((slot) => ({
                  value: String(slot.id),
                  label: slot.label,
                })),
              ]}
              size="sm"
            />
          )}

          {mode === 'HEADCOUNT' && (
            <CustomSelect
              label={t('headcountSelectLabel', 'Headcount Session')}
              value={selectedHeadcountId}
              onChange={(val) => onHeadcountChange(String(val || ''))}
              options={headcountSessions.map((s) => ({
                value: String(s.id),
                label: s.label,
              }))}
              placeholder={t('headcountSelectLabel', 'Headcount Session')}
              size="sm"
            />
          )}
        </div>
      )}
    </div>
  );
};
