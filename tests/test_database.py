import os

import pytest
from django.db import connection

pytestmark = pytest.mark.django_db


def test_tests_run_on_the_database_they_were_asked_to_use():
    """Guards the CI job that sets DATABASE_URL: it must not quietly fall back to SQLite."""
    url = os.environ.get("DATABASE_URL", "")
    wanted = "postgresql" if url.startswith(("postgres://", "postgresql://")) else "sqlite"
    assert connection.vendor == wanted
