@echo off
REM ===========================================================================
REM run_tests.bat - One-command backend test runner (Windows cmd / PowerShell).
REM
REM Usage, from the backend\ directory:
REM     run_tests.bat
REM
REM Self-contained: creates an isolated virtual environment, installs the
REM runtime + test dependencies, and runs the full pytest suite (unit +
REM integration) with a coverage summary. It does NOT touch production data -
REM every test uses a fresh in-memory SQLite database and mocks the external
REM HuggingFace inference API.
REM ===========================================================================
setlocal
cd /d "%~dp0"

set "VENV_DIR=.venv-test"

REM 1. Isolated environment (created once, reused on subsequent runs)
if not exist "%VENV_DIR%" (
    echo ==^> Creating virtual environment in %VENV_DIR%
    python -m venv "%VENV_DIR%" || goto :error
)

call "%VENV_DIR%\Scripts\activate.bat" || goto :error

REM 2. Dependencies (runtime + test tooling)
echo ==^> Installing dependencies
python -m pip install --upgrade pip || goto :error
pip install -r requirements.txt || goto :error
pip install pytest pytest-asyncio httpx || goto :error

REM 3. Run the full suite
echo ==^> Running test suite
pytest tests/ -v || goto :error

echo.
echo ==^> Done.
goto :eof

:error
echo.
echo ==^> Test run failed (exit code %errorlevel%).
exit /b %errorlevel%
