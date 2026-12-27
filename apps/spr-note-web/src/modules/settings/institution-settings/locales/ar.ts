const ar = {
  title: 'توقيت وسياسات الإشعارات',
  subtitle:
    'التحكم في مدة انتظار الإشعارات بعد تفعيل المشغل، وساعات الهدوء، والحماية من التكرار، وإعادة المحاولة التلقائية.',
  saving: 'جارٍ الحفظ...',
  saved: 'تم الحفظ',
  resetDefaults: 'إعادة الضبط الافتراضي',
  resetToast: 'تمت استعادة سياسات الإشعارات الافتراضية',
  minutesUnit: 'دقيقة',
  retriesUnit: 'محاولات',

  delaySectionTitle: 'تأخير إرسال المشغل',
  delaySectionDesc:
    'حدد فترة انتظار بعد تفعيل المشغل التلقائي قبل إرسال الإشعارات لتفادي التنبيهات المبكرة أثناء التعديل.',
  delayInputLabel: 'مدة التأخير بعد المشغل',
  delayInputPlaceholder: '0',
  presetInstant: 'فوري',
  presetMinutes: '{{count}} د',
  delayStatusInstant: 'يتم إرسال الإشعارات فور تفعيل المشغل.',
  delayStatusDelayed: 'تنتظر الإشعارات {{count}} دقيقة بعد تفعيل المشغل قبل الإرسال.',

  quietHoursTitle: 'ساعات الهدوء ونافذة التسليم',
  quietHoursDesc:
    'إيقاف التنبيهات غير العاجلة مؤقتاً خلال أوقات الراحة والليل احتراماً لأولياء الأمور والموظفين.',
  quietHoursToggleTitle: 'تفعيل ساعات الهدوء (عدم الإزعاج)',
  quietHoursToggleDesc:
    'الاحتفاظ بتنبيهات SMS وواتساب والبريد الإلكتروني حتى انتهاء فترة الهدوء.',
  quietStartLabel: 'وقت البدء',
  quietEndLabel: 'وقت الانتهاء',

  reliabilityTitle: 'الحماية من التكرار وقواعد إعادة المحاولة',
  reliabilityDesc:
    'منع التنبيهات المتكررة لنفس الحدث وتحديد محاولات الاسترداد لعمليات الإرسال الفاشلة.',
  duplicateWindowLabel: 'نافذة منع التكرار',
  duplicateWindowPlaceholder: '5',
  maxRetriesLabel: 'الحد الأقصى لإعادة المحاولة',
  maxRetriesPlaceholder: '2',
  autoRetryTitle: 'إعادة المحاولة التلقائية عند الفشل',
  autoRetryDesc:
    'إعادة محاولة إرسال رسائل SMS أو واتساب أو البريد الإلكتروني الفاشلة تلقائياً حتى الحد المحدد.',
  digestTitle: 'وضع الملخص للتنبيهات منخفضة الأولوية',
  digestDesc:
    'تجميع الإشعارات المعلوماتية بدلاً من إرسال تنبيه منفصل لكل حدث.',

  localPolicyNote:
    'تُحفظ هذه السياسات محلياً لكل فرع. يتطلب تنفيذ الإرسال المؤجل على الخادم ربط هذه القيم بعامل الإشعارات المجدولة في الخلفية.',

  hubAccessRestricted: 'الوصول مقيّد',
  hubSuperAdminOnlyDesc: 'إعدادات المشرف العام متاحة حصرياً لمشرفي المنصة الرئيسيين.',
  hubNoSettingsTitle: 'لا توجد إعدادات متاحة',
  hubNoSettingsDesc: 'جميع الوحدات المرتبطة بلوحة الإعدادات هذه معطلة حالياً من التحكم في الميزات.',
  hubReturnDashboard: 'العودة إلى لوحة التحكم',
  hubClearCacheConfirm: 'هل أنت متأكد من مسح ذاكرة التخزين المؤقت المحلية وبيانات الجلسة المؤقتة؟',
  hubClearCacheSuccess: 'تم مسح ذاكرة التخزين المؤقت المحلية بنجاح.',
  hubClearCacheError: 'فشل مسح ذاكرة التخزين المؤقت',

  groups: {
    'Academic Structure': 'الهيكل الأكاديمي',
    'Staff Management': 'إدارة الكادر',
    'Calendar & Schedules': 'التقويم والجداول',
    'Attendance Policies': 'سياسات الحضور',
    'Admissions & Recruitment': 'القبول والتوظيف',
    'Classroom Configuration': 'إعدادات الفصول الدراسية',
    'Finance & Accounting Policies': 'السياسات المالية والمحاسبية',
    'Notifications & Messaging': 'الإشعارات والرسائل',
    'System & Runtime': 'النظام وبيئة التشغيل',
  },

  sections: {
    categories: {
      title: 'فئات الأكاديمية',
      description: 'إدارة أنواع المؤسسات وفئات المناهج والتصنيفات',
    },
    'branch-categories': {
      title: 'فئات الفروع والحرم',
      description: 'ضبط تصنيفات الحرم الجامعي وأنواع الفروع ونطاقاتها',
    },
    'period-sequences': {
      title: 'تسلسل الحصص وأرقامها',
      description: 'إدارة ترتيب الحصص اليومية وأسمائها الترتيبية',
    },
    'period-categories': {
      title: 'فئات الحصص',
      description: 'إدارة حصص التدريس والاستراحات وأوقات الصلاة والجلسات',
    },
    'academic-subjects': {
      title: 'مواد المنهج الدراسي',
      description: 'إدارة المواد والكتب الدراسية لمتابعة المنهج',
    },
    'grading-policies': {
      title: 'سياسات التقدير ومقياس GPA',
      description: 'منشئ مقاييس التقدير وحدود المعدلات والتقديرات الحرفية',
    },
    'staff-categories': {
      title: 'فئات الموظفين',
      description: 'ضبط تصنيفات الهيئة التعليمية والإدارية والمالية والمساندة',
    },
    'staff-ranks': {
      title: 'المراتب والمسميات الوظيفية',
      description: 'الهيكل الإداري والمسميات وأولويات الرتب الوظيفية',
    },
    'staff-recruitment-rules': {
      title: 'قواعد التوظيف والأدوار',
      description: 'ضبط معايير التوظيف والمؤهلات ونطاقات الرواتب',
    },
    'staff-onboarding-approval': {
      title: 'موافقة انضمام الموظفين',
      description: 'ضبط الموافقات المتسلسلة قبل تفعيل حسابات الموظفين الجدد',
    },
    'working-schedules': {
      title: 'ساعات العمل وأنواعها',
      description: 'إدارة الورديات التشغيلية ومواعيد عمل الكادر',
    },
    'weekly-holidays': {
      title: 'العطلة الأسبوعية',
      description: 'إدارة أيام الإجازة الأسبوعية والأيام المتكررة',
    },
    'event-types': {
      title: 'أحداث التقويم وقواعد إيقاف الحضور',
      description: 'إدارة أنواع الفعاليات وأحداث التقويم وقواعد إيقاف الحضور من مكان واحد',
    },
    'default-view': {
      title: 'عرض السجل والافتراضيات',
      description: 'ضبط النطاق الافتراضي لسجل الحضور ووضع التحضير والأتمتة',
    },
    'timing-rules': {
      title: 'سياسات أوقات الحضور',
      description: 'ضبط حدود التأخر وفترات الإغلاق والغياب التلقائي والتعديل الإداري',
    },
    'event-restrictions': {
      title: 'أحداث إيقاف الحضور',
      description: 'تحديد أنواع الفعاليات والفعاليات التي توقف تسجيل الحضور تلقائياً',
    },
    'qr-settings': {
      title: 'سياسات QR والماسحات',
      description: 'ضبط فترات الانتظار وصلاحية البطاقة والماسحات المعتمدة',
    },
    'hardware-devices': {
      title: 'الأجهزة وبوابات الدخول',
      description: 'تسجيل أجهزة الحضور وضبط نقاط الدخول والخروج',
    },
    'admission-settings': {
      title: 'سياسات وحقول القبول',
      description: 'ضبط العام الدراسي للقبول وقفل النوع وإظهار الحقول',
    },
    'admission-approval-workflow': {
      title: 'مسار موافقات القبول',
      description: 'ضبط الموافقات متعددة المراحل قبل اعتماد تسجيل الطلاب',
    },
    'document-types': {
      title: 'عناوين المستندات',
      description: 'إدارة عناوين الوثائق والشهادات وإثباتات الهوية',
    },
    'admission-doc-requirements': {
      title: 'متطلبات وثائق القبول',
      description: 'تحديد المستندات الإلزامية للقبول حسب الصف الدراسي',
    },
    'report-sessions': {
      title: 'جلسات التقدم اليومي',
      description: 'إدارة مواضيع الجلسات وفئات التقدم للقرآن والكتب',
    },
    'classroom-report-format': {
      title: 'إعدادات تقرير التقدم اليومي',
      description: 'ضبط عرض التاريخ وإشارة المعلم وتذييل التقارير',
    },
    'classroom-date-timezone': {
      title: 'المنطقة الزمنية للفصول',
      description: 'ضبط شارات وفروق المنطقة الزمنية في سير عمل الفصول',
    },
    'finance-general-policies': {
      title: 'سياسات العملة ونقطة البيع',
      description: 'ضبط العملة الافتراضية وتفقيط المبالغ وبادئة الإيصالات',
    },
    'finance-accounts-categories': {
      title: 'فئات الإيرادات والمصروفات والصناديق',
      description: 'إدارة بنود الدخل والمصروف والحسابات النقدية والبنكية والصناديق',
    },
    'finance-fee-setup': {
      title: 'بنود الرسوم وجداول الصفوف',
      description: 'إدارة بنود الرسوم وربط الحسابات وجداول الرسوم الدراسية',
    },
    'finance-payroll-setup': {
      title: 'بنود الرواتب والبدلات',
      description: 'إدارة البدلات والاستقطاعات وقواعد احتساب الرواتب',
    },
    'notification-policies': {
      title: 'توقيت وسياسات الإشعارات',
      description: 'ضبط تأخير الإرسال وساعات الهدوء ومنع التكرار وإعادة المحاولة',
    },
    'version-control': {
      title: 'الإصدارات وسجل التغييرات',
      description: 'سجل إصدارات النظام وملاحظات التحديثات والنشر',
    },
    'email-templates': {
      title: 'قوالب البريد الإلكتروني',
      description: 'معاينة القوالب وإعدادات إرسال البريد الإلكتروني',
    },
    trash: {
      title: 'سلة المحذوفات والاستعادة',
      description: 'استعراض السجلات المحذوفة مؤقتاً واستعادتها إلى النظام',
    },
    system: {
      title: 'النظام والبيئة',
      description: 'إصدار المنصة وتشخيص الأداء وإدارة الذاكرة المؤقتة',
    },
  },

  systemHealthTitle: 'صحة الخادم وقاعدة البيانات',
  systemHealthSubtitle: 'مؤشرات زمن الاستجابة وصحة الخدمات الخلفية في الوقت الفعلي.',
  systemRefresh: 'تحديث',
  systemDbLatency: 'استجابة قاعدة البيانات',
  systemDbEngine: 'المحرك',
  systemCachePing: 'استجابة Redis والتخزين المؤقت',
  systemCacheBackend: 'الواجهة الخلفية',
  systemCeleryBroker: 'وسيط مهام Celery',
  systemBroker: 'الوسيط',
  systemEnvTitle: 'بيئة النظام ومعلومات البناء',
  systemEnvSubtitle: 'البيانات الوصفية لبناء التطبيق ومعاملات بيئة التشغيل.',
};

export default ar;
