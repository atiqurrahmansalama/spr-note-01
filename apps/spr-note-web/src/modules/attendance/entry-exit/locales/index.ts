import { registerModuleLocales, useTranslation } from '@/i18n';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

export const ENTRY_EXIT_NAMESPACE = 'entryExit';

registerModuleLocales(ENTRY_EXIT_NAMESPACE, { en, bn, ar, ur });

export function useEntryExitTranslation() {
  return useTranslation(ENTRY_EXIT_NAMESPACE);
}
