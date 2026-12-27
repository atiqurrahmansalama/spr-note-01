const ur = {
  title: 'نوٹیفکیشن ٹائمنگ اور پالیسیاں',
  subtitle:
    'ایونٹ ٹرگر ہونے کے کتنی دیر بعد نوٹیفکیشن جائے، خاموش اوقات، ڈپلیکیٹ تحفظ اور خودکار دوبارہ کوشش کو کنٹرول کریں۔',
  saving: 'محفوظ ہو رہا ہے...',
  saved: 'محفوظ ہوگیا',
  resetDefaults: 'ڈیفالٹ ری سیٹ کریں',
  resetToast: 'ڈیفالٹ نوٹیفکیشن پالیسیاں بحال کر دی گئیں',
  minutesUnit: 'منٹ',
  retriesUnit: 'بار',

  delaySectionTitle: 'ٹرگر ڈسپیچ تاخیر',
  delaySectionDesc:
    'خودکار ٹرگر چلنے کے بعد نوٹیفکیشن بھیجنے سے پہلے انتظار کا وقت مقرر کریں تاکہ اساتذہ یا ایڈمن ترمیم مکمل کر سکیں۔',
  delayInputLabel: 'ٹرگر کے بعد تاخیر کا وقت',
  delayInputPlaceholder: '0',
  presetInstant: 'فوری',
  presetMinutes: '{{count}} منٹ',
  delayStatusInstant: 'ٹرگر چلتے ہی نوٹیفکیشن فوراً بھیج دیا جائے گا۔',
  delayStatusDelayed:
    'ٹرگر چلنے کے {{count}} منٹ بعد نوٹیفکیشن بھیجا جائے گا۔',

  quietHoursTitle: 'خاموش اوقات اور ترسیل کا دورانیہ',
  quietHoursDesc:
    'رات یا آرام کے اوقات میں غیر ضروری اطلاعات روک کر والدین اور عملے کی سہولت کا خیال رکھیں۔',
  quietHoursToggleTitle: 'خاموش اوقات فعال کریں (Do Not Disturb)',
  quietHoursToggleDesc:
    'خاموش اوقات ختم ہونے تک SMS، واٹس ایپ اور ای میل الرٹس روک کر رکھیں۔',
  quietStartLabel: 'شروع ہونے کا وقت',
  quietEndLabel: 'ختم ہونے کا وقت',

  reliabilityTitle: 'ڈپلیکیٹ تحفظ اور دوبارہ کوشش کے اصول',
  reliabilityDesc:
    'ایک ہی ایونٹ پر بار بار الرٹس جانے سے روکیں اور ناکام ترسیل کے لیے دوبارہ کوشش کی حد مقرر کریں۔',
  duplicateWindowLabel: 'ڈپلیکیٹ روکنے کا دورانیہ',
  duplicateWindowPlaceholder: '5',
  maxRetriesLabel: 'زیادہ سے زیادہ دوبارہ کوششیں',
  maxRetriesPlaceholder: '2',
  autoRetryTitle: 'ناکام پیغامات کی خودکار دوبارہ کوشش',
  autoRetryDesc:
    'ناکام SMS، واٹس ایپ یا ای میل پیغامات کو مقررہ حد تک خودکار طور پر دوبارہ بھیجیں۔',
  digestTitle: 'کم ترجیح والے الرٹس کے لیے ڈائجسٹ موڈ',
  digestDesc:
    'ہر ایونٹ کے لیے الگ الرٹ بھیجنے کے بجائے معلوماتی نوٹیفکیشن یکجا کریں۔',

  localPolicyNote:
    'یہ پالیسیاں ہر کیمپس کے لیے مقامی طور پر محفوظ ہوتی ہیں۔ سرور پر تاخیری ترسیل کے لیے انہیں بیک اینڈ شیڈولڈ ورکر سے جوڑنا ضروری ہے۔',

  hubAccessRestricted: 'رسائی محدود ہے',
  hubSuperAdminOnlyDesc: 'سپر ایڈمن ترتیبات صرف پلیٹ فارم کے سپر ایڈمنسٹریٹرز کے لیے دستیاب ہیں۔',
  hubNoSettingsTitle: 'کوئی ترتیبات دستیاب نہیں',
  hubNoSettingsDesc: 'اس سیٹنگز پینل سے منسلک تمام ماڈیولز فی الحال فیچر کنٹرول سے بند ہیں۔',
  hubReturnDashboard: 'ڈیش بورڈ پر واپس جائیں',
  hubClearCacheConfirm: 'کیا آپ واقعی مقامی کیش اور عارضی سیشن ڈیٹا صاف کرنا چاہتے ہیں؟',
  hubClearCacheSuccess: 'مقامی ایپلیکیشن کیش کامیابی سے صاف کر دیا گیا۔',
  hubClearCacheError: 'کیش صاف کرنے میں ناکامی ہوئی',

  groups: {
    'Academic Structure': 'تعلیمی ڈھانچہ',
    'Staff Management': 'اسٹاف مینجمنٹ',
    'Calendar & Schedules': 'کیلنڈر اور شیڈولز',
    'Attendance Policies': 'حاضری کی پالیسیاں',
    'Admissions & Recruitment': 'داخلہ اور بھرتی',
    'Classroom Configuration': 'کلاس روم ترتیبات',
    'Finance & Accounting Policies': 'مالیاتی و اکاؤنٹنگ پالیسیاں',
    'Notifications & Messaging': 'اطلاعات اور پیغامات',
    'System & Runtime': 'سسٹم اور رن ٹائم',
  },

  sections: {
    categories: {
      title: 'اکیڈمی اقسام',
      description: 'ادارے کی اقسام، نصابی زمرے اور درجہ بندی کا انتظام کریں',
    },
    'branch-categories': {
      title: 'برانچ اور کیمپس اقسام',
      description: 'کیمپس درجہ بندی، شاخوں کی اقسام اور کیمپس دائرہ کار ترتیب دیں',
    },
    'period-sequences': {
      title: 'پیریڈ ترتیب اور نمبر',
      description: 'روزانہ ٹائم ٹیبل کے پیریڈ نمبر اور ترتیب کا انتظام کریں',
    },
    'period-categories': {
      title: 'پیریڈ اقسام',
      description: 'لیکچر سلاٹس، وقفے، نماز کے اوقات اور مطالعہ سیشنز ترتیب دیں',
    },
    'academic-subjects': {
      title: 'نصابی مضامین',
      description: 'نصاب ٹریکنگ کے لیے کتب اور تعلیمی مضامین کا انتظام کریں',
    },
    'grading-policies': {
      title: 'گریڈنگ پالیسی اور GPA اسکیل',
      description: 'گریڈنگ اسکیل، GPA حدود، لیٹر گریڈز اور امتیازات ترتیب دیں',
    },
    'staff-categories': {
      title: 'اسٹاف کیٹیگریز',
      description: 'تدریسی، انتظامی، مالیاتی اور معاون عملے کی درجہ بندی کریں',
    },
    'staff-ranks': {
      title: 'اسٹاف عہدے اور مراتب',
      description: 'ادارہ جاتی درجہ بندی، عہدے اور اساتذہ کی ترجیحات مقرر کریں',
    },
    'staff-recruitment-rules': {
      title: 'بھرتی کے اصول اور کردار',
      description: 'بھرتی کے قواعد، اہلیت اور تنخواہ گریڈ حدود ترتیب دیں',
    },
    'staff-onboarding-approval': {
      title: 'اسٹاف شمولیت کی منظوری',
      description: 'نئے اسٹاف کی رجسٹریشن سے قبل کثیر سطحی منظوری کا عمل مقرر کریں',
    },
    'working-schedules': {
      title: 'اوقات کار اور اقسام',
      description: 'شفٹس، اساتذہ کے اوقات اور ورکنگ شیڈول اقسام کا انتظام کریں',
    },
    'weekly-holidays': {
      title: 'ہفتہ وار تعطیلات',
      description: 'ادارے کی ہفتہ وار چھٹیوں اور مستقل بند دنوں کا انتظام کریں',
    },
    'event-types': {
      title: 'کیلنڈر ایونٹس اور حاضری کے قواعد',
      description: 'ایک ہی جگہ سے ایونٹ اقسام، کیلنڈر ایونٹس اور حاضری بند کے قواعد منظم کریں',
    },
    'default-view': {
      title: 'رجسٹر ویو اور ڈیفالٹس',
      description: 'ڈیفالٹ حاضری رجسٹر تاریخ، رول کال موڈ اور آٹومیشن ترتیب دیں',
    },
    'timing-rules': {
      title: 'حاضری اوقات کی پالیسیاں',
      description: 'تاخیر کی حد، لاک آؤٹ ونڈو، خودکار غیر حاضری اور اوور رائڈ اصول',
    },
    'event-restrictions': {
      title: 'حاضری بند ایونٹس',
      description: 'مقرر کریں کہ کن ایونٹ اقسام اور ایونٹس پر حاضری بند رہے گی',
    },
    'qr-settings': {
      title: 'QR اور اسکینر پالیسیاں',
      description: 'QR کول ڈاؤن، بیج معیاد، آئی ڈی فال بیک اور اسکینر اصول',
    },
    'hardware-devices': {
      title: 'ہارڈویئر آلات اور گیٹ چیک پوائنٹس',
      description: 'حاضری آلات اور انٹری/ایگزٹ چیک پوائنٹس رجسٹر اور ترتیب دیں',
    },
    'admission-settings': {
      title: 'داخلہ پالیسیاں اور فیلڈز',
      description: 'جاری تعلیمی سال، برانچ جینڈر لاک اور فیلڈ نمائش ترتیب دیں',
    },
    'admission-approval-workflow': {
      title: 'داخلہ منظوری کا عمل',
      description: 'طلبہ کے حتمی داخلے سے قبل کثیر مرحلہ منظوری ترتیب دیں',
    },
    'document-types': {
      title: 'دستاویزات کے عنوانات',
      description: 'اسناد، سرٹیفکیٹس اور شناختی دستاویزات کے عنوانات کا انتظام کریں',
    },
    'admission-doc-requirements': {
      title: 'داخلہ دستاویزات کی شرائط',
      description: 'کلاس کے مطابق لازمی داخلہ دستاویزات ترتیب دیں',
    },
    'report-sessions': {
      title: 'روزانہ پیشرفت مطالعہ سیشنز',
      description: 'قرآن اور کتب کے مطابق مطالعہ سیشنز اور اقسام ترتیب دیں',
    },
    'classroom-report-format': {
      title: 'روزانہ پیشرفت رپورٹ ترتیبات',
      description: 'رپورٹ تاریخ، استاد کا حوالہ اور فوٹر فارمیٹ ترتیب دیں',
    },
    'classroom-date-timezone': {
      title: 'کلاس روم تاریخ ٹائم زون',
      description: 'کلاس روم ورک فلو میں ٹائم زون بیجز اور فرق ترتیب دیں',
    },
    'finance-general-policies': {
      title: 'کرنسی اور POS پالیسیاں',
      description: 'ڈیفالٹ کرنسی، الفاظ میں رقم کے قواعد اور رسید سابقے ترتیب دیں',
    },
    'finance-accounts-categories': {
      title: 'آمدنی، اخراجات اور فنڈز',
      description: 'آمدنی/اخراجات کے کھاتے، کیش/بینک اکاؤنٹس، فنڈز اور مالی سال',
    },
    'finance-fee-setup': {
      title: 'فیس ہیڈز اور کلاس شیڈولز',
      description: 'فیس کے عنوانات، ریونیو GL میپنگ اور کلاس فیس شیڈولز',
    },
    'finance-payroll-setup': {
      title: 'تنخواہ ہیڈز اور قواعد',
      description: 'اسٹاف کے الاؤنسز، کٹوتیاں اور معاوضے کے قواعد ترتیب دیں',
    },
    'notification-policies': {
      title: 'اطلاعات کا وقت اور پالیسیاں',
      description: 'ترسیلی تاخیر، خاموش اوقات، ڈپلیکیٹ روک تھام اور دوبارہ کوشش',
    },
    'version-control': {
      title: 'ورژن ریلیزز اور تبدیلیاں',
      description: 'سافٹ ویئر ورژن تاریخ، نوٹس اور ڈپلائمنٹ لاگز دیکھیں',
    },
    'email-templates': {
      title: 'ای میل ٹیمپلیٹس اور میلر',
      description: 'ای میل ٹیمپلیٹ پیش منظر اور ترسیل کی ترتیبات',
    },
    trash: {
      title: 'ری سائیکل بن اور بحالی',
      description: 'حذف شدہ ریکارڈز کا جائزہ لیں اور انہیں واپس بحال کریں',
    },
    system: {
      title: 'سسٹم اور ماحول',
      description: 'پلیٹ فارم ورژن، تشخیص اور مقامی کیش مینیجر',
    },
  },

  systemHealthTitle: 'سرور اور ڈیٹا بیس صحت',
  systemHealthSubtitle: 'بیک اینڈ سروسز کی ریئل ٹائم رفتار اور صحت کی تفصیلات۔',
  systemRefresh: 'ریفریش',
  systemDbLatency: 'ڈیٹا بیس رفتار',
  systemDbEngine: 'انجن',
  systemCachePing: 'ریڈس اور کیش پنگ',
  systemCacheBackend: 'بیک اینڈ',
  systemCeleryBroker: 'سیلری ٹاسک بروکر',
  systemBroker: 'بروکر',
  systemEnvTitle: 'سسٹم ماحول اور بلڈ معلومات',
  systemEnvSubtitle: 'کلائنٹ رن ٹائم بلڈ میٹا ڈیٹا اور ماحولیاتی پیرامیٹرز۔',
};

export default ur;
