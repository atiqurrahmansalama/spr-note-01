import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ServerStackIcon,
  PlusIcon,
  CheckCircleIcon,
  TrashIcon,
  EditIcon,
  GateIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import ActionMenu from '@/components/ui/ActionMenu';
import CustomButton from '@/components/ui/CustomButton';
import CustomCheckbox from '@/components/ui/CustomCheckbox';
import EmptyState from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/Modal';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import {
  fetchAttendanceDevices,
  deleteAttendanceDevice,
  pingAttendanceDevice,
  type BiometricDevicePayload,
} from '@/api/qrAttendance';
import {
  gateCheckpointsStore,
  type DeviceTargetScope,
  type GateCheckpointItem,
} from '@/stores/gateCheckpointsStore';
import { GateCheckpointDrawerForm } from './GateCheckpointDrawerForm';
import {
  HardwareDeviceDrawerForm,
  HARDWARE_DEVICE_TYPE_OPTIONS,
  HARDWARE_MODULE_SCOPES,
} from './HardwareDeviceDrawerForm';

export interface HardwareDevicesAndGatesPanelProps {
  activeTenantId?: string | null;
}

/**
 * Unified Institution Settings Panel for External Attendance Hardware Devices & Gate Checkpoints.
 * Uses Right Sidebar Drawers (URL-synced) for adding and editing Checkpoints and Hardware Machines.
 */
export const HardwareDevicesAndGatesPanel: React.FC<HardwareDevicesAndGatesPanelProps> = ({
  activeTenantId,
}) => {
  const { showToast } = useToast() as any;
  const { openDrawer, closeDrawer } = useRightSidebar();

  const [checkpoints, setCheckpoints] = useState<GateCheckpointItem[]>(() =>
    gateCheckpointsStore.getCheckpoints(activeTenantId)
  );
  const [devices, setDevices] = useState<BiometricDevicePayload[]>([]);
  const [deviceScopesMap, setDeviceScopesMap] = useState<Record<string, DeviceTargetScope[]>>(() =>
    gateCheckpointsStore.getDeviceScopesMap(activeTenantId)
  );
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [deleteDeviceTarget, setDeleteDeviceTarget] = useState<BiometricDevicePayload | null>(null);
  const [deletingDevice, setDeletingDevice] = useState(false);

  const loadDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const list = await fetchAttendanceDevices();
      setDevices(Array.isArray(list) ? list : []);
    } catch {
      setDevices([]);
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  const syncGates = useCallback(() => {
    setCheckpoints(gateCheckpointsStore.getCheckpoints(activeTenantId));
    setDeviceScopesMap(gateCheckpointsStore.getDeviceScopesMap(activeTenantId));
  }, [activeTenantId]);

  useEffect(() => {
    syncGates();
    loadDevices();

    window.addEventListener('spr_gate_checkpoints_updated', syncGates);
    window.addEventListener('spr_tenant_changed', syncGates);
    return () => {
      window.removeEventListener('spr_gate_checkpoints_updated', syncGates);
      window.removeEventListener('spr_tenant_changed', syncGates);
    };
  }, [syncGates, loadDevices]);

  const refs = useRef({
    activeTenantId,
    checkpoints,
    devices,
    deviceScopesMap,
    syncGates,
    loadDevices,
    closeDrawer,
  });
  refs.current = {
    activeTenantId,
    checkpoints,
    devices,
    deviceScopesMap,
    syncGates,
    loadDevices,
    closeDrawer,
  };

  // Register Add / Edit Gate Checkpoint Drawer
  useDrawerRegistration(
    'attendance-gate-checkpoint',
    useCallback((params: URLSearchParams) => {
      const mode = params?.get?.('mode') || 'add';
      const gateId = params?.get?.('gateId') || '';
      const existing =
        mode === 'edit' && gateId
          ? refs.current.checkpoints.find((c) => c.id === gateId) || null
          : null;
      return {
        title: existing ? 'Edit Gate Checkpoint' : 'Add Gate Checkpoint',
        category: 'Attendance Policies',
        icon: GateIcon,
        width: 520,
        content: (
          <GateCheckpointDrawerForm
            key={`gate-cp-${mode}-${gateId || 'new'}`}
            activeTenantId={refs.current.activeTenantId}
            initialGate={existing}
            onSaved={() => refs.current.syncGates()}
            onClose={() => refs.current.closeDrawer()}
          />
        ),
      };
    }, []),
    [checkpoints.length, activeTenantId]
  );

  // Register Add / Edit External Hardware Device Drawer
  useDrawerRegistration(
    'attendance-hardware-device',
    useCallback((params: URLSearchParams) => {
      const mode = params?.get?.('mode') || 'add';
      const deviceId = params?.get?.('deviceId') || '';
      const existing =
        mode === 'edit' && deviceId
          ? refs.current.devices.find(
              (d) => String(d.id || '') === deviceId || d.device_serial === deviceId
            ) || null
          : null;
      const scopeKey = existing ? existing.device_serial || String(existing.id || '') : '';
      const initialScopes = scopeKey ? refs.current.deviceScopesMap[scopeKey] : undefined;
      return {
        title: existing ? 'Edit Hardware Device' : 'Register Hardware Device',
        category: 'Attendance Policies',
        icon: ServerStackIcon,
        width: 540,
        content: (
          <HardwareDeviceDrawerForm
            key={`hw-device-${mode}-${deviceId || 'new'}-${refs.current.checkpoints.length}`}
            activeTenantId={refs.current.activeTenantId}
            initialDevice={existing}
            initialScopes={initialScopes}
            checkpoints={refs.current.checkpoints}
            onSaved={async () => {
              refs.current.syncGates();
              await refs.current.loadDevices();
            }}
            onClose={() => refs.current.closeDrawer()}
          />
        ),
      };
    }, []),
    [devices.length, checkpoints.length, activeTenantId]
  );

  const handleToggleCheckpoint = (item: GateCheckpointItem) => {
    gateCheckpointsStore.updateCheckpoint(activeTenantId, item.id, {
      isActive: !item.isActive,
    });
  };

  const handleDeleteCheckpoint = (item: GateCheckpointItem) => {
    gateCheckpointsStore.deleteCheckpoint(activeTenantId, item.id);
    showToast('Checkpoint removed.', 'success');
  };

  const handlePingDevice = async (id?: string) => {
    if (!id) return;
    setPingingId(id);
    try {
      await pingAttendanceDevice(id);
      showToast('Device ping succeeded.', 'success');
      await loadDevices();
    } catch {
      showToast('Device ping failed.', 'error');
    } finally {
      setPingingId(null);
    }
  };

  const handleConfirmDeleteDevice = async () => {
    if (!deleteDeviceTarget?.id) return;
    setDeletingDevice(true);
    try {
      await deleteAttendanceDevice(String(deleteDeviceTarget.id));
      showToast('Hardware device deleted.', 'success');
      setDeleteDeviceTarget(null);
      await loadDevices();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeletingDevice(false);
    }
  };

  return (
    <div className="@container space-y-6">
      {/* Section 1: Campus Gate Checkpoints (Entry & Exit) */}
      <div className="p-4 @[520px]:p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <GateIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold theme-text-primary">
                Campus Gate Checkpoints
              </h4>
              <p className="text-xs theme-text-secondary">
                Configure gates and reception points available in Entry & Exit records and scanner filters.
              </p>
            </div>
          </div>

          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={() => openDrawer('attendance-gate-checkpoint', { mode: 'add' })}
          >
            Add Checkpoint
          </CustomButton>
        </div>

        <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[880px]:grid-cols-3 gap-3">
          {checkpoints.map((cp) => (
            <div
              key={cp.id}
              className="p-3.5 rounded-2xl theme-bg-app border-0 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold theme-text-primary truncate">{cp.name}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md theme-bg-surface theme-text-secondary">
                    {cp.code}
                  </span>
                </div>
                {cp.description && (
                  <p className="text-[11px] theme-text-secondary truncate">{cp.description}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <CustomCheckbox
                  checked={cp.isActive}
                  onChange={() => handleToggleCheckpoint(cp)}
                />
                <ActionMenu
                  size="xs"
                  items={[
                    {
                      label: 'Edit Checkpoint',
                      icon: EditIcon,
                      onClick: () =>
                        openDrawer('attendance-gate-checkpoint', { mode: 'edit', gateId: cp.id }),
                    },
                    {
                      label: 'Delete Checkpoint',
                      icon: TrashIcon,
                      danger: true,
                      hidden: Boolean(cp.isDefault),
                      onClick: () => handleDeleteCheckpoint(cp),
                    },
                  ]}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: External Hardware Machines */}
      <div className="p-4 @[520px]:p-6 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-4">
        <div className="flex flex-col @[520px]:flex-row @[520px]:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl theme-bg-accent-soft theme-accent flex items-center justify-center shrink-0">
              <ServerStackIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold theme-text-primary">
                External Attendance & Gate Devices
              </h4>
              <p className="text-xs theme-text-secondary">
                Register QR kiosks, USB/Bluetooth scanners, RFID gates, and biometric machines across Entry & Exit, Attendance, and Ad-hoc Headcount.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CustomButton
              type="button"
              variant="sub"
              size="sm"
              icon={RefreshIcon}
              loading={loadingDevices}
              onClick={loadDevices}
            >
              Refresh
            </CustomButton>
            <CustomButton
              type="button"
              variant="primary"
              size="sm"
              icon={PlusIcon}
              onClick={() => openDrawer('attendance-hardware-device', { mode: 'add' })}
            >
              Add Device
            </CustomButton>
          </div>
        </div>

        {devices.length === 0 && !loadingDevices ? (
          <EmptyState
            icon={ServerStackIcon}
            title="No External Devices Registered"
            description="Add USB HID readers, QR kiosks, RFID gates, or biometric terminals for Entry & Exit, Class Attendance, and Ad-hoc Headcount."
            variant="sub"
            size="sm"
          />
        ) : (
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[960px]:grid-cols-3 gap-3">
            {devices.map((device) => {
              const typeMeta = HARDWARE_DEVICE_TYPE_OPTIONS.find(
                (opt) => opt.value === device.device_type
              );
              const scopes =
                deviceScopesMap[device.device_serial || String(device.id || '')] || ['ENTRY_EXIT'];
              return (
                <div
                  key={device.id || device.device_serial}
                  className="p-4 rounded-2xl theme-bg-app border-0 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold theme-text-primary truncate">
                        {device.device_name}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold theme-bg-accent-soft theme-accent shrink-0">
                        <CheckCircleIcon className="w-3 h-3" />
                        {device.is_active !== false ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="text-[11px] theme-text-secondary">
                      <span className="font-mono">{device.device_serial}</span>
                      {' • '}
                      <span>{typeMeta?.label || device.device_type}</span>
                      {device.location ? ` • ${device.location}` : ''}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {scopes.map((sc) => {
                        const meta = HARDWARE_MODULE_SCOPES.find((m) => m.id === sc);
                        return (
                          <span
                            key={sc}
                            className="px-2 py-0.5 rounded-md theme-bg-surface text-[10px] font-medium theme-text-secondary"
                          >
                            {meta?.label || sc}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    {device.id && (
                      <CustomButton
                        type="button"
                        variant="sub"
                        size="xs"
                        loading={pingingId === device.id}
                        onClick={() => handlePingDevice(device.id)}
                      >
                        Ping
                      </CustomButton>
                    )}
                    <ActionMenu
                      size="xs"
                      items={[
                        {
                          label: 'Edit Device',
                          icon: EditIcon,
                          onClick: () =>
                            openDrawer('attendance-hardware-device', {
                              mode: 'edit',
                              deviceId: String(device.id || device.device_serial),
                            }),
                        },
                        {
                          label: 'Delete Device',
                          icon: TrashIcon,
                          danger: true,
                          hidden: !device.id,
                          onClick: () => setDeleteDeviceTarget(device),
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteDeviceTarget)}
        onClose={() => setDeleteDeviceTarget(null)}
        onConfirm={handleConfirmDeleteDevice}
        title="Delete Hardware Device"
        message={`Remove "${deleteDeviceTarget?.device_name || ''}" from registered machines?`}
        confirmText="Delete"
        variant="danger"
        confirmLoading={deletingDevice}
      />
    </div>
  );
};

export default HardwareDevicesAndGatesPanel;
