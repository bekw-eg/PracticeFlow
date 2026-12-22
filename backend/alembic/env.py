from logging.config import fileConfig

from sqlalchemy import engine_from_config, event
from sqlalchemy.schema import DropTable
from sqlalchemy import pool

from alembic import context

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings
from app.db.base import Base
import app.models  # noqa: F401  (registers all model classes on Base.metadata)

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL.replace("%", "%%"))

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# ... etc.


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


# These historical upgrades are irreversible. Keep the check in the same
# PostgreSQL transaction as the DDL so earlier changes roll back on failure.
_RETIRED_TABLES = {
    "comments", "export_jobs", "report_writing_snapshots", "report_versions",
    "reports", "internships", "template_versions", "templates", "files",
    "student_document_submissions", "assignment_students", "document_check_assignments",
}


def protect_retired_data(conn, clauseelement, multiparams, params, execution_options):
    if not isinstance(clauseelement, DropTable):
        return
    name = clauseelement.element.name
    if name not in _RETIRED_TABLES:
        return
    table = conn.dialect.identifier_preparer.format_table(clauseelement.element)
    conn.exec_driver_sql(f"LOCK TABLE {table} IN ACCESS EXCLUSIVE MODE")
    if conn.exec_driver_sql(f"SELECT EXISTS (SELECT 1 FROM {table})").scalar_one():
        raise RuntimeError(
            f"Refusing to drop nonempty {name}. Keep the previous release and "
            "verify a backup and data preservation plan before upgrading."
        )


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        event.listen(connection, "before_execute", protect_retired_data)
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
