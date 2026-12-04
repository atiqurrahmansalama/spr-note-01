from django.db import migrations


def backfill_report_placements(apps, schema_editor):
    StudentDailyReport = apps.get_model('core', 'StudentDailyReport')
    ClassSection = apps.get_model('core', 'ClassSection')
    StudentClass = apps.get_model('core', 'StudentClass')
    AcademicDepartment = apps.get_model('core', 'AcademicDepartment')
    AuditLog = apps.get_model('core', 'AuditLog')

    valid_section_ids = {str(x) for x in ClassSection.objects.values_list('id', flat=True)}
    valid_class_ids = {str(x) for x in StudentClass.objects.values_list('id', flat=True)}
    valid_dept_ids = {str(x) for x in AcademicDepartment.objects.values_list('id', flat=True)}

    transfers_by_student = {}
    for log in AuditLog.objects.filter(action='TRANSFER', resource_type='Student').order_by('created_at'):
        sid = str(log.resource_id or '').strip()
        if sid.isdigit():
            transfers_by_student.setdefault(int(sid), []).append(log)

    to_update = []
    qs = StudentDailyReport.objects.select_related(
        'student',
        'student__section',
        'student__student_class',
        'student__student_class__department',
    ).iterator(chunk_size=500)

    for rep in qs:
        stu = rep.student
        if not stu:
            continue

        sec_id = str(stu.section_id) if getattr(stu, 'section_id', None) else None
        sec_name = stu.section.section_name if getattr(stu, 'section', None) else ''
        cls_id = str(stu.student_class_id) if getattr(stu, 'student_class_id', None) else None
        cls_name = stu.student_class.name if getattr(stu, 'student_class', None) else ''
        dept_id = (
            str(stu.student_class.department_id)
            if (getattr(stu, 'student_class', None) and getattr(stu.student_class, 'department_id', None))
            else None
        )
        dept_name = (
            stu.student_class.department.name
            if (getattr(stu, 'student_class', None) and getattr(stu.student_class, 'department', None))
            else ''
        )

        # Chronological reconstruction: if student transferred AFTER this report was created,
        # use the earliest post-report transfer's before_state as the historical placement.
        stu_transfers = transfers_by_student.get(rep.student_id)
        rep_time = rep.created_at or rep.date
        if stu_transfers and rep_time:
            for tr in stu_transfers:
                if tr.created_at and tr.created_at > rep_time:
                    before = tr.before_state or {}
                    sec_id = str(before.get('section_id')) if before.get('section_id') else None
                    sec_name = before.get('section_name') or ''
                    cls_id = str(before.get('class_id')) if before.get('class_id') else cls_id
                    cls_name = before.get('class_name') or cls_name
                    dept_id = str(before.get('department_id')) if before.get('department_id') else dept_id
                    dept_name = before.get('department_name') or dept_name
                    break

        rep.section_id = sec_id if (sec_id and sec_id in valid_section_ids) else None
        rep.section_name = sec_name or ''
        rep.student_class_id = cls_id if (cls_id and cls_id in valid_class_ids) else None
        rep.class_name = cls_name or ''
        rep.department_id = dept_id if (dept_id and dept_id in valid_dept_ids) else None
        rep.department_name = dept_name or ''
        to_update.append(rep)

        if len(to_update) >= 500:
            StudentDailyReport.objects.bulk_update(
                to_update,
                ['section', 'section_name', 'student_class', 'class_name', 'department', 'department_name'],
            )
            to_update.clear()

    if to_update:
        StudentDailyReport.objects.bulk_update(
            to_update,
            ['section', 'section_name', 'student_class', 'class_name', 'department', 'department_name'],
        )


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0116_report_academic_placement_snapshot'),
    ]

    operations = [
        migrations.RunPython(backfill_report_placements, migrations.RunPython.noop),
    ]
