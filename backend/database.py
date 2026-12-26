from contextlib import contextmanager
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, scoped_session, sessionmaker
from sqlalchemy.pool import StaticPool

Base = declarative_base()

_engine = None
_session_factory = None
ScopedSession = None


def init_engine(database_url: str):
    global _engine, _session_factory, ScopedSession

    if _engine is not None:
        return _engine

    connect_args = {}
    engine_kwargs = {"pool_pre_ping": True, "future": True}

    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        connect_args["timeout"] = 30
        if ":memory:" in database_url:
            engine_kwargs["poolclass"] = StaticPool
    else:
        # MySQL production tuning
        engine_kwargs["pool_recycle"] = 280
        engine_kwargs["pool_size"] = 10
        engine_kwargs["max_overflow"] = 20

    _engine = create_engine(database_url, connect_args=connect_args, **engine_kwargs)

    if database_url.startswith("sqlite"):
        @event.listens_for(_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            if ":memory:" not in database_url:
                cursor.execute("PRAGMA journal_mode=WAL")
            cursor.close()

    _session_factory = sessionmaker(
        bind=_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    ScopedSession = scoped_session(_session_factory)
    return _engine


def reset_engine_for_tests(database_url: str):
    """Dispose existing engine and bind a fresh one (used in automated tests)."""
    global _engine, _session_factory, ScopedSession
    if ScopedSession is not None:
        ScopedSession.remove()
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _session_factory = None
    ScopedSession = None
    engine = init_engine(database_url)
    import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    return engine


def get_engine():
    if _engine is None:
        raise RuntimeError("Database engine is not initialized.")
    return _engine


def get_session():
    if _session_factory is None:
        raise RuntimeError("Database session factory is not initialized.")
    return _session_factory()


def create_tables():
    import models  # noqa: F401
    Base.metadata.create_all(bind=get_engine())


@contextmanager
def session_scope():
    session = get_session()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
