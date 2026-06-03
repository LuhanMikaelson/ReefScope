"""
Desktop entry point for the packaged ReefScope backend.

This is the script PyInstaller freezes. The Electron shell launches the
resulting executable as a child process, waits for the HTTP server to come up
on 127.0.0.1, then loads the UI from it.

Responsibilities kept deliberately small:
* Call ``multiprocessing.freeze_support()`` first — required so the frozen exe
  doesn't re-launch itself when libraries spawn worker processes on Windows
  and macOS.
* Bind uvicorn to loopback only (never expose the API on the network).
* Tee logs to a file under the user data dir, because the packaged process has
  no console window to print to.
"""
import logging
import multiprocessing
import os
import sys


def _configure_file_logging() -> None:
    """Send logs to a rotating file in the user data dir for post-mortem debugging."""
    from logging.handlers import RotatingFileHandler

    from app.runtime_paths import data_dir

    log_dir = data_dir() / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(
        log_dir / "backend.log", maxBytes=2_000_000, backupCount=3, encoding="utf-8"
    )
    handler.setFormatter(
        logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
    )
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    root.addHandler(handler)


def main() -> None:
    multiprocessing.freeze_support()

    import uvicorn

    # Imported after freeze_support so the data dir exists before logging starts.
    from app.config import settings
    from app.main import app

    _configure_file_logging()

    host = os.environ.get("REEFSCOPE_HOST", "127.0.0.1")
    port = int(os.environ.get("REEFSCOPE_PORT", settings.BACKEND_PORT))

    logging.getLogger(__name__).info("Starting ReefScope backend on %s:%s", host, port)

    # Pass the app object directly (not an import string): the reloader/import
    # machinery doesn't work inside a frozen bundle, and a single worker is all
    # a local desktop app needs.
    uvicorn.run(app, host=host, port=port, workers=1, log_level="info")


if __name__ == "__main__":
    main()
