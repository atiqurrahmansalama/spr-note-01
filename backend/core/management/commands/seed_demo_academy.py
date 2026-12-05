from django.core.management.base import BaseCommand
from core.services.demo_service import ensure_demo_sandbox_seeded


class Command(BaseCommand):
    help = "Idempotently seed or reset the isolated Demo / Showcase Academy sandbox and read-only guest accounts."

    def add_arguments(self, parser):
        parser.add_argument(
            '--reset',
            action='store_true',
            help='Recreate showcase students, attendance, and daily reports cleanly.',
        )

    def handle(self, *args, **options):
        summary = ensure_demo_sandbox_seeded(reset=bool(options.get('reset')))
        self.stdout.write(
            self.style.SUCCESS(
                f"Demo Academy ready ({summary['institution_slug']}, id={summary['institution_id']}) "
                f"— students={summary['students_count']}, reports={summary['reports_count']}"
            )
        )
