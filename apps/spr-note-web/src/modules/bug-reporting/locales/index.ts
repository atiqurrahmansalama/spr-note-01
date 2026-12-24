import { registerModuleLocales, useTranslation } from '@/i18n';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

registerModuleLocales('bugReporting', { en, bn, ar, ur });

export function useBugReportingTranslation() {
  return useTranslation('bugReporting');
}
