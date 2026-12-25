import { registerModuleLocales, useTranslation } from '@/i18n';
import { appGuide as en } from './en';
import { appGuide as bn } from './bn';
import { appGuide as ar } from './ar';
import { appGuide as ur } from './ur';

registerModuleLocales('appGuide', { en, bn, ar, ur });

export function useAppGuideTranslation() {
  return useTranslation('appGuide');
}

export { en, bn, ar, ur };
