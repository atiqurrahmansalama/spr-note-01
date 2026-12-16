from django.db import migrations


INITIAL_PERIOD_CATEGORIES = [
    {
        "id": "cat_learning",
        "code": "LEARNING",
        "name": "Learning",
        "name_i18n": {
            "en": "Learning",
            "bn": "লার্নিং / পাঠদান",
            "ar": "التعلم والدراسة",
            "ur": "تعلیم / لرننگ",
        },
        "badge": "Learning",
        "description": "Classroom lectures, instruction, and academic study periods",
        "description_i18n": {
            "en": "Classroom lectures, instruction, and academic study periods",
            "bn": "শ্রেণিকক্ষের পাঠদান, লেকচার ও একাডেমিক পড়াশোনার সময়",
            "ar": "المحاضرات الصفية والدروس والفترات الأكاديمية",
            "ur": "کلاس روم لیکچرز، تدریس اور تعلیمی مطالعہ کا وقت",
        },
        "affects_class_attendance": True,
        "is_active": True,
        "order": 1,
    },
    {
        "id": "cat_mutala",
        "code": "MUTALA",
        "name": "Mutala / Self Study",
        "name_i18n": {
            "en": "Mutala / Self Study",
            "bn": "মুতালাআ / স্ব-অধ্যয়ন",
            "ar": "المطالعة والمراجعة",
            "ur": "مطالعہ و تکرار",
        },
        "badge": "Mutala",
        "description": "Guided revision, memorization, and independent study sessions",
        "description_i18n": {
            "en": "Guided revision, memorization, and independent study sessions",
            "bn": "পুনরাবৃত্তি, মুখস্থ ও স্ব-অধ্যয়নের সেশন",
            "ar": "جلسات المراجعة والحفظ والمطالعة الفردية",
            "ur": "دہرائی، حفظ اور خود مطالعہ کا سیشن",
        },
        "affects_class_attendance": True,
        "is_active": True,
        "order": 2,
    },
    {
        "id": "cat_tiffin_break",
        "code": "TIFFIN_BREAK",
        "name": "Tiffin / Break",
        "name_i18n": {
            "en": "Tiffin / Break",
            "bn": "টিফিন / বিরতি",
            "ar": "استراحة الإفطار",
            "ur": "ٹفن / وقفہ",
        },
        "badge": "Tiffin / Break",
        "description": "Mid-day snacks, meal, and refreshment recess interval",
        "description_i18n": {
            "en": "Mid-day snacks, meal, and refreshment recess interval",
            "bn": "খাবার, নাস্তা ও টিফিনের বিরতি",
            "ar": "فترة استراحة الوجبة الخفيفة والغداء",
            "ur": "ناشتے، کھانے اور ریفریشمنٹ کا وقفہ",
        },
        "affects_class_attendance": False,
        "is_active": True,
        "order": 3,
    },
    {
        "id": "cat_nap_rest",
        "code": "NAP_REST",
        "name": "Nap / Rest (Qailulah)",
        "name_i18n": {
            "en": "Nap / Rest (Qailulah)",
            "bn": "বিশ্রাম / কাইলুলা",
            "ar": "القيلولة والراحة",
            "ur": "آرام / قیلولہ",
        },
        "badge": "Nap / Rest",
        "description": "Afternoon rest, Qailulah, and relaxation interval for students",
        "description_i18n": {
            "en": "Afternoon rest, Qailulah, and relaxation interval for students",
            "bn": "দুপুরের বিশ্রাম ও কাইলুলার বিরতি",
            "ar": "فترة الراحة والقيلولة للطلاب",
            "ur": "دوپہر کے آرام اور قیلولہ کا وقفہ",
        },
        "affects_class_attendance": False,
        "is_active": True,
        "order": 4,
    },
    {
        "id": "cat_salat_prayer",
        "code": "SALAT_PRAYER",
        "name": "Salat / Prayer",
        "name_i18n": {
            "en": "Salat / Prayer",
            "bn": "সালাত / নামাজ",
            "ar": "الصلاة",
            "ur": "نماز / صلاۃ",
        },
        "badge": "Salat",
        "description": "Congregational prayer interval (Zuhr, Asr, Maghrib, or Isha)",
        "description_i18n": {
            "en": "Congregational prayer interval (Zuhr, Asr, Maghrib, or Isha)",
            "bn": "জামাতে সালাত আদায়ের বিরতি",
            "ar": "فترة أداء الصلاة جماعة",
            "ur": "باجماعت نماز ادا کرنے کا وقفہ",
        },
        "affects_class_attendance": False,
        "is_active": True,
        "order": 5,
    },
    {
        "id": "cat_assembly_dua",
        "code": "ASSEMBLY_DUA",
        "name": "Assembly & Dua",
        "name_i18n": {
            "en": "Assembly & Dua",
            "bn": "সমাবেশ ও দুআ",
            "ar": "الطابور والدعاء",
            "ur": "اسمبلی اور دعا",
        },
        "badge": "Assembly",
        "description": "Morning assembly, Tarbiyah briefing, and collective Dua slot",
        "description_i18n": {
            "en": "Morning assembly, Tarbiyah briefing, and collective Dua slot",
            "bn": "প্রাতঃসমাবেশ, তারবিয়াত ও সম্মিলিত দুআর সময়",
            "ar": "الطابور الصباحي والتوجيه التربوي والدعاء",
            "ur": "صبح کی اسمبلی، تربیتی بیان اور اجتماعی دعا کا وقت",
        },
        "affects_class_attendance": False,
        "is_active": True,
        "order": 6,
    },
]


def seed_period_categories(apps, schema_editor):
    AcademicInstitution = apps.get_model("core", "AcademicInstitution")
    TenantTaxonomySetting = apps.get_model("core", "TenantTaxonomySetting")

    for inst in AcademicInstitution.objects.all():
        exists = TenantTaxonomySetting.objects.filter(
            institution=inst,
            taxonomy_key="period_categories",
        ).exists()
        if not exists:
            TenantTaxonomySetting.objects.create(
                institution=inst,
                taxonomy_key="period_categories",
                data=INITIAL_PERIOD_CATEGORIES,
                version=1,
            )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0132_classperiodslot_period_name_i18n_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_period_categories, noop_reverse),
    ]
