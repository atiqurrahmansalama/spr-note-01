import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

registerModuleLocales('residentialAttendance', { en, bn, ar, ur });

export function useResidentialTranslation() {
  return useTranslation('residentialAttendance');
}

export { en, bn, ar, ur };
