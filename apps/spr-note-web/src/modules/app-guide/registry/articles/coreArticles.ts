import type { GuideArticle } from '../../types';

export const CORE_GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: 'getting-started-workspace',
    categoryId: 'getting-started',
    routeMatchPrefixes: ['/dashboard'],
    estimatedMinutes: 3,
    path: '/dashboard',
    tags: ['navigation', 'search', 'sidebar', 'dashboard', 'shortcuts'],
    title: {
      en: 'Navigating Your TaleemOS Workspace',
      bn: 'তালিম ওএস ওয়ার্কস্পেস ও নেভিগেশন পরিচিতি',
      ar: 'التنقل داخل مساحة العمل',
      ur: 'ورک اسپیس اور نیویگیشن کا تعارف',
    },
    summary: {
      en: 'Learn how to use the collapsible sidebar, global search (Ctrl+K), quick refresh, and customizable dashboard.',
      bn: 'কলাপ্সিবল সাইডবার, গ্লোবাল সার্চ (Ctrl+K), রিফ্রেশ এবং কাস্টমাইজেবল ড্যাশবোর্ড ব্যবহারের নিয়ম জানুন।',
      ar: 'تعرف على الشريط الجانبي والبحث العام والتحديث ولوحة التحكم القابلة للتخصيص.',
      ur: 'سائیڈ بار، گلوبل سرچ (Ctrl+K)، ریفریش اور کسٹم ڈیش بورڈ کا استعمال سیکھیں۔',
    },
    steps: [
      {
        title: { en: 'Use the Sidebar Modes', bn: 'সাইডবার মোড ব্যবহার করুন', ar: 'أوضاع الشريط الجانبي', ur: 'سائیڈ بار موڈز استعمال کریں' },
        description: {
          en: 'Toggle between full navigation and compact icon-only mode. In icon-only mode, hover over any icon to reveal its submenu flyout.',
          bn: 'ফুল ভিউ ও আইকন-অনলি ভিউয়ের মধ্যে পরিবর্তন করুন। আইকন-অনলি মোডে যেকোনো আইকনে হোভার করলে তার সাবমেনু দেখাবে।',
          ar: 'بدّل بين العرض الكامل وعرض الأيقونات فقط لإظهار القوائم الفرعية عند التمرير.',
          ur: 'فل ویو اور آئیکون ویو کے درمیان تبدیل کریں۔ آئیکون پر ہوور کرنے سے سب مینو کھل جائے گا۔',
        },
      },
      {
        title: { en: 'Quick Jump with Ctrl+K', bn: 'Ctrl+K দিয়ে দ্রুত খুঁজুন', ar: 'البحث السريع باستخدام Ctrl+K', ur: 'Ctrl+K سے فوری تلاش' },
        description: {
          en: 'Press Ctrl+K from anywhere in the app to open inline search and jump directly to any module or page.',
          bn: 'যেকোনো পেজে থাকা অবস্থায় Ctrl+K চেপে ইনলাইন সার্চ খুলে সরাসরি যেকোনো মডিউলে চলে যান।',
          ar: 'اضغط Ctrl+K من أي صفحة للانتقال السريع إلى أي وحدة.',
          ur: 'کسی بھی صفحے سے Ctrl+K دبا کر کسی بھی ماڈیول میں فوراً جائیں۔',
        },
      },
      {
        title: { en: 'Customize Dashboard Layout', bn: 'ড্যাশবোর্ড লেআউট কাস্টমাইজ করুন', ar: 'تخصيص لوحة التحكم', ur: 'ڈیش بورڈ لے آؤٹ کسٹمائز کریں' },
        description: {
          en: 'Open the dashboard menu to configure grid layout or toggle widgets. Super Admins can preview Desktop, Tablet, and Mobile layouts directly on the page.',
          bn: 'ড্যাশবোর্ড মেনু থেকে উইজেট অন/অফ ও গ্রিড সাজান। সুপার অ্যাডমিন পেজের উপরেই ডেস্কটপ, ট্যাবলেট ও মোবাইল ভিউ সেট করতে পারেন।',
          ar: 'افتح قائمة لوحة التحكم لترتيب البطاقات وإدارة العرض لسطح المكتب والجهاز اللوحي والهاتف.',
          ur: 'ڈیش بورڈ مینو سے وجٹس اور گرڈ ترتیب دیں۔ سپر ایڈمن ڈیسک ٹاپ، ٹیبلٹ اور موبائل ویو سیٹ کر سکتے ہیں۔',
        },
      },
    ],
  },
  {
    id: 'academy-structure',
    categoryId: 'academy',
    routeMatchPrefixes: ['/academy-profile', '/academy/campus-profile', '/academy/classes-sections', '/academy/periods', '/academy/calendar-events'],
    estimatedMinutes: 4,
    path: '/academy/classes-sections',
    tags: ['institution', 'branch', 'department', 'class', 'section', 'period', 'calendar'],
    title: {
      en: 'Setting Up Classes, Periods & Academic Calendar',
      bn: 'শ্রেণি, পিরিয়ড স্লট ও একাডেমিক ক্যালেন্ডার সেটআপ',
      ar: 'إعداد الصفوف والحصص والتقويم الدراسي',
      ur: 'کلاسز، پیریڈز اور تعلیمی کیلنڈر کی ترتیب',
    },
    summary: {
      en: 'Build a clean academic foundation connecting departments, classes, sections, period slots, and holidays.',
      bn: 'বিভাগ, শ্রেণি, শাখা, পিরিয়ড স্লট ও ছুটির দিনগুলো সমন্বিতভাবে কনফিগার করুন।',
      ar: 'أنشئ بنية دراسية متكاملة تربط الأقسام والصفوف والشعب والحصص والإجازات.',
      ur: 'شعبہ، کلاس، سیکشن، پیریڈ سلاٹس اور چھٹیوں کا مربوط ڈھانچہ بنائیں۔',
    },
    steps: [
      {
        title: { en: 'Create Academic Hierarchy', bn: 'একাডেমিক কাঠামো তৈরি করুন', ar: 'إنشاء الهيكل الأكاديمي', ur: 'تعلیمی ڈھانچہ بنائیں' },
        description: {
          en: 'Add Departments, Classes, Sections, and optional Groups in Classes & Sections.',
          bn: 'Classes & Sections পেজ থেকে বিভাগ, শ্রেণি, শাখা এবং প্রয়োজন অনুযায়ী গ্রুপ তৈরি করুন।',
          ar: 'أضف الأقسام والصفوف والشعب والمجموعات من صفحة الصفوف والشعب.',
          ur: 'کلاسز اور سیکشنز کے صفحے سے شعبے، کلاسز، سیکشنز اور گروپس شامل کریں۔',
        },
        actionLabel: { en: 'Open Classes & Sections', bn: 'শ্রেণি ও শাখা খুলুন', ar: 'فتح الصفوف والشعب', ur: 'کلاسز کھولیں' },
        actionPath: '/academy/classes-sections',
      },
      {
        title: { en: 'Configure Period Slots & Curriculum', bn: 'পিরিয়ড ও কারিকুলাম কনফিগার করুন', ar: 'إعداد الحصص والمناهج', ur: 'پیریڈز اور نصاب ترتیب دیں' },
        description: {
          en: 'Define daily periods (1st Period, 2nd Period...) and link curriculum books so Class Attendance and Lesson Plans stay synchronized.',
          bn: 'দৈনিক পিরিয়ড (1st, 2nd...) ও কারিকুলাম বই যুক্ত করুন যাতে ক্লাস হাজিরা ও দৈনিক পাঠ স্বয়ংক্রিয়ভাবে সিঙ্ক থাকে।',
          ar: 'حدد الحصص اليومية واربط الكتب لضمان مزامنة الحضور وخطط الدروس.',
          ur: 'روزانہ پیریڈز اور کتابیں شامل کریں تاکہ حاضری اور اسباق سنک رہیں۔',
        },
        actionLabel: { en: 'Open Curriculum & Routine', bn: 'কারিকুলাম ও রুটিন খুলুন', ar: 'فتح المنهج والجدول', ur: 'نصاب و روٹین کھولیں' },
        actionPath: '/academy/periods',
      },
    ],
  },
  {
    id: 'classroom-progress-lessons',
    categoryId: 'classroom',
    routeMatchPrefixes: ['/studies/'],
    estimatedMinutes: 5,
    path: '/studies/daily-progress/quran',
    tags: ['daily progress', 'lesson', 'assessment', 'quran', 'book', 'report', 'mistakes', 'stucks'],
    title: {
      en: 'Daily Progress, Lessons & Student Assessments',
      bn: 'দৈনিক প্রগ্রেস, পাঠ পরিকল্পনা ও শিক্ষার্থী মূল্যায়ন',
      ar: 'التقدم اليومي والدروس وتقييم الطلاب',
      ur: 'روزانہ پیشرفت، اسباق اور طلبہ کا جائزہ',
    },
    summary: {
      en: 'Record Quran or Book recitation progress, track mistakes and stucks, assign daily lessons, and export progress reports.',
      bn: 'কুরআন বা বইয়ের দৈনিক পড়া, ভুল ও আটকা হিসাব, পাঠ বরাদ্দ এবং প্রগ্রেস রিপোর্ট এক্সপোর্ট করার সম্পূর্ণ গাইড।',
      ar: 'سجل تقدم القرآن والكتب وتابع الأخطاء والتلعثم وصدّر تقارير التقدم.',
      ur: 'قرآن یا کتاب کی پیشرفت، غلطیاں اور اٹکن درج کریں اور رپورٹس ایکسپورٹ کریں۔',
    },
    steps: [
      {
        title: { en: 'Select Student & Session', bn: 'শিক্ষার্থী ও সেশন নির্বাচন করুন', ar: 'اختر الطالب والحصة', ur: 'طالب علم اور سیشن منتخب کریں' },
        description: {
          en: 'Pick Student and Session directly on the top row. Click More Filters whenever you want to adjust the Date or narrow by Department/Class/Section.',
          bn: 'প্রথম লাইনেই শিক্ষার্থী ও সেশন বেছে নিন। তারিখ বা বিভাগ/শ্রেণি/শাখা পরিবর্তন করতে More Filters খুলুন।',
          ar: 'اختر الطالب والحصة من الصف العلوي وافتح المزيد من الفلاتر لتغيير التاريخ أو الصف.',
          ur: 'اوپری قطار سے طالب علم اور سیشن منتخب کریں اور تاریخ یا کلاس کے لیے More Filters کھولیں۔',
        },
        actionLabel: { en: 'Open Daily Progress', bn: 'দৈনিক প্রগ্রেস খুলুন', ar: 'فتح التقدم اليومي', ur: 'روزانہ پیشرفت کھولیں' },
        actionPath: '/studies/daily-progress/quran',
      },
      {
        title: { en: 'Manage Daily Lessons & Assessments', bn: 'দৈনিক পাঠ ও মূল্যায়ন পরিচালনা', ar: 'إدارة الدروس والتقييم', ur: 'اسباق اور جائزہ کا انتظام' },
        description: {
          en: 'Assign daily sabaq plans per period, carry forward previous lessons with auto-advancing pages, and grade recitation and homework scores.',
          bn: 'পিরিয়ড অনুযায়ী দৈনিক সবক দিন, আগের পাঠ অটো-অ্যাডভান্স করে কপি করুন এবং পাঠ ও বাড়ির কাজের নম্বর দিন।',
          ar: 'أسند خطط الدروس اليومية وقيّم الأداء والواجبات لكل حصة.',
          ur: 'ہر پیریڈ کے لیے سبق دیں، پچھلا سبق کاپی کریں اور نمبر درج کریں۔',
        },
        actionLabel: { en: 'Open Lesson Management', bn: 'পাঠ ব্যবস্থাপনা খুলুন', ar: 'فتح إدارة الدروس', ur: 'سبق مینجمنٹ کھولیں' },
        actionPath: '/studies/lesson-management',
      },
    ],
    faqs: [
      {
        id: 'faq-offline-progress',
        question: {
          en: 'Are my daily reports saved if internet disconnects?',
          bn: 'ইন্টারনেট চলে গেলে কি আমার প্রগ্রেস রিপোর্ট সেভ থাকবে?',
          ar: 'هل تحفظ التقارير عند انقطاع الإنترنت؟',
          ur: 'انٹرنیٹ بند ہونے پر کیا رپورٹس محفوظ رہیں گی؟',
        },
        answer: {
          en: 'Yes. TaleemOS stores unsynced entries locally in your tenant-isolated cache and automatically syncs once connectivity returns.',
          bn: 'হ্যাঁ। তালিম ওএস অফলাইন এন্ট্রিগুলো লোকাল ক্যাশে নিরাপদে সংরক্ষণ করে এবং ইন্টারনেট ফিরলে স্বয়ংক্রিয়ভাবে সিঙ্ক করে।',
          ar: 'نعم، يتم حفظ السجلات محلياً ومزامنتها تلقائياً عند عودة الاتصال.',
          ur: 'جی ہاں، آف لائن اندراجات مقامی طور پر محفوظ ہو جاتے ہیں اور انٹرنیٹ آتے ہی خود بخود سنک ہو جاتے ہیں۔',
        },
      },
    ],
  },
  {
    id: 'attendance-and-qr',
    categoryId: 'attendance',
    routeMatchPrefixes: ['/attendance/'],
    estimatedMinutes: 4,
    path: '/attendance/students/monthly-matrix',
    tags: ['attendance', 'qr', 'offline', 'sync', 'staff', 'residential', 'entry', 'exit'],
    title: {
      en: 'Class, Staff, Residential & QR Attendance',
      bn: 'ক্লাস, স্টাফ, আবাসিক ও কিউআর হাজিরা',
      ar: 'حضور الفصول والموظفين والسكن وQR',
      ur: 'کلاس، عملہ، رہائشی اور کیو آر حاضری',
    },
    summary: {
      en: 'Mark attendance rapidly across sheets or QR terminals with full offline outbox synchronization and analytics.',
      bn: 'দ্রুত হাজিরা শিট বা কিউআর স্ক্যানার দিয়ে হাজিরা নিন এবং অফলাইন আউটবক্স সিঙ্ক ও অ্যানালিটিক্স ব্যবহার করুন।',
      ar: 'سجل الحضور بسرعة عبر الجداول أو الماسح الضوئي مع مزامنة كاملة دون اتصال.',
      ur: 'شیٹس یا کیو آر اسکینر کے ذریعے فوری حاضری لگائیں اور آف لائن سنک استعمال کریں۔',
    },
    steps: [
      {
        title: { en: 'Mark Attendance or Launch Fullscreen Mode', bn: 'হাজিরা নিন বা ফুলস্ক্রিন চালু করুন', ar: 'تسجيل الحضور أو ملء الشاشة', ur: 'حاضری لگائیں یا فل اسکرین کھولیں' },
        description: {
          en: 'Click "Take Attendance" to enter fullscreen editing mode. Right-click any cell for Attendance Details or Admin Override.',
          bn: 'Take Attendance বাটনে ক্লিক করে দ্রুত মার্কিং শুরু করুন। যেকোনো সেলে রাইট-ক্লিক করে বিস্তারিত বা অ্যাডমিন ওভাররাইড করুন।',
          ar: 'اضغط على تسجيل الحضور للبدء، وانقر بزر الفأرة الأيمن للتفاصيل أو التعديل الإداري.',
          ur: 'حاضری شروع کرنے کے لیے Take Attendance دبائیں اور تفصیلات کے لیے سیل پر رائٹ کلک کریں۔',
        },
        actionLabel: { en: 'Open Class Attendance', bn: 'ক্লাস হাজিরা খুলুন', ar: 'فتح حضور الفصول', ur: 'کلاس حاضری کھولیں' },
        actionPath: '/attendance/students/monthly-matrix',
      },
      {
        title: { en: 'Offline Queue & Sync to DB', bn: 'অফলাইন কিউ ও Sync to DB', ar: 'المزامنة مع قاعدة البيانات', ur: 'آف لائن سنک' },
        description: {
          en: 'When marks are recorded offline, the amber Sync to DB button appears automatically. Clicking it uploads all queued records and hides cleanly once synced.',
          bn: 'অফলাইনে হাজিরা নেওয়া হলে Sync to DB বাটন দেখাবে। সিঙ্ক সম্পন্ন হলে বাটনটি স্বয়ংক্রিয়ভাবে হাইড হয়ে যাবে।',
          ar: 'عند التسجيل دون اتصال يظهر زر المزامنة تلقائياً ويختفي فور اكتمال الرفع.',
          ur: 'آف لائن حاضری پر Sync to DB بٹن ظاہر ہوتا ہے اور مکمل ہونے پر خود بخود چھپ جاتا ہے۔',
        },
      },
    ],
  },
  {
    id: 'examinations-guide',
    categoryId: 'examinations',
    routeMatchPrefixes: ['/examinations/'],
    estimatedMinutes: 3,
    path: '/examinations/schedules',
    tags: ['exam', 'admit card', 'seat plan', 'marksheet', 'tabulation', 'nazira'],
    title: {
      en: 'Exam Schedules, Admit Cards & Tabulation',
      bn: 'পরীক্ষার রুটিন, প্রবেশপত্র ও ট্যাবুলেশন শিট',
      ar: 'جداول الاختبارات وبطاقات الدخول والنتائج',
      ur: 'امتحانی شیڈول، رول نمبر سلپ اور رزلٹ شیٹ',
    },
    summary: {
      en: 'Manage exam schedules, hall logistics, mark entry, tabulation ledgers, and Nazira/Tajwid sheets.',
      bn: 'পরীক্ষার সময়সূচি, হল প্ল্যানিং, নম্বর এন্ট্রি, ট্যাবুলেশন ও নাজেরা/তাজবিদ শিট পরিচালনা করুন।',
      ar: 'أدر جداول الاختبارات وتوزيع القاعات وإدخال الدرجات وكشوف النتائج.',
      ur: 'امتحانی شیڈول، ہال پلاننگ، نمبر اندراج اور نتائج کا انتظام کریں۔',
    },
    steps: [
      {
        title: { en: 'Schedule & Hall Logistics', bn: 'রুটিন ও হল ব্যবস্থাপনা', ar: 'الجدول والقاعات', ur: 'شیڈول اور ہال انتظام' },
        description: {
          en: 'Create exam routines first, then generate Admit Cards, Seat Plans, and Desk Slips in one click.',
          bn: 'প্রথমে পরীক্ষার রুটিন তৈরি করুন, এরপর এক ক্লিকেই প্রবেশপত্র, আসন বিন্যাস ও ডেস্ক স্লিপ জেনারেট করুন।',
          ar: 'أنشئ جدول الاختبار أولاً ثم أصدر بطاقات الدخول وتوزيع المقاعد.',
          ur: 'پہلے امتحانی شیڈول بنائیں اور پھر رول نمبر سلپس اور سیٹ پلان تیار کریں۔',
        },
        actionLabel: { en: 'Open Exam Schedules', bn: 'পরীক্ষার রুটিন খুলুন', ar: 'فتح جداول الاختبارات', ur: 'امتحانی شیڈول کھولیں' },
        actionPath: '/examinations/schedules',
      },
    ],
  },
  {
    id: 'finance-guide',
    categoryId: 'finance',
    routeMatchPrefixes: ['/finance/'],
    estimatedMinutes: 4,
    path: '/finance',
    tags: ['income', 'expense', 'invoice', 'receipt', 'voucher', 'payroll', 'ledger'],
    title: {
      en: 'Income POS, Invoicing & Expense Management',
      bn: 'ইনকাম পিওএস, ইনভয়েস ও ব্যয় ব্যবস্থাপনা',
      ar: 'التحصيل والفواتير وإدارة المصروفات',
      ur: 'آمدنی، انوائسنگ اور اخراجات کا انتظام',
    },
    summary: {
      en: 'Collect student fees and institutional incomes with QR-verified receipts, run batch invoicing, and record expense vouchers.',
      bn: 'কিউআর-যুক্ত মানি রিসিটসহ ফি ও আয় সংগ্রহ, ইনভয়েসিং এবং ব্যয় ভাউচার পরিচালনা করুন।',
      ar: 'حصّل الرسوم بإيصالات موثقة برمز QR وأصدر الفواتير وسجل المصروفات.',
      ur: 'کیو آر رسیدوں کے ساتھ فیس وصول کریں، انوائسز بنائیں اور اخراجات درج کریں۔',
    },
    steps: [
      {
        title: { en: 'Collect Fees & Issue Money Receipts', bn: 'ফি সংগ্রহ ও মানি রিসিট ইস্যু', ar: 'تحصيل الرسوم وإصدار الإيصالات', ur: 'فیس وصولی اور رسید جاری کرنا' },
        description: {
          en: 'Transaction IDs are generated securely by the backend. Preview and print QR-verifiable receipts instantly.',
          bn: 'ট্রানজেকশন আইডি ব্যাকএন্ড থেকে স্বয়ংক্রিয়ভাবে তৈরি হয়। সাথে সাথে কিউআর কোডসহ রিসিট প্রিভিউ ও প্রিন্ট করুন।',
          ar: 'يتم توليد أرقام المعاملات تلقائياً من الخادم مع إيصالات موثقة برمز QR.',
          ur: 'ٹرانزیکشن آئی ڈی خودکار طریقے سے سرور سے بنتی ہے اور کیو آر رسید پرنٹ کی جا سکتی ہے۔',
        },
        actionLabel: { en: 'Open Finance Hub', bn: 'ফাইন্যান্স খুলুন', ar: 'فتح المالية', ur: 'فنانس کھولیں' },
        actionPath: '/finance',
      },
    ],
  },
  {
    id: 'notifications-and-settings',
    categoryId: 'notifications',
    routeMatchPrefixes: ['/app-management/notifications', '/preferences'],
    estimatedMinutes: 3,
    path: '/app-management/notifications',
    tags: ['notification', 'template', 'trigger', 'sound', 'theme', 'font', 'language', 'rtl'],
    title: {
      en: 'Notifications, Templates & Multilingual Preferences',
      bn: 'নোটিফিকেশন, টেমপ্লেট ও ৪-ভাষা সেটিংস',
      ar: 'الإشعارات والقوالب وإعدادات اللغة',
      ur: 'اطلاعات، ٹیمپلیٹس اور زبان کی ترتیبات',
    },
    summary: {
      en: 'Configure alert templates across EN/BN/AR/UR, control trigger channels, and personalize theme, fonts, and RTL layout.',
      bn: 'চার ভাষায় নোটিফিকেশন টেমপ্লেট, ট্রিগার চ্যানেল এবং থিম, ফন্ট ও RTL সেটিংস পরিচালনা করুন।',
      ar: 'إعداد قوالب التنبيهات بأربع لغات وتخصيص المظهر والخطوط واتجاه RTL.',
      ur: 'چار زبانوں میں ٹیمپلیٹس، ٹرگر چینلز، تھیم اور فونٹس ترتیب دیں۔',
    },
    steps: [
      {
        title: { en: 'Personalize Theme & Fonts', bn: 'থিম ও ফন্ট কাস্টমাইজ করুন', ar: 'تخصيص المظهر والخطوط', ur: 'تھیم اور فونٹس منتخب کریں' },
        description: {
          en: 'Open Preferences to choose Light/Dark mode, color palette, and independent fonts for English, Bengali, Arabic, and Urdu.',
          bn: 'প্রেফারেন্স থেকে লাইট/ডার্ক মোড, কালার প্যালেট এবং ইংরেজি, বাংলা, আরবি ও উর্দুর জন্য আলাদা ফন্ট নির্ধারণ করুন।',
          ar: 'افتح التفضيلات لاختيار الوضع والألوان وخطوط مستقلة لكل لغة.',
          ur: 'ترجیحات سے تھیم، رنگ اور ہر زبان کے لیے الگ فونٹ منتخب کریں۔',
        },
        actionLabel: { en: 'Open Preferences', bn: 'প্রেফারেন্স খুলুন', ar: 'فتح التفضيلات', ur: 'ترجیحات کھولیں' },
        actionPath: '/preferences',
      },
    ],
  },
];
