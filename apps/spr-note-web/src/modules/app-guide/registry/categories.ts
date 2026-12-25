import {
  AcademicCapIcon,
  BanknotesIcon,
  BellIcon,
  BookOpenIcon,
  BuildingOfficeIcon,
  HomeIcon,
  MatrixIcon,
  SettingsIcon,
  SparklesIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import type { GuideCategory, OnboardingChecklistItem } from '../types';

export const GUIDE_CATEGORIES: GuideCategory[] = [
  {
    id: 'getting-started',
    title: {
      en: 'Getting Started',
      bn: 'শুরু করার নির্দেশিকা',
      ar: 'البدء السريع',
      ur: 'آغاز کار',
    },
    description: {
      en: 'First steps for setting up your TaleemOS workspace and navigation.',
      bn: 'তালিম ওএস ওয়ার্কস্পেস চালু ও নেভিগেশনের প্রাথমিক ধাপসমূহ।',
      ar: 'الخطوات الأولى لإعداد مساحة العمل والتنقل في النظام.',
      ur: 'ورک اسپیس ترتیب دینے اور نیویگیشن کے ابتدائی مراحل۔',
    },
    icon: SparklesIcon,
    order: 1,
  },
  {
    id: 'academy',
    title: {
      en: 'Institution & Campus',
      bn: 'প্রতিষ্ঠান ও ক্যাম্পাস',
      ar: 'المؤسسة والحرم',
      ur: 'ادارہ اور کیمپس',
    },
    description: {
      en: 'Profile, branches, academic years, calendar, classes, and routines.',
      bn: 'প্রোফাইল, শাখা, শিক্ষাবর্ষ, ক্যালেন্ডার, শ্রেণি ও রুটিন ব্যবস্থাপনা।',
      ar: 'الملف التعريفي والفروع والأعوام الدراسية والتقويم والصفوف.',
      ur: 'پروفائل، برانچز، تعلیمی سال، کیلنڈر، کلاسز اور روٹین۔',
    },
    icon: BuildingOfficeIcon,
    order: 2,
  },
  {
    id: 'classroom',
    title: {
      en: 'Academic & Classroom',
      bn: 'একাডেমিক ও শ্রেণিকক্ষ',
      ar: 'الدراسة والفصول',
      ur: 'تعلیمی و کلاس روم',
    },
    description: {
      en: 'Daily lessons, student assessments, Quran/book progress, and reports.',
      bn: 'দৈনিক পাঠ, মূল্যায়ন, কুরআন/বই প্রগ্রেস এবং রিপোর্ট ব্যবস্থাপনা।',
      ar: 'الدروس اليومية والتقييم وتقدم الحفظ والدروس والتقارير.',
      ur: 'روزانہ اسباق، جائزہ، قرآن/کتاب پیشرفت اور رپورٹس۔',
    },
    icon: BookOpenIcon,
    order: 3,
  },
  {
    id: 'attendance',
    title: {
      en: 'Attendance & Gate',
      bn: 'হাজিরা ও প্রবেশ-প্রস্থান',
      ar: 'الحضور والبوابة',
      ur: 'حاضری اور گیٹ',
    },
    description: {
      en: 'Class, residential, staff daily attendance, QR check-in, and offline sync.',
      bn: 'ক্লাস, আবাসিক ও স্টাফ হাজিরা, কিউআর স্ক্যান এবং অফলাইন সিঙ্ক।',
      ar: 'حضور الفصول والسكن والموظفين ومسح QR والمزامنة.',
      ur: 'کلاس، رہائشی و عملہ حاضری، کیو آر اسکین اور آف لائن سنک۔',
    },
    icon: MatrixIcon,
    order: 4,
  },
  {
    id: 'examinations',
    title: {
      en: 'Examinations & Results',
      bn: 'পরীক্ষা ও ফলাফল',
      ar: 'الاختبارات والنتائج',
      ur: 'امتحانات اور نتائج',
    },
    description: {
      en: 'Exam routines, admit cards, seat planning, tabulation, and transcripts.',
      bn: 'পরীক্ষার রুটিন, প্রবেশপত্র, আসন বিন্যাস, ট্যাবুলেশন ও ট্রান্সক্রিপ্ট।',
      ar: 'جداول الاختبارات وبطاقات الدخول وتوزيع المقاعد والنتائج.',
      ur: 'امتحانی شیڈول، رول نمبر سلپ، سیٹ پلان اور نتائج۔',
    },
    icon: AcademicCapIcon,
    order: 5,
  },
  {
    id: 'finance',
    title: {
      en: 'Finance & Accounts',
      bn: 'অর্থ ও হিসাবরক্ষণ',
      ar: 'المالية والحسابات',
      ur: 'مالیات اور اکاؤنٹس',
    },
    description: {
      en: 'Income POS, invoices, money receipts, expense vouchers, and ledger.',
      bn: 'ইনকাম পিওএস, ইনভয়েস, মানি রিসিট, ব্যয় ভাউচার ও জেনারেল লেজার।',
      ar: 'تحصيل الرسوم والفواتير والإيصالات والمصروفات ودفتر الأستاذ.',
      ur: 'آمدنی پی او ایس، انوائسز، رسیدیں، اخراجات اور لیجر۔',
    },
    icon: BanknotesIcon,
    order: 6,
  },
  {
    id: 'people',
    title: {
      en: 'Students, Staff & Guardians',
      bn: 'শিক্ষার্থী, স্টাফ ও অভিভাবক',
      ar: 'الطلاب والموظفون وأولياء الأمور',
      ur: 'طلبہ، عملہ اور سرپرست',
    },
    description: {
      en: 'Admissions, onboarding, staff duties, and guardian portal credentials.',
      bn: 'ভর্তি, অনবোর্ডিং, দায়িত্ব বণ্টন এবং অভিভাবক পোর্টাল ব্যবস্থাপনা।',
      ar: 'القبول والتعيين والمهام وبوابة أولياء الأمور.',
      ur: 'داخلہ، آن بورڈنگ، فرائض اور سرپرست پورٹل۔',
    },
    icon: TeacherIcon,
    order: 7,
  },
  {
    id: 'residential',
    title: {
      en: 'Hostel & Residential',
      bn: 'হোস্টেল ও আবাসিক',
      ar: 'السكن الداخلي',
      ur: 'ہوسٹل اور رہائش',
    },
    description: {
      en: 'Buildings, rooms, bed allocation, and residential checkpoints.',
      bn: 'ভবন, কক্ষ, সিট বরাদ্দ এবং আবাসিক হাজিরা চেকপয়েন্ট।',
      ar: 'المباني والغرف وتوزيع الأسرة ونقاط التحقق.',
      ur: 'عمارتیں، کمرے، بیڈ الاٹمنٹ اور رہائشی چیک پوائنٹس۔',
    },
    icon: HomeIcon,
    order: 8,
  },
  {
    id: 'notifications',
    title: {
      en: 'Notifications & Messaging',
      bn: 'নোটিফিকেশন ও বার্তা',
      ar: 'الإشعارات والرسائل',
      ur: 'اطلاعات اور پیغامات',
    },
    description: {
      en: 'In-app inbox, announcements, multilingual templates, and trigger rules.',
      bn: 'ইন-অ্যাপ ইনবক্স, ঘোষণা, বহুভাষিক টেমপ্লেট ও ট্রিগার রুলস।',
      ar: 'صندوق الإشعارات والإعلانات والقوالب متعددة اللغات.',
      ur: 'ان-ایپ ان باکس، اعلانات، کثیر لسانی ٹیمپلیٹس اور رولز۔',
    },
    icon: BellIcon,
    order: 9,
  },
  {
    id: 'settings',
    title: {
      en: 'Settings & Administration',
      bn: 'সেটিংস ও অ্যাডমিনিস্ট্রেশন',
      ar: 'الإعدادات والإدارة',
      ur: 'سیٹنگز اور انتظامیہ',
    },
    description: {
      en: 'Themes, fonts, 4-language setup, permissions, and feature controls.',
      bn: 'থিম, ফন্ট, ৪-ভাষা সেটআপ, পারমিশন ও ফিচার কন্ট্রোল।',
      ar: 'السمات والخطوط واللغات والصلاحيات والتحكم بالميزات.',
      ur: 'تھیمز، فونٹس، زبانیں، اختیارات اور فیچر کنٹرول۔',
    },
    icon: SettingsIcon,
    order: 10,
  },
];

export const ONBOARDING_CHECKLIST: OnboardingChecklistItem[] = [
  {
    id: 'setup-profile',
    title: {
      en: 'Configure Academy Profile & Branding',
      bn: 'প্রতিষ্ঠানের প্রোফাইল ও লোগো সেটআপ করুন',
      ar: 'إعداد ملف المؤسسة والهوية',
      ur: 'ادارے کا پروفائل اور برانڈنگ ترتیب دیں',
    },
    description: {
      en: 'Add institution name, logo, address, and contact details for official reports.',
      bn: 'রিপোর্ট ও রিসিটের জন্য প্রতিষ্ঠানের নাম, লোগো, ঠিকানা ও যোগাযোগের তথ্য যুক্ত করুন।',
      ar: 'أضف اسم المؤسسة والشعار والعنوان وبيانات التواصل للتقارير الرسمية.',
      ur: 'رپورٹس اور رسیدوں کے لیے ادارے کا نام، لوگو اور پتہ شامل کریں۔',
    },
    path: '/academy-profile',
  },
  {
    id: 'setup-calendar',
    title: {
      en: 'Set Academic Year & Weekly Holidays',
      bn: 'শিক্ষাবর্ষ ও সাপ্তাহিক ছুটি নির্ধারণ করুন',
      ar: 'تحديد العام الدراسي والإجازات الأسبوعية',
      ur: 'تعلیمی سال اور ہفتہ وار چھٹیاں مقرر کریں',
    },
    description: {
      en: 'Create the active academic year and mark official holidays so attendance calculates accurately.',
      bn: 'সঠিক হাজিরা হিসাবের জন্য সক্রিয় শিক্ষাবর্ষ ও ছুটির দিনগুলো নির্ধারণ করুন।',
      ar: 'أنشئ العام الدراسي النشط وحدد الإجازات لضمان دقة حساب الحضور.',
      ur: 'درست حاضری حساب کے لیے تعلیمی سال اور چھٹیاں مقرر کریں۔',
    },
    path: '/academy/calendar-events',
  },
  {
    id: 'setup-classes',
    title: {
      en: 'Create Departments, Classes & Sections',
      bn: 'বিভাগ, শ্রেণি ও শাখা তৈরি করুন',
      ar: 'إنشاء الأقسام والصفوف والشعب',
      ur: 'شعبے، کلاسز اور سیکشنز بنائیں',
    },
    description: {
      en: 'Build your academic hierarchy before admitting students or assigning lessons.',
      bn: 'শিক্ষার্থী ভর্তি ও পাঠ বরাদ্দের আগে একাডেমিক কাঠামো তৈরি করুন।',
      ar: 'أنشئ الهيكل الدراسي قبل تسجيل الطلاب أو إسناد الدروس.',
      ur: 'طلبہ کے داخلے اور اسباق سے پہلے تعلیمی ڈھانچہ تیار کریں۔',
    },
    path: '/academy/classes-sections',
  },
  {
    id: 'setup-periods',
    title: {
      en: 'Configure Period Slots & Curriculum Books',
      bn: 'পিরিয়ড স্লট ও কারিকুলাম বই যুক্ত করুন',
      ar: 'إعداد الحصص الدراسية والكتب',
      ur: 'پیریڈ سلاٹس اور نصابی کتابیں شامل کریں',
    },
    description: {
      en: 'Define daily periods and attach subjects/books for routine attendance and lesson plans.',
      bn: 'দৈনিক হাজিরা ও পাঠ পরিকল্পনার জন্য পিরিয়ড ও বইসমূহ নির্ধারণ করুন।',
      ar: 'حدد الحصص اليومية والكتب للحضور وخطط الدروس.',
      ur: 'روزانہ حاضری اور سبق منصوبے کے لیے پیریڈز اور کتابیں مقرر کریں۔',
    },
    path: '/academy/periods',
  },
  {
    id: 'setup-people',
    title: {
      en: 'Onboard Staff & Admit Students',
      bn: 'শিক্ষক-স্টাফ ও শিক্ষার্থী যুক্ত করুন',
      ar: 'إضافة الموظفين وتسجيل الطلاب',
      ur: 'عملہ اور طلبہ شامل کریں',
    },
    description: {
      en: 'Register teachers and enroll students into their respective classes and sections.',
      bn: 'শিক্ষকদের তালিকাভুক্ত করুন এবং শিক্ষার্থীদের সংশ্লিষ্ট শ্রেণি ও শাখায় ভর্তি করুন।',
      ar: 'سجل المعلمين وألحق الطلاب بصفوفهم وشعبهم.',
      ur: 'اساتذہ کو رجسٹر کریں اور طلبہ کو متعلقہ کلاسوں میں داخل کریں۔',
    },
    path: '/students/admission',
  },
  {
    id: 'setup-appearance',
    title: {
      en: 'Customize Language, Font & Theme',
      bn: 'ভাষা, ফন্ট ও থিম কাস্টমাইজ করুন',
      ar: 'تخصيص اللغة والخط والمظهر',
      ur: 'زبان، فونٹ اور تھیم منتخب کریں',
    },
    description: {
      en: 'Select preferred theme palette, language (EN/BN/AR/UR), and typography per language.',
      bn: 'পছন্দের থিম কালার, ভাষা এবং প্রতি ভাষার জন্য উপযুক্ত ফন্ট নির্বাচন করুন।',
      ar: 'اختر لوحة الألوان واللغة والخط المناسب لكل لغة.',
      ur: 'اپنی پسند کی تھیم، زبان اور فونٹ منتخب کریں۔',
    },
    path: '/preferences',
  },
];
