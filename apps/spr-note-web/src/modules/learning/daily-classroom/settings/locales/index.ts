import { createModuleTranslation } from '@/i18n/useTranslation';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

export const useClassroomSettingsTranslation = createModuleTranslation('classroomSettings', {
  en,
  bn,
  ar,
  ur,
});

export { en, bn, ar, ur };
