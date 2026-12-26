import React, { useState, useMemo, useEffect } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomInput from '@/components/ui/custom-input';
import { ClockIcon, UsersIcon, PlusIcon } from '@/components/ui/Icons';
import CustomButton from '@/components/ui/CustomButton';
import { useTenant } from '@/context/TenantContext';
import { fetchWithAuth } from '@/utils/authService';
import { fetchAttendanceDevices } from '@/api/qrAttendance';
import { gateCheckpointsStore } from '@/stores/gateCheckpointsStore';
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
  const { activeTenantId } = useTenant() as any;
  const [visitorName, setVisitorName] = useState<string>(lockedPersonName || '');
  const [barcode, setBarcode] = useState<string>(lockedBarcode || '');
  const [deviceName, setDeviceName] = useState<string>('Main Gate');
  const [remarks, setRemarks] = useState<string>(defaultRemarks || '');
  const [error, setError] = useState<string>('');
  const [checkpoints, setCheckpoints] = useState(() =>
    gateCheckpointsStore.getCheckpoints(activeTenantId)
  );
  const [hardwareDevices, setHardwareDevices] = useState<any[]>([]);
  const [showAddGate, setShowAddGate] = useState<boolean>(false);
  const [newGateName, setNewGateName] = useState<string>('');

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
      { value: 'ENTRY', label: t('directionEntry', 'Check In') },
      { value: 'EXIT', label: t('directionExit', 'Check Out') },
      { value: 'AUTO', label: t('directionAuto', 'Auto Toggle') },
    ],
    [t]
  );

  useEffect(() => {
    setCheckpoints(gateCheckpointsStore.getCheckpoints(activeTenantId));
    fetchAttendanceDevices()
      .then((list) => setHardwareDevices(Array.isArray(list) ? list : []))
      .catch(() => setHardwareDevices([]));

    const onGatesUpdated = () => {
      setCheckpoints(gateCheckpointsStore.getCheckpoints(activeTenantId));
    };
    window.addEventListener('spr_gate_checkpoints_updated', onGatesUpdated);
    return () => window.removeEventListener('spr_gate_checkpoints_updated', onGatesUpdated);
  }, [activeTenantId]);

  const gateOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string; description?: string }>();
    checkpoints
      .filter((cp) => cp.isActive !== false)
      .forEach((cp) => {
        map.set(cp.name.toLowerCase(), {
          value: cp.name,
          label: cp.name,
          description: cp.description || cp.code,
        });
      });
    hardwareDevices.forEach((dev) => {
      if (dev?.is_active === false) return;
      const loc = String(dev?.location || dev?.device_name || '').trim();
      if (loc && !map.has(loc.toLowerCase())) {
        map.set(loc.toLowerCase(), {
          value: loc,
          label: loc,
          description: dev.device_name,
        });
      }
    });
    return Array.from(map.values());
  }, [checkpoints, hardwareDevices]);

  const handleQuickAddGate = () => {
    const trimmed = newGateName.trim();
    if (!trimmed) return;
    const created = gateCheckpointsStore.addCheckpoint(activeTenantId, { name: trimmed });
    setDeviceName(created.name);
    setNewGateName('');
    setShowAddGate(false);
  };

  const [localStudents, setLocalStudents] = useState<any[]>(students || []);
  const [localStaff, setLocalStaff] = useState<any[]>(staffList || []);

  useEffect(() => {
    if (Array.isArray(students) && students.length > 0) setLocalStudents(students);
  }, [students]);

  useEffect(() => {
    if (Array.isArray(staffList) && staffList.length > 0) setLocalStaff(staffList);
  }, [staffList]);

  useEffect(() => {
    if (lockedPersonId) return;
    if (localStudents.length > 0 && localStaff.length > 0) return;
    let active = true;
    const tenantQ =
      activeTenantId && activeTenantId !== 'ALL' ? `&institution=${activeTenantId}` : '';
    (async () => {
      try {
        const [stRes, sfRes] = await Promise.allSettled([
          localStudents.length === 0
            ? fetchWithAuth(`/api/v1/students/?all=true&page_size=500${tenantQ}`)
            : Promise.resolve(null),
          localStaff.length === 0
            ? fetchWithAuth(`/api/v1/staff/?page_size=500${tenantQ}`)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        if (stRes.status === 'fulfilled' && stRes.value && stRes.value.ok) {
          const d = await stRes.value.json();
          setLocalStudents(Array.isArray(d) ? d : d?.results || []);
        }
        if (sfRes.status === 'fulfilled' && sfRes.value && sfRes.value.ok) {
          const d = await sfRes.value.json();
          setLocalStaff(Array.isArray(d) ? d : d?.results || []);
        }
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [lockedPersonId, activeTenantId, localStudents.length, localStaff.length]);

  const studentOptions = useMemo(
    () =>
      (localStudents || []).map((st) => {
        const fullName =
          st.name_en ||
          st.name ||
          st.bangla_name ||
          st.student_name ||
          st.uniq_id ||
          'Student';
        const classLabel = st.student_class_name || st.class_name || st.student_class?.name || '';
        const rollPart = st.roll_number ? `Roll #${st.roll_number}` : '';
        const idPart = st.uniq_id || st.student_id_card_number || '';
        return {
          value: String(st.id),
          label: rollPart ? `${fullName} (${rollPart})` : fullName,
          description: [classLabel, idPart].filter(Boolean).join(' • '),
        };
      }),
    [localStudents]
  );

  const staffOptions = useMemo(
    () =>
      (localStaff || []).map((sf) => {
        const fullName =
          sf.user_name || sf.full_name || sf.name_en || sf.employee_id || 'Staff Member';
        return {
          value: String(sf.id),
          label: fullName,
          description: [sf.employee_id, sf.designation].filter(Boolean).join(' • '),
        };
      }),
    [localStaff]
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
              placeholder="Search student by name, roll, or ID..."
              onChange={(val: string) => {
                setStudentId(String(val || ''));
                setError('');
              }}
              showDescription={true}
              searchable={false}
            />
          ) : personType === 'STAFF' ? (
            <CustomSelect
              label={t('fieldSelectStaff', 'Select Staff Member')}
              value={staffId}
              options={staffOptions}
              placeholder="Search staff by name, employee ID, or role..."
              onChange={(val: string) => {
                setStaffId(String(val || ''));
                setError('');
              }}
              showDescription={true}
              searchable={false}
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
            onManage={() => setShowAddGate((prev) => !prev)}
            manageLabel={showAddGate ? 'Close' : '+ Add Gate'}
            allowCustom={true}
            searchable={false}
          />

          {showAddGate && (
            <div className="p-3 rounded-2xl theme-bg-app border-0 flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <CustomInput
                  label="New Gate / Checkpoint Name"
                  value={newGateName}
                  onChange={(val) => setNewGateName(String(val ?? ''))}
                  placeholder="e.g. Library Gate"
                  size="sm"
                  fullWidth
                />
              </div>
              <CustomButton
                type="button"
                size="sm"
                variant="primary"
                icon={PlusIcon}
                disabled={!newGateName.trim()}
                onClick={handleQuickAddGate}
              >
                Add
              </CustomButton>
            </div>
          )}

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
