import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

export const notificationPreferencesLocales = {
  en,
  bn,
  ar,
  ur,
};

registerModuleLocales('notificationPreferences', notificationPreferencesLocales);

export function useNotificationPreferencesTranslation() {
  return useTranslation('notificationPreferences');
}

export default notificationPreferencesLocales;
