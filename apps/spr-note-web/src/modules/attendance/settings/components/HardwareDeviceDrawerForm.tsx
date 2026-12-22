import React, { useState, useMemo, useCallback } from 'react';
import { DrawerContainer, DrawerSection, DrawerFooter } from '@/components/layout';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import { ServerStackIcon, PlusIcon } from '@/components/ui/Icons';
import { useToast } from '@/context/ToastContext';
import { useFormAutoSave } from '@/hooks/useFormAutoSave';
import {
  createAttendanceDevice,
  updateAttendanceDevice,
  type BiometricDevicePayload,
} from '@/api/qrAttendance';
import {
  gateCheckpointsStore,
  type DeviceTargetScope,
  type GateCheckpointItem,
} from '@/stores/gateCheckpointsStore';

export const HARDWARE_DEVICE_TYPE_OPTIONS: Array<{
  value: BiometricDevicePayload['device_type'];
  label: string;
}> = [
  { value: 'QR_KIOSK', label: 'QR Kiosk Terminal' },
  { value: 'USB_HID_SCANNER', label: 'USB HID / Bluetooth Scanner' },
  { value: 'RFID_GATE', label: 'RFID / Turnstile Gate' },
  { value: 'ZKTECO', label: 'ZKTeco Push / ADMS' },
  { value: 'HIKVISION', label: 'Hikvision Face / Access' },
  { value: 'ANVIZ', label: 'Anviz Terminal' },
  { value: 'GENERIC_REST', label: 'Generic REST Gateway' },
];

export const HARDWARE_MODULE_SCOPES: Array<{ id: DeviceTargetScope; label: string }> = [
  { id: 'ENTRY_EXIT', label: 'Entry & Exit' },
  { id: 'CLASS_ATTENDANCE', label: 'Class Attendance' },
  { id: 'RESIDENTIAL', label: 'Residential Attendance' },
  { id: 'HEADCOUNT', label: 'Ad-hoc Headcount' },
  { id: 'STAFF_ATTENDANCE', label: 'Staff Attendance' },
];

export interface HardwareDeviceDrawerFormProps {
  activeTenantId?: string | null;
  initialDevice?: BiometricDevicePayload | null;
  initialScopes?: DeviceTargetScope[];
  checkpoints: GateCheckpointItem[];
  onSaved?: () => Promise<void> | void;
  onClose: () => void;
}

export const HardwareDeviceDrawerForm: React.FC<HardwareDeviceDrawerFormProps> = ({
  activeTenantId,
  initialDevice = null,
  initialScopes,
  checkpoints,
  onSaved,
  onClose,
}) => {
  const { showToast } = useToast() as any;

  const [deviceName, setDeviceName] = useState(initialDevice?.device_name || '');
  const [deviceSerial, setDeviceSerial] = useState(initialDevice?.device_serial || '');
  const [deviceType, setDeviceType] = useState<BiometricDevicePayload['device_type']>(
    initialDevice?.device_type || 'QR_KIOSK'
  );
  const [location, setLocation] = useState(
    initialDevice?.location || checkpoints[0]?.name || 'Main Gate'
  );
  const [deviceIp, setDeviceIp] = useState(initialDevice?.device_ip || '');
  const [scopes, setScopes] = useState<DeviceTargetScope[]>(
    initialScopes || ['ENTRY_EXIT', 'CLASS_ATTENDANCE', 'HEADCOUNT']
  );
  const [submitting, setSubmitting] = useState(false);

  const draftData = useMemo(
    () => ({ deviceName, deviceSerial, deviceType, location, deviceIp, scopes }),
    [deviceName, deviceSerial, deviceType, location, deviceIp, scopes]
  );

  const restoreDraft = useCallback(
    (updater: (prev: typeof draftData) => typeof draftData) => {
      const next = updater(draftData);
      if (next.deviceName !== undefined) setDeviceName(next.deviceName);
      if (next.deviceSerial !== undefined) setDeviceSerial(next.deviceSerial);
      if (next.deviceType !== undefined) setDeviceType(next.deviceType);
      if (next.location !== undefined) setLocation(next.location);
      if (next.deviceIp !== undefined) setDeviceIp(next.deviceIp);
      if (Array.isArray(next.scopes)) setScopes(next.scopes);
    },
    [draftData]
  );

  const autoSave = useFormAutoSave({
    formData: draftData,
    setFormData: restoreDraft as any,
    storageKey: `attendance_device_${activeTenantId || 'default'}_${initialDevice?.id || 'new'}`,
  });

  const handleToggleScope = (scopeId: DeviceTargetScope) => {
    setScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceName.trim() || !deviceSerial.trim()) {
      showToast('Device name and serial number are required.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload: BiometricDevicePayload = {
        device_name: deviceName.trim(),
        device_serial: deviceSerial.trim(),
        device_type: deviceType,
        location: location.trim() || 'Main Gate',
        device_ip: deviceIp.trim() || null,
        is_active: true,
      };
      let saved: BiometricDevicePayload;
      if (initialDevice?.id) {
        saved = await updateAttendanceDevice(String(initialDevice.id), payload);
        showToast('Device updated cleanly.', 'success');
      } else {
        saved = await createAttendanceDevice(payload);
        showToast('External hardware device registered.', 'success');
      }
      const key = saved.device_serial || deviceSerial.trim();
      gateCheckpointsStore.setDeviceScopes(activeTenantId, key, scopes);
      autoSave.clearDraft();
      await onSaved?.();
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save hardware device.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
      <DrawerContainer padding="none" className="space-y-6 pt-2">
        <DrawerSection title="Machine Identity & Gateway" icon={ServerStackIcon}>
          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomInput
              label="Device Name"
              value={deviceName}
              onChange={(val) => setDeviceName(String(val ?? ''))}
              placeholder="Main Gate Kiosk #1"
              required
            />
            <CustomInput
              label="Serial / Hardware ID"
              value={deviceSerial}
              onChange={(val) => setDeviceSerial(String(val ?? ''))}
              placeholder="GATE-QR-001"
              required
            />
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-4">
            <CustomSelect
              label="Hardware Type"
              value={deviceType}
              onChange={(val) =>
                setDeviceType((val || 'QR_KIOSK') as BiometricDevicePayload['device_type'])
              }
              options={HARDWARE_DEVICE_TYPE_OPTIONS}
            />
            <CustomSelect
              label="Assigned Gate / Location"
              value={location}
              onChange={(val) => setLocation(String(val || 'Main Gate'))}
              options={checkpoints.map((cp) => ({ value: cp.name, label: cp.name }))}
              allowCustom
              searchable
            />
          </div>

          <CustomInput
            label="Local IP Address (Optional)"
            value={deviceIp}
            onChange={(val) => setDeviceIp(String(val ?? ''))}
            placeholder="192.168.1.50"
          />
        </DrawerSection>

        <DrawerSection title="Connected Modules & Permissions" icon={ServerStackIcon}>
          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-3 pt-1">
            {HARDWARE_MODULE_SCOPES.map((sc) => (
              <CustomCheckbox
                key={sc.id}
                label={sc.label}
                checked={scopes.includes(sc.id)}
                onChange={() => handleToggleScope(sc.id)}
              />
            ))}
          </div>
        </DrawerSection>
      </DrawerContainer>

      <DrawerFooter
        onCancel={onClose}
        onSubmit={true}
        saveLabel={initialDevice?.id ? 'Update Device' : 'Register Device'}
        isSubmitting={submitting}
        saveIcon={PlusIcon}
        showAutoSave
        autoSaveStatus={autoSave.status}
        lastSavedAt={autoSave.lastSavedAt}
      />
    </form>
  );
};
