import { registerModuleLocales, useTranslation } from '@/i18n';
import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';

export const audioSettingsLocales = {
  en,
  bn,
  ar,
  ur,
};

registerModuleLocales('audioSettings', audioSettingsLocales);

export function useAudioSettingsTranslation() {
  return useTranslation('audioSettings');
}

export default audioSettingsLocales;
