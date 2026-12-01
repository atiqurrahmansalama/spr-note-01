import { registerModuleLocales, useTranslation } from '@/i18n';
import { attendanceSettingsEn } from './en';
import { attendanceSettingsBn } from './bn';
import { attendanceSettingsAr } from './ar';
import { attendanceSettingsUr } from './ur';

registerModuleLocales('attendanceSettings', {
  en: attendanceSettingsEn,
  bn: attendanceSettingsBn,
  ar: attendanceSettingsAr,
  ur: attendanceSettingsUr,
});

export function useAttendanceSettingsTranslation() {
  return useTranslation('attendanceSettings');
}

export {
  attendanceSettingsEn,
  attendanceSettingsBn,
  attendanceSettingsAr,
  attendanceSettingsUr,
};
