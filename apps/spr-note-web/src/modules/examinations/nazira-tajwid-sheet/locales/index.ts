import { createModuleTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

export const naziraTajwidLocales = {
  en,
  bn,
  ar,
  ur,
};

export const useNaziraTajwidTranslation = createModuleTranslation(
  'naziraTajwidSheet',
  naziraTajwidLocales
);

export default naziraTajwidLocales;
