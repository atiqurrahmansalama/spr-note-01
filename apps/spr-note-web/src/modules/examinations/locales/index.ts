import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

registerModuleLocales('examSchedules', { en, bn, ar, ur });

export function useExamSchedulesTranslation() {
  return useTranslation('examSchedules');
}

export { en, bn, ar, ur };
