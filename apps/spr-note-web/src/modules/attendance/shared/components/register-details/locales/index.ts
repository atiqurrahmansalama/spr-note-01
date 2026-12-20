import { registerModuleLocales, useTranslation } from '@/i18n';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

registerModuleLocales('attendanceRegisterDetails', { en, bn, ar, ur });

export function useAttendanceRegisterDetailsTranslation() {
  return useTranslation('attendanceRegisterDetails');
}
