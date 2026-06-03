"""
Filesystem path resolution for both development and packaged (frozen) runs.

In development the app reads from and writes to the ``backend/`` source tree,
exactly as it always has. When the app is frozen by PyInstaller the layout
splits in two:

* **Resources** (alembic migrations, ``alembic.ini``, the built frontend) are
  read-only and live *inside* the bundle. PyInstaller extracts them to a
  temporary directory exposed as ``sys._MEIPASS``.
* **User data** (the SQLite database, uploads, the model cache, generated
  results and the ``.env`` holding ``SECRET_KEY``) must be writable. The bundle
  location is read-only on Windows (``Program Files``) and macOS (inside the
  ``.app``), so this data is redirected to an OS-appropriate per-user directory
  via `platformdirs`.

Keeping this logic in one module means `app.config` never has to care
whether it is frozen.
"""
from __future__ import annotations

import sys
from pathlib import Path

from platformdirs import user_data_dir

APP_NAME = "ReefScope"
APP_AUTHOR = "ReefScope"

# The backend/ directory in development (parent of the app/ package).
_BACKEND_DIR = Path(__file__).resolve().parent.parent


def is_frozen() -> bool:
    """Return True when running inside a PyInstaller bundle."""
    return getattr(sys, "frozen", False)


def resource_dir() -> Path:
    """Directory holding read-only bundled resources (alembic/, alembic.ini, ...).

    Frozen: the PyInstaller extraction directory (``sys._MEIPASS``).
    Dev:    the ``backend/`` source directory.
    """
    if is_frozen():
        return Path(getattr(sys, "_MEIPASS", _BACKEND_DIR))
    return _BACKEND_DIR


def data_dir() -> Path:
    """Writable per-user data directory (DB, uploads, model cache, results, .env).

    Frozen: an OS-appropriate user data directory, e.g.

    * Windows: ``%LOCALAPPDATA%\\ReefScope\\ReefScope``
    * macOS:   ``~/Library/Application Support/ReefScope``

    Dev: the ``backend/`` source directory, preserving the existing layout.

    The directory is created if it does not yet exist.
    """
    base = Path(user_data_dir(APP_NAME, APP_AUTHOR)) if is_frozen() else _BACKEND_DIR
    base.mkdir(parents=True, exist_ok=True)
    return base
