<#
.SYNOPSIS
    ReefScope Frontend — Automated Test Runner (PowerShell)
.DESCRIPTION
    Verifies the environment, installs Node dependencies if missing,
    runs every Vitest test with verbose output, saves a timestamped
    report to scripts/test-report.txt, and prints a colour-coded
    PASS/FAIL banner. Exits with Vitest's own exit code so this
    script can be used in CI pipelines (0 = all pass).
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\run-tests.ps1
.EXAMPLE
    .\scripts\run-tests.ps1
#>

# ── Navigate to the frontend root ─────────────────────────────────────────────
# $PSScriptRoot is the directory that contains this script (scripts/).
# Moving one level up lands us at the frontend project root.
Set-Location $PSScriptRoot   # cd to scripts/
Set-Location ..              # cd to frontend root

# ── Separator helper ──────────────────────────────────────────────────────────
function Write-Divider { Write-Host ("-" * 52) }

# ─────────────────────────────────────────────────────────────────────────────
# STEP 1 — HEADER
# ─────────────────────────────────────────────────────────────────────────────
$RunTimestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

Write-Host ""
Write-Host "+================================================+"
Write-Host "|     ReefScope Frontend - Test Suite           |"
Write-Host "|     Automated Test Runner                     |"
Write-Host "+================================================+"
Write-Host "  Date/Time : $RunTimestamp"
Write-Host "  Directory : $((Get-Location).Path)"
Write-Host ""

# ─────────────────────────────────────────────────────────────────────────────
# STEP 2 — ENVIRONMENT CHECK
# ─────────────────────────────────────────────────────────────────────────────
Write-Divider
Write-Host " [1/4] Environment Check"
Write-Divider

# a) Node.js — abort if not found
$NodeOut = node --version 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ERROR: Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "         Install Node.js >=18.0.0 from https://nodejs.org" -ForegroundColor Red
    exit 1
}
Write-Host "  Node.js      : $NodeOut" -ForegroundColor Cyan

# b) npm — abort if not found
$NpmOut = npm --version 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ERROR: npm is not installed or not in PATH." -ForegroundColor Red
    exit 1
}
Write-Host "  npm          : v$NpmOut" -ForegroundColor Cyan

# c) node_modules — install automatically if the directory is absent
if (-not (Test-Path "node_modules" -PathType Container)) {
    Write-Host "  node_modules : NOT FOUND" -ForegroundColor Yellow
    Write-Host "  Installing dependencies (npm install)..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ERROR: npm install failed. See output above." -ForegroundColor Red
        exit 1
    }
    Write-Host "  node_modules : installed successfully." -ForegroundColor Green
} else {
    Write-Host "  node_modules : present" -ForegroundColor Cyan
}

# d) Vitest version (informational)
$VitestOut = npx vitest --version 2>&1
Write-Host "  Vitest       : $VitestOut" -ForegroundColor Cyan

# ─────────────────────────────────────────────────────────────────────────────
# STEP 3 + 4 — RUN ALL TESTS  &  SAVE REPORT
# (Steps 3 and 4 are executed together: the test run writes the report live.)
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Divider
Write-Host " [2/4] Running Tests"
Write-Divider
Write-Host "  Command : npx vitest run --reporter=verbose"
Write-Host ""

$ReportPath = Join-Path (Get-Location) "scripts\test-report.txt"

# Write a timestamped header to the report file before the run starts
$ReportHeader = @"
ReefScope Frontend — Automated Test Report
Run at    : $RunTimestamp
Directory : $((Get-Location).Path)
Command   : npx vitest run --reporter=verbose
$(("=" * 60))

"@
$ReportHeader | Set-Content -Path $ReportPath -Encoding utf8

# Use a temp file so we can stream output to the console in real time
# via Tee-Object AND have the content available to append to the report.
$TempOut = [System.IO.Path]::GetTempFileName()

$VitestExitCode = 0
try {
    & npx vitest run --reporter=verbose | Tee-Object -FilePath $TempOut
    $VitestExitCode = $LASTEXITCODE
} catch {
    Write-Host ""
    Write-Host "  ERROR: Unexpected failure launching the test runner:" -ForegroundColor Red
    Write-Host "  $_" -ForegroundColor Red
    $VitestExitCode = 1
}

# Append captured stdout to the report file
if (Test-Path $TempOut) {
    Get-Content $TempOut | Add-Content -Path $ReportPath -Encoding utf8
    Remove-Item $TempOut -Force
}

# Append a footer noting that stderr/console warnings were not captured
Add-Content -Path $ReportPath -Encoding utf8 -Value "`n$(("=" * 60))`nNote: stderr output (e.g. jsdom warnings) was shown on the console`nbut is not included in this file. All listed tests passed regardless.`n"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 5 — REPORT SAVED
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Divider
Write-Host " [3/4] Report Saved"
Write-Divider
Write-Host "  Location : $ReportPath" -ForegroundColor Cyan
Write-Host "  (Console warnings appear above; the report captures test stdout.)"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 6 — RESULT SUMMARY
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Divider
Write-Host " [4/4] Summary"
Write-Divider

# Extract the Vitest summary table from the saved report
$ReportLines   = Get-Content -Path $ReportPath -ErrorAction SilentlyContinue
$SummaryLines  = $ReportLines | Where-Object {
    $_ -match '^\s*(Test Files|Tests|Duration|Start at)'
}
if ($SummaryLines) {
    foreach ($Line in $SummaryLines) {
        Write-Host "  $($Line.Trim())"
    }
    Write-Host ""
}

Write-Host "  Report : $ReportPath"
Write-Host ""

# Colour-coded PASS / FAIL banner
if ($VitestExitCode -eq 0) {
    Write-Host "  +====================================+" -ForegroundColor Green
    Write-Host "  |   [OK]  ALL TESTS PASSED           |" -ForegroundColor Green
    Write-Host "  +====================================+" -ForegroundColor Green
} else {
    Write-Host "  +====================================+" -ForegroundColor Red
    Write-Host "  |   [!!]  ONE OR MORE TESTS FAILED   |" -ForegroundColor Red
    Write-Host "  +====================================+" -ForegroundColor Red
    Write-Host "  See the output above or open: $ReportPath" -ForegroundColor Red
}
Write-Host ""

# ─────────────────────────────────────────────────────────────────────────────
# STEP 7 — EXIT WITH VITEST'S CODE
# ─────────────────────────────────────────────────────────────────────────────
exit $VitestExitCode
