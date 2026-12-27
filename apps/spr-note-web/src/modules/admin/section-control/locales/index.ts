import { en } from './en';
import { bn } from './bn';
import { ar } from './ar';
import { ur } from './ur';
import { enFeatures } from './features/en';
import { bnFeatures } from './features/bn';
import { arFeatures } from './features/ar';
import { urFeatures } from './features/ur';
import { enDescriptions } from './descriptions/en';
import { bnDescriptions } from './descriptions/bn';
import { arDescriptions } from './descriptions/ar';
import { urDescriptions } from './descriptions/ur';

export const sectionControlLocales: Record<string, Record<string, any>> = {
  en: { ...en, ...enFeatures, ...enDescriptions },
  bn: { ...bn, ...bnFeatures, ...bnDescriptions },
  ar: { ...ar, ...arFeatures, ...arDescriptions },
  ur: { ...ur, ...urFeatures, ...urDescriptions },
};

export { en, bn, ar, ur };
