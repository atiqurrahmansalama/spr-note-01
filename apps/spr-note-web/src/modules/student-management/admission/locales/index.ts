import { createModuleTranslation } from '@/i18n/useTranslation';
import en from './en';
import bn from './bn';
import ar from './ar';
import ur from './ur';

export const STUDENT_ADMISSION_NAMESPACE = 'studentAdmission';

export const useStudentAdmissionTranslation = createModuleTranslation(STUDENT_ADMISSION_NAMESPACE, {
  en,
  bn,
  ar,
  ur,
});

export { en, bn, ar, ur };
export default useStudentAdmissionTranslation;
