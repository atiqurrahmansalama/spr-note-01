import React, { useState, useMemo } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import { ClockIcon, UsersIcon } from '@/components/ui/Icons';
import type { GateDirection, GatePersonType, ManualGatePunchPayload } from '../types';

export interface ManualGatePunchDrawerProps {
  defaultPersonType?: GatePersonType;
  lockedPersonId?: string | number | null;
  lockedPersonName?: string;
  lockedBarcode?: string;
  defaultRemarks?: string;
  students?: any[];
  staffList?: any[];
  submitting: boolean;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  onSubmit: (payload: ManualGatePunchPayload) => Promise<boolean>;
  onCancel: () => void;
}

export default function ManualGatePunchDrawer({
  defaultPersonType = 'ALL',
  lockedPersonId = null,
  lockedPersonName = '',
  lockedBarcode = '',
  defaultRemarks = '',
  students = [],
  staffList = [],
  submitting,
  t,
  onSubmit,
  onCancel,
}: ManualGatePunchDrawerProps): React.JSX.Element {
  const initialType: 'STUDENT' | 'STAFF' | 'VISITOR' =
    defaultPersonType === 'STAFF'
      ? 'STAFF'
      : defaultPersonType === 'VISITOR'
      ? 'VISITOR'
      : 'STUDENT';

  const [personType, setPersonType] = useState<'STUDENT' | 'STAFF' | 'VISITOR'>(initialType);
  const [direction, setDirection] = useState<GateDirection>('ENTRY');
  const [studentId, setStudentId] = useState<string>(
    initialType === 'STUDENT' && lockedPersonId ? String(lockedPersonId) : ''
  );
  const [staffId, setStaffId] = useState<string>(
    initialType === 'STAFF' && lockedPersonId ? String(lockedPersonId) : ''
  );
  const [visitorName, setVisitorName] = useState<string>(lockedPersonName || '');
  const [barcode, setBarcode] = useState<string>(lockedBarcode || '');
  const [deviceName, setDeviceName] = useState<string>('Main Gate');
  const [remarks, setRemarks] = useState<string>(defaultRemarks || '');
  const [error, setError] = useState<string>('');

  const personTypeOptions = useMemo(
    () => [
      { value: 'STUDENT', label: t('typeStudent', 'Students') },
      { value: 'STAFF', label: t('typeStaff', 'Staff & Teachers') },
      { value: 'VISITOR', label: t('typeVisitor', 'Visitors / Pass') },
    ],
    [t]
  );

  const directionOptions = useMemo(
    () => [
      { value: 'ENTRY', label: t('directionEntry', 'Check In (Entry)') },
      { value: 'EXIT', label: t('directionExit', 'Check Out (Exit)') },
      { value: 'AUTO', label: t('directionAuto', 'Auto Toggle') },
    ],
    [t]
  );

  const gateOptions = useMemo(
    () => [
      { value: 'Main Gate', label: t('gateMain', 'Main Gate') },
      { value: 'Hostel Gate', label: t('gateHostel', 'Hostel Gate') },
      { value: 'Admin Reception', label: t('gateAdmin', 'Admin Reception') },
      { value: 'North / Side Gate', label: t('gateSide', 'North / Side Gate') },
    ],
    [t]
  );

  const studentOptions = useMemo(
    () =>
      (students || []).map((st) => ({
        value: String(st.id),
        label: `${st.roll_number ? `#${st.roll_number} — ` : ''}${st.name_en || st.name || 'Student'}${
          st.student_class_name ? ` (${st.student_class_name})` : ''
        }`,
      })),
    [students]
  );

  const staffOptions = useMemo(
    () =>
      (staffList || []).map((sf) => ({
        value: String(sf.id),
        label: `${sf.user_name || sf.name_en || sf.employee_id || 'Staff'}${
          sf.designation ? ` — ${sf.designation}` : ''
        }`,
      })),
    [staffList]
  );

  const handleFormSubmit = async (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();

    if (!lockedPersonId) {
      if (personType === 'STUDENT' && !studentId) {
        setError(t('toastSelectPerson', 'Please select a person or enter a visitor name.'));
        return;
      }
      if (personType === 'STAFF' && !staffId) {
        setError(t('toastSelectPerson', 'Please select a person or enter a visitor name.'));
        return;
      }
      if (personType === 'VISITOR' && !visitorName.trim() && !barcode.trim()) {
        setError(t('toastSelectPerson', 'Please select a person or enter a visitor name.'));
        return;
      }
    }

    const ok = await onSubmit({
      personType,
      studentId: personType === 'STUDENT' ? (lockedPersonId ? String(lockedPersonId) : studentId) : undefined,
      staffId: personType === 'STAFF' ? (lockedPersonId ? String(lockedPersonId) : staffId) : undefined,
      personName: lockedPersonName || visitorName.trim(),
      barcode: barcode.trim(),
      direction,
      deviceName,
      remarks: remarks.trim(),
    });
    if (ok) {
      onCancel();
    }
  };

  return (
    <DrawerContainer padding="none" spacing="normal">
      <form onSubmit={handleFormSubmit} className="@container space-y-6 pt-1 text-start">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold border-0">
            {error}
          </div>
        )}

        <DrawerSection
          title={t('drawerTitle', 'Record Campus Entry / Exit')}
          icon={UsersIcon}
          variant="streamlined"
        >
          <div className="grid grid-cols-2 gap-3">
            <CustomSelect
              label={t('fieldPersonType', 'Person Type')}
              value={personType}
              options={personTypeOptions}
              onChange={(val: string) => {
                setPersonType((val as any) || 'STUDENT');
                setError('');
              }}
              disabled={Boolean(lockedPersonId)}
              searchable={false}
            />

            <CustomSelect
              label={t('fieldDirection', 'Direction')}
              value={direction}
              options={directionOptions}
              onChange={(val: string) => setDirection((val as GateDirection) || 'ENTRY')}
              searchable={false}
            />
          </div>

          {lockedPersonId ? (
            <CustomInput
              label={t('colMember', 'Member / Visitor')}
              value={lockedPersonName || String(lockedPersonId)}
              disabled={true}
              fullWidth
            />
          ) : personType === 'STUDENT' ? (
            <CustomSelect
              label={t('fieldSelectStudent', 'Select Student')}
              value={studentId}
              options={studentOptions}
              onChange={(val: string) => {
                setStudentId(String(val || ''));
                setError('');
              }}
              searchable={true}
            />
          ) : personType === 'STAFF' ? (
            <CustomSelect
              label={t('fieldSelectStaff', 'Select Staff Member')}
              value={staffId}
              options={staffOptions}
              onChange={(val: string) => {
                setStaffId(String(val || ''));
                setError('');
              }}
              searchable={true}
            />
          ) : (
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-3">
              <CustomInput
                label={t('fieldVisitorName', 'Visitor / Pass Holder Name')}
                value={visitorName}
                onChange={(val) => {
                  setVisitorName(String(val ?? ''));
                  setError('');
                }}
                placeholder={t('fieldVisitorPlaceholder', 'Enter visitor or pass holder full name')}
                required
                fullWidth
              />
              <CustomInput
                label={t('fieldBarcodeOptional', 'ID Card / Pass Code (Optional)')}
                value={barcode}
                onChange={(val) => setBarcode(String(val ?? ''))}
                fullWidth
              />
            </div>
          )}
        </DrawerSection>

        <DrawerSection
          title={t('colGateDevice', 'Gate / Device')}
          icon={ClockIcon}
          variant="streamlined"
        >
          <CustomSelect
            label={t('fieldGateDevice', 'Gate / Checkpoint')}
            value={deviceName}
            options={gateOptions}
            onChange={(val: string) => setDeviceName(String(val || 'Main Gate'))}
            searchable={false}
          />

          <CustomInput
            type="textarea"
            label={t('fieldRemarks', 'Purpose / Remarks')}
            value={remarks}
            onChange={(val) => setRemarks(String(val ?? ''))}
            placeholder={t(
              'fieldRemarksPlaceholder',
              'e.g., Late arrival, guardian visit, approved gate pass...'
            )}
            rows={2}
            fullWidth
          />
        </DrawerSection>

        <DrawerFooter
          onCancel={onCancel}
          isSubmitting={submitting}
          saveLabel={
            submitting
              ? t('submittingBtn', 'Recording...')
              : t('submitPunchBtn', 'Record Movement')
          }
          onSubmit={true}
        />
      </form>
    </DrawerContainer>
  );
}
