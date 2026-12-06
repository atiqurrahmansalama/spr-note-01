import { registerModuleLocales, useTranslation } from '@/i18n';
import { notifications as inboxEn } from './inbox/en';
import { notifications as inboxBn } from './inbox/bn';
import { notifications as inboxAr } from './inbox/ar';
import { notifications as inboxUr } from './inbox/ur';
import adminEn from './admin/en';
import adminBn from './admin/bn';
import adminAr from './admin/ar';
import adminUr from './admin/ur';

registerModuleLocales('notifications', {
  en: inboxEn,
  bn: inboxBn,
  ar: inboxAr,
  ur: inboxUr,
});

registerModuleLocales('notificationsAdmin', {
  en: adminEn,
  bn: adminBn,
  ar: adminAr,
  ur: adminUr,
});

export function useNotificationsTranslation() {
  return useTranslation('notifications');
}

export function useNotificationsAdminTranslation() {
  return useTranslation('notificationsAdmin');
}

export { inboxEn, inboxBn, inboxAr, inboxUr, adminEn, adminBn, adminAr, adminUr };
