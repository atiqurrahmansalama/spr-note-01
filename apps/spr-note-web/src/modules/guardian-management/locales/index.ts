import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

export const guardianManagementLocales = { en, bn, ar, ur };

registerModuleLocales('guardianManagement', guardianManagementLocales);

export function useGuardianTranslation() {
  return useTranslation('guardianManagement');
}

export default guardianManagementLocales;
