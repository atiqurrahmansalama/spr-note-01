import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

registerModuleLocales('campusStructure', { en, bn, ar, ur });

export function useCampusStructureTranslation() {
  return useTranslation('campusStructure');
}

export { en, bn, ar, ur };
