import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

export const classAttendanceLocales = {
  en,
  bn,
  ar,
  ur,
};

registerModuleLocales('classAttendance', classAttendanceLocales);

export function useClassAttendanceTranslation() {
  return useTranslation('classAttendance');
}

export default classAttendanceLocales;
