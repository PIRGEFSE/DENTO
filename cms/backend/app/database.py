import os
import psycopg2
from psycopg2.extras import RealDictCursor

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://dentomax:dentomax123@db:5432/dentomax_cms",
)


def get_db_connection():
    """Crea y retorna una conexión a PostgreSQL usando RealDictCursor."""
    return psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)

