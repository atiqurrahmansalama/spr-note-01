import type { LanguageCode } from '@/i18n/types';

export interface ErrorBoundaryCopySet {
  dir: 'ltr' | 'rtl';
  genericTitle: string;
  genericMessage: string;
  adminSingleTitle: string;
  adminMultiTitle: string;
  adminSingleSubtitle: string;
  adminMultiSubtitle: (count: number) => string;
  goToDashboard: string;
  tryAgain: string;
  reloadApplication: string;
  copySummary: string;
  summaryCopied: string;
  copyReport: string;
  copyAllErrors: (count: number) => string;
  reportCopied: string;
  allErrorsCopied: string;
  errorsCaughtBadge: (count: number) => string;
  caughtErrorsHeader: (count: number) => string;
  allErrorsUnified: string;
}

const LABELS: Record<LanguageCode, ErrorBoundaryCopySet> = {
  en: {
    dir: 'ltr',
    genericTitle: 'Something Went Wrong',
    genericMessage:
      'An unexpected issue interrupted this view. Your recent work is safe — please try again, return to the dashboard, or reload the application.',
    adminSingleTitle: 'Application Exception Caught',
    adminMultiTitle: 'Application Exceptions Caught',
    adminSingleSubtitle:
      'A runtime error interrupted view rendering. Source location and diagnostics are detailed below.',
    adminMultiSubtitle: (count) =>
      `${count} runtime exceptions occurred during execution. All diagnostic insights are listed below.`,
    goToDashboard: 'Go to Dashboard',
    tryAgain: 'Try Again',
    reloadApplication: 'Reload Application',
    copySummary: 'Copy Summary',
    summaryCopied: 'Summary Copied!',
    copyReport: 'Copy Clean Report',
    copyAllErrors: (count) => `Copy All (${count}) Errors`,
    reportCopied: 'Report Copied!',
    allErrorsCopied: 'All Errors Copied!',
    errorsCaughtBadge: (count) => `${count} Errors Caught`,
    caughtErrorsHeader: (count) => `Caught Errors (${count})`,
    allErrorsUnified: 'All Errors (Unified View)',
  },
  bn: {
    dir: 'ltr',
    genericTitle: 'একটি অনাকাঙ্ক্ষিত সমস্যা হয়েছে',
    genericMessage:
      'দুঃখিত, এই অংশটি লোড করার সময় সাময়িক একটি সমস্যা দেখা দিয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন, ড্যাশবোর্ডে ফিরে যান অথবা অ্যাপ্লিকেশন রিলোড করুন।',
    adminSingleTitle: 'অ্যাপ্লিকেশন এক্সসেপশন পাওয়া গেছে',
    adminMultiTitle: 'একাধিক অ্যাপ্লিকেশন এক্সসেপশন পাওয়া গেছে',
    adminSingleSubtitle:
      'রানটাইম ত্রুটির কারণে ভিউ রেন্ডারিং ব্যাহত হয়েছে। বিস্তারিত সোর্স ও ডায়াগনস্টিকস নিচে দেওয়া হলো।',
    adminMultiSubtitle: (count) =>
      `মোট ${count}টি রানটাইম এক্সসেপশন ধরা পড়েছে। প্রতিটি ত্রুটির বিস্তারিত নিচে দেওয়া হলো।`,
    goToDashboard: 'ড্যাশবোর্ডে যান',
    tryAgain: 'আবার চেষ্টা করুন',
    reloadApplication: 'অ্যাপ্লিকেশন রিলোড করুন',
    copySummary: 'সারাংশ কপি',
    summaryCopied: 'সারাংশ কপি হয়েছে!',
    copyReport: 'রিপোর্ট কপি করুন',
    copyAllErrors: (count) => `সবগুলো (${count}) কপি করুন`,
    reportCopied: 'রিপোর্ট কপি হয়েছে!',
    allErrorsCopied: 'সব রিপোর্ট কপি হয়েছে!',
    errorsCaughtBadge: (count) => `${count}টি ত্রুটি`,
    caughtErrorsHeader: (count) => `ধরা পড়া ত্রুটি (${count})`,
    allErrorsUnified: 'সব ত্রুটি (একীভূত ভিউ)',
  },
  ar: {
    dir: 'rtl',
    genericTitle: 'حدث خطأ غير متوقع',
    genericMessage:
      'واجهنا مشكلة غير متوقعة أثناء عرض هذه الصفحة. يرجى المحاولة مرة أخرى أو العودة إلى لوحة التحكم أو إعادة تحميل التطبيق.',
    adminSingleTitle: 'تم رصد استثناء في التطبيق',
    adminMultiTitle: 'تم رصد استثناءات متعددة في التطبيق',
    adminSingleSubtitle:
      'تسبب خطأ في وقت التشغيل في إيقاف العرض. التفاصيل التشخيصية وموقع الملف موضحة أدناه.',
    adminMultiSubtitle: (count) =>
      `حدثت ${count} استثناءات أثناء التشغيل. جميع تفاصيل التشخيص مدرجة أدناه.`,
    goToDashboard: 'العودة إلى لوحة التحكم',
    tryAgain: 'حاول مرة أخرى',
    reloadApplication: 'إعادة تحميل التطبيق',
    copySummary: 'نسخ الملخص',
    summaryCopied: 'تم نسخ الملخص!',
    copyReport: 'نسخ التقرير',
    copyAllErrors: (count) => `نسخ الكل (${count})`,
    reportCopied: 'تم نسخ التقرير!',
    allErrorsCopied: 'تم نسخ جميع الأخطاء!',
    errorsCaughtBadge: (count) => `${count} أخطاء`,
    caughtErrorsHeader: (count) => `الأخطاء المرصودة (${count})`,
    allErrorsUnified: 'جميع الأخطاء',
  },
  ur: {
    dir: 'rtl',
    genericTitle: 'ایک غیر متوقع مسئلہ پیش آ گیا',
    genericMessage:
      'اس صفحے کو لوڈ کرتے وقت ایک غیر متوقع خرابی پیش آئی۔ براہ کرم دوبارہ کوشش کریں، ڈیش بورڈ پر واپس جائیں یا ایپ کو ری لوڈ کریں۔',
    adminSingleTitle: 'ایپلیکیشن ایرر پکڑا گیا',
    adminMultiTitle: 'ایپلیکیشن میں متعدد ایررز پکڑے گئے',
    adminSingleSubtitle:
      'رن ٹائم خرابی کی وجہ سے اسکرین لوڈ نہیں ہو سکی۔ مکمل تفصیلات نیچے موجود ہیں۔',
    adminMultiSubtitle: (count) =>
      `چلتے وقت ${count} ایررز ریکارڈ ہوئے ہیں۔ تمام تفصیلات نیچے درج ہیں۔`,
    goToDashboard: 'ڈیش بورڈ پر جائیں',
    tryAgain: 'دوبارہ کوشش کریں',
    reloadApplication: 'ایپ ری لوڈ کریں',
    copySummary: 'خلاصہ کاپی کریں',
    summaryCopied: 'خلاصہ کاپی ہو گیا!',
    copyReport: 'رپورٹ کاپی کریں',
    copyAllErrors: (count) => `تمام (${count}) کاپی کریں`,
    reportCopied: 'رپورٹ کاپی ہو گئی!',
    allErrorsCopied: 'تمام ایررز کاپی ہو گئے!',
    errorsCaughtBadge: (count) => `${count} ایررز`,
    caughtErrorsHeader: (count) => `پکڑے گئے ایررز (${count})`,
    allErrorsUnified: 'تمام ایررز',
  },
};

/**
 * Resolves ErrorBoundary localized copy safely without requiring React Context
 * (so ErrorBoundary itself stays immune to I18nProvider failures).
 */
export function resolveErrorBoundaryLabels(): ErrorBoundaryCopySet {
  try {
    if (typeof window !== 'undefined') {
      const stored = (
        localStorage.getItem('spr_language') ||
        localStorage.getItem('spr_app_language') ||
        'en'
      )
        .trim()
        .toLowerCase() as LanguageCode;
      if (LABELS[stored]) {
        return LABELS[stored];
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return LABELS.en;
}
