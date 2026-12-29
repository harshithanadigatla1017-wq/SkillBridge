import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, declarative_base

# Load environment variables from .env
load_dotenv()

# Hosted databases (Render, Neon, Railway...) give one DATABASE_URL.
# Locally we build the URL from the separate DB_* variables instead.
raw_url = os.getenv("DATABASE_URL", "").strip()
if raw_url:
    for prefix in ("postgres://", "postgresql://"):
        if raw_url.startswith(prefix):
            raw_url = "postgresql+psycopg://" + raw_url[len(prefix):]
    database_url = raw_url
else:
    database_url = URL.create(
        drivername="postgresql+psycopg",
        username=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST"),
        port=int(os.getenv("DB_PORT", "5432")),
        database=os.getenv("DB_NAME"),
    )

# Create database connection
engine = create_engine(database_url, pool_pre_ping=True)

# Create database sessions
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# Base class for database models
Base = declarative_base()


# Create all database tables
def create_tables():
    import models
    Base.metadata.create_all(bind=engine)