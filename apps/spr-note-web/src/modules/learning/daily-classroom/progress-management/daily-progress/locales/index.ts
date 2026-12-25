import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

registerModuleLocales('dailyProgress', { en, bn, ar, ur });

export function useDailyProgressTranslation() {
  return useTranslation('dailyProgress');
}

export { en, bn, ar, ur };
