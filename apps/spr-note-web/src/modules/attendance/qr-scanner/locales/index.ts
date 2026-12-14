import { registerModuleLocales, useTranslation } from '@/i18n';
import { qrAttendanceEn } from './en';
import { qrAttendanceBn } from './bn';
import { qrAttendanceAr } from './ar';
import { qrAttendanceUr } from './ur';

registerModuleLocales('qrAttendance', {
  en: qrAttendanceEn,
  bn: qrAttendanceBn,
  ar: qrAttendanceAr,
  ur: qrAttendanceUr,
});

export function useQrAttendanceTranslation() {
  return useTranslation('qrAttendance');
}

export {
  qrAttendanceEn,
  qrAttendanceBn,
  qrAttendanceAr,
  qrAttendanceUr,
};
