"""
Django management command to retroactively provision user accounts for all prior
Student admissions:
- Full Admissions (`admission_mode == 'FULL'` or legacy full records with guardian + documents):
  provisions BOTH Student and Guardian accounts + links GuardianProfile & StudentGuardian.
- Quick Admissions (`admission_mode == 'QUICK'`):
  provisions Student accounts ONLY.
"""
import json
from django.core.management.base import BaseCommand
from core.services.student_service import backfill_all_admission_accounts


class Command(BaseCommand):
    help = "Backfill Student and Guardian accounts for prior Full and Quick student admissions."

    def add_arguments(self, parser):
        parser.add_argument('--institution-id', type=str, default=None, help='Optional tenant institution ID filter')
        parser.add_argument('--dry-run', action='store_true', help='Preview counts without writing database changes')
        parser.add_argument('--export-json', type=str, default=None, help='Optional output JSON path for generated initial credentials')

    def handle(self, *args, **options):
        dry_run = bool(options.get('dry_run'))
        institution_id = options.get('institution_id')
        export_json = options.get('export_json')

        mode_label = "DRY-RUN" if dry_run else "EXECUTE"
        self.stdout.write(self.style.NOTICE(f"[{mode_label}] Scanning prior student admissions for account backfill..."))

        summary = backfill_all_admission_accounts(
            institution_id=institution_id,
            dry_run=dry_run,
        )

        self.stdout.write(
            f"Scanned: {summary['total_scanned']} | Full: {summary['full_admission_count']} "
            f"(Legacy Upgraded: {summary['upgraded_legacy_full_modes']}) | Quick: {summary['quick_admission_count']}"
        )
        self.stdout.write(
            f"Student Accounts -> Created: {summary['student_accounts_created']}, Already Linked: {summary['student_accounts_existing']}"
        )
        self.stdout.write(
            f"Guardian Accounts -> Created: {summary['guardian_accounts_created']}, Already Linked: {summary['guardian_accounts_existing']}"
        )

        if export_json and not dry_run:
            with open(export_json, 'w', encoding='utf-8') as f:
                json.dump(summary, f, indent=2, ensure_ascii=False)
            self.stdout.write(self.style.SUCCESS(f"Exported summary & initial credentials to {export_json}"))

        self.stdout.write(self.style.SUCCESS("Admission account backfill completed successfully."))
