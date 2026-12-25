import { registerModuleLocales, useTranslation } from '@/i18n';
import { lessonManagement as en } from './en';
import { lessonManagement as bn } from './bn';
import { lessonManagement as ar } from './ar';
import { lessonManagement as ur } from './ur';

registerModuleLocales('lessonManagement', { en, bn, ar, ur });

export function useLessonManagementTranslation() {
  return useTranslation('lessonManagement');
}

export { en, bn, ar, ur };
