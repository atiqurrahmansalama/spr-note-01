import { registerModuleLocales, useTranslation } from '@/i18n';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

registerModuleLocales('notificationsAdmin', { en, bn, ar, ur });

export function useNotificationsAdminTranslation() {
  return useTranslation('notificationsAdmin');
}

export { en, bn, ar, ur };
