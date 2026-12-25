import { registerModuleLocales, useTranslation } from '@/i18n';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

registerModuleLocales('institutionNotificationPolicies', {
  en,
  bn,
  ar,
  ur,
});

export function useNotificationPoliciesTranslation() {
  return useTranslation('institutionNotificationPolicies');
}

export function useInstitutionSettingsTranslation() {
  return useTranslation('institutionNotificationPolicies');
}
