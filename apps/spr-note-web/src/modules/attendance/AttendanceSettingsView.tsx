import React from 'react';
import { useSearchParams } from 'react-router-dom';
import SettingsSplitLayout from '@/components/common/SettingsSplitLayout';
import { CalendarIcon, ClockIcon, SettingsIcon, QrCodeIcon, ServerStackIcon } from '@/components/ui/Icons';
import { useTenant } from '@/context/TenantContext';
import ClassAttendanceOffEventsPanel from './components/ClassAttendanceOffEventsPanel';
import {
  AttendanceDefaultViewPanel,
  AttendanceTimingPoliciesPanel,
  QrScannerSettingsPanel,
  HardwareDevicesAndGatesPanel,
  useAttendanceSettingsTranslation,
  type AttendanceSettingsSectionItem,
  type AttendanceSettingsViewProps,
} from './settings';

export const attendanceDefaultViewSectionConfig: AttendanceSettingsSectionItem = {
  id: 'default-view',
  group: 'Attendance Policies',
  title: 'Register View & Defaults',
  description:
    'Configure default register date range view, institutional roll-call mode, and holiday/notification automation',
  icon: CalendarIcon,
};

export const attendanceTimingSectionConfig: AttendanceSettingsSectionItem = {
  id: 'timing-rules',
  group: 'Attendance Policies',
  title: 'Attendance Timing Policies',
  description:
    'Configure active timing windows, late thresholds, edit lockouts, auto-absent triggers, and version history',
  icon: ClockIcon,
};

export const attendanceEventRestrictionsSectionConfig: AttendanceSettingsSectionItem = {
  id: 'event-restrictions',
  group: 'Attendance Policies',
  title: 'Class Attendance Off Events',
  description:
    'Configure which calendar event types and working schedules disable class attendance and mark recess',
  icon: CalendarIcon,
};

export const attendanceQrSettingsSectionConfig: AttendanceSettingsSectionItem = {
  id: 'qr-settings',
  group: 'Attendance Policies',
  title: 'QR & Scanner Policies',
  description:
    'Configure QR anti-bounce cooldowns, dynamic badge TTL, plain ID fallback, and registered hardware scanners',
  icon: QrCodeIcon,
};

export const attendanceHardwareDevicesSectionConfig: AttendanceSettingsSectionItem = {
  id: 'hardware-devices',
  group: 'Attendance Policies',
  title: 'Hardware Devices & Gate Checkpoints',
  description:
    'Register external biometric/QR machines for Attendance, Headcount & Staff, and configure Campus Entry & Exit gates',
  icon: ServerStackIcon,
};

const SECTIONS: AttendanceSettingsSectionItem[] = [
  attendanceDefaultViewSectionConfig,
  attendanceTimingSectionConfig,
  attendanceEventRestrictionsSectionConfig,
  attendanceQrSettingsSectionConfig,
  attendanceHardwareDevicesSectionConfig,
];

/**
 * Attendance Policies Settings Shell
 * Orchestrates Register View & Defaults, Attendance Timing Policies, and Class Attendance Off Events.
 */
export default function AttendanceSettingsView({
  isEmbedded = false,
  activeSectionOverride = null,
  defaultTab = 'default-view',
}: AttendanceSettingsViewProps): React.JSX.Element {
  const { activeTenantId } = useTenant() as any;
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useAttendanceSettingsTranslation();

  const rawSection =
    activeSectionOverride || searchParams.get('tab') || defaultTab || 'timing-rules';
  const activeSection =
    rawSection === 'attendance-timing'
      ? 'timing-rules'
      : rawSection === 'attendance-off-events'
      ? 'event-restrictions'
      : rawSection === 'register-defaults'
      ? 'default-view'
      : rawSection;

  const handleSectionChange = (sectionId: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', sectionId);
        return next;
      },
      { replace: true }
    );
  };

  const localizedSections = SECTIONS.map((sec) => {
    if (sec.id === 'default-view') {
      return {
        ...sec,
        group: t('groupAttendancePolicies', sec.group),
        title: t('sectionDefaultViewTitle', sec.title),
        description: t('sectionDefaultViewDesc', sec.description),
      };
    }
    if (sec.id === 'timing-rules') {
      return {
        ...sec,
        group: t('groupAttendancePolicies', sec.group),
        title: t('sectionTimingTitle', sec.title),
        description: t('sectionTimingDesc', sec.description),
      };
    }
    if (sec.id === 'qr-settings') {
      return {
        ...sec,
        group: t('groupAttendancePolicies', sec.group),
        title: t('sectionQrSettingsTitle', sec.title),
        description: t('sectionQrSettingsDesc', sec.description),
      };
    }
    if (sec.id === 'hardware-devices') {
      return {
        ...sec,
        group: t('groupAttendancePolicies', sec.group),
        title: t('sectionHardwareDevicesTitle', sec.title),
        description: t('sectionHardwareDevicesDesc', sec.description),
      };
    }
    return {
      ...sec,
      group: t('groupAttendancePolicies', sec.group),
      title: t('sectionEventRestrictionsTitle', sec.title),
      description: t('sectionEventRestrictionsDesc', sec.description),
    };
  });

  const contentPane = (
    <div className="w-full">
      {activeSection === 'default-view' && (
        <AttendanceDefaultViewPanel activeTenantId={activeTenantId} />
      )}
      {activeSection === 'timing-rules' && (
        <AttendanceTimingPoliciesPanel activeTenantId={activeTenantId} />
      )}
      {activeSection === 'event-restrictions' && (
        <ClassAttendanceOffEventsPanel activeTenantId={activeTenantId} />
      )}
      {activeSection === 'qr-settings' && (
        <QrScannerSettingsPanel activeTenantId={activeTenantId} />
      )}
      {activeSection === 'hardware-devices' && (
        <HardwareDevicesAndGatesPanel activeTenantId={activeTenantId} />
      )}
    </div>
  );

  if (isEmbedded) {
    return contentPane;
  }

  return (
    <SettingsSplitLayout
      title={t('pageTitle', 'Attendance Policies')}
      subtitle={t(
        'pageSubtitle',
        'Configure default register date ranges, timing thresholds, edit lockouts, and off-day rules.'
      )}
      headerIcon={SettingsIcon}
      sections={localizedSections}
      activeSection={activeSection}
      onSectionChange={handleSectionChange}
    >
      {contentPane}
    </SettingsSplitLayout>
  );
}
