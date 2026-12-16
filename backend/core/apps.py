from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'

    def ready(self):
        import os
        import sys

        # Always register SQLite WAL PRAGMA tuning on module import while keeping
        # DataMutationOutbox CDC & CloudReplicationWorker strictly opt-in.
        try:
            from core.services.outbox_service import register_outbox_signals
            enable_replication = os.getenv("ENABLE_OUTBOX_REPLICATION", "False").lower() in ("true", "1", "t")
            if enable_replication:
                register_outbox_signals()
        except Exception:
            enable_replication = False

        try:
            from django.conf import settings
            cmd = " ".join(sys.argv).lower()
            is_management_cmd = any(x in cmd for x in ["migrate", "makemigrations", "test", "check", "shell", "seed", "backup_full_system"])
            db_engine = settings.DATABASES.get("default", {}).get("ENGINE", "")
            is_sqlite_primary = "sqlite3" in db_engine
            # Only start upward outbox replication when explicitly opted in on local SQLite.
            if enable_replication and is_sqlite_primary and not is_management_cmd:
                is_runserver = "runserver" in cmd
                should_start = (os.environ.get('RUN_MAIN') == 'true') if is_runserver else True
                if should_start:
                    from core.services.replication_service import CloudReplicationService
                    CloudReplicationService.start_replication_worker(interval_seconds=15.0)
        except Exception:
            pass


