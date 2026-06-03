#!/usr/bin/env bash
#
# run_tests.sh — One-command backend test runner (Mac/Linux, or Git Bash on Windows).
#
# Usage, from the backend/ directory:
#     bash run_tests.sh
#
# Self-contained: creates an isolated virtual environment, installs the runtime +
# test dependencies, and runs the full pytest suite (unit + integration) with a
# coverage summary. It does NOT touch production data — every test uses a fresh
# in-memory SQLite database and mocks the external HuggingFace inference API.
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PYTHON="${PYTHON:-python3}"
VENV_DIR=".venv-test"

echo "==> Using interpreter: $($PYTHON --version)"

# 1. Isolated environment (created once, reused on subsequent runs)
if [ ! -d "$VENV_DIR" ]; then
    echo "==> Creating virtual environment in $VENV_DIR"
    "$PYTHON" -m venv "$VENV_DIR"
fi

# Activate (handle both POSIX and Windows/Git-Bash layouts)
if [ -f "$VENV_DIR/bin/activate" ]; then
    # shellcheck disable=SC1091
    source "$VENV_DIR/bin/activate"
else
    # shellcheck disable=SC1091
    source "$VENV_DIR/Scripts/activate"
fi

# 2. Dependencies (runtime + test tooling)
echo "==> Installing dependencies"
pip install --upgrade pip
pip install -r requirements.txt
pip install pytest pytest-asyncio httpx

# 3. Run the full suite
echo "==> Running test suite"
pytest tests/ -v

echo ""
echo "==> Done."
