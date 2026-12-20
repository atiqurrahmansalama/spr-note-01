import { registerModuleLocales, useTranslation } from '@/i18n';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

export const FINANCE_NAMESPACE = 'finance';

registerModuleLocales(FINANCE_NAMESPACE, { en, bn, ar, ur });

export function useFinanceTranslation() {
  return useTranslation(FINANCE_NAMESPACE);
}
