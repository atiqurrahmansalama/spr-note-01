import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

export const routineCurriculumLocales = {
  en,
  bn,
  ar,
  ur,
};

registerModuleLocales('routineCurriculum', routineCurriculumLocales);

export function useRoutineCurriculumTranslation() {
  return useTranslation('routineCurriculum');
}

export default routineCurriculumLocales;
