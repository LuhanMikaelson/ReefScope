# ReefScope Frontend — Auditor Test Guide

## Overview

This document explains how to run the automated test suite for the **ReefScope
frontend** application and how to interpret the results.

The suite covers **17 test files** containing **157 test cases** spread across
Redux state slices, utility functions, and React components. All tests run in
a simulated browser environment (jsdom) — no real browser, server, or database
is required. The test framework is **Vitest v4**, which is installed as a
project dev dependency and requires no separate installation.

---

## Prerequisites

| Requirement | Version | How to Check |
|-------------|---------|--------------|
| Node.js | >= 18.0.0 (25.x tested) | `node --version` |
| npm | comes with Node.js | `npm --version` |
| Vitest | installed automatically | included in `node_modules/` |

No other tools are required. Playwright, a browser, or a running backend are
**not** needed.

```bash
# Verify prerequisites before running:
node --version
npm --version
```

If Node.js is not installed, download it from <https://nodejs.org> and install
the LTS release. npm is bundled with Node.js automatically.

---

## Quick Start — One Command

### Windows (PowerShell) — Recommended

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tests.ps1
```

### Windows (Git Bash) or macOS / Linux

```bash
bash scripts/run-tests.sh
```

### Any OS — npm directly

```bash
npm test
```

The `npm test` command runs `vitest run` (non-watch mode, exits when done).
The scripts above do the same plus environment checks and report saving.

---

## What the Script Does

The PowerShell (`run-tests.ps1`) and Bash (`run-tests.sh`) scripts perform
the same seven steps automatically:

1. **Navigate** — the script changes to the frontend root directory
   regardless of where you open your terminal, so it always runs from
   the correct location.

2. **Environment check** — verifies Node.js and npm are installed and
   prints their versions. Aborts with a clear error message if either
   is missing.

3. **Dependency install** — if the `node_modules/` directory is absent,
   runs `npm install` automatically before continuing. If it already
   exists, this step is skipped instantly.

4. **Run tests** — executes `npx vitest run --reporter=verbose`, which
   runs all 17 test files and prints each test name with its pass/fail
   status as it goes. Output streams to your console in real time.

5. **Save report** — writes a timestamped copy of the full test output
   to `scripts/test-report.txt`. The header includes the run date/time
   and the exact command used.

6. **Print summary** — extracts and reprints the Vitest summary table
   (test file count, test count, duration) followed by a colour-coded
   banner: **green** for all passing, **red** if any failures.

7. **Exit code** — the script exits with Vitest's exit code: `0` means
   all tests passed; any non-zero value means at least one test failed.
   This value is passed through so CI pipelines can detect failures.

---

## Understanding the Output

### A passing run looks like this

```
 ✓ src/store/slices/authSlice.test.ts (14 tests) 123ms
 ✓ src/store/slices/projectSlice.test.ts (16 tests) 98ms
 ...
 ✓ src/pages/LoginPage.test.tsx (5 tests) 45ms

 Test Files  17 passed (17)
 Tests       157 passed (157)
 Start at    12:00:00
 Duration    ~12s
```

Followed by the green banner:

```
  ╔════════════════════════════════════╗
  ║   [OK]  ALL TESTS PASSED           ║
  ╚════════════════════════════════════╝
```

### A failing run looks like this

```
 ✗ src/store/slices/authSlice.test.ts (13 passed, 1 failed)

   ● authSlice > loginUser thunk > sets user and token on fulfilled
     AssertionError: expected false to be true
     ...
```

Followed by the red banner and a pointer to the report file.

### Where to find the saved report

`scripts/test-report.txt` — created or overwritten each time the script runs.
Open it in any text editor. It contains the full verbose output plus a
timestamp header showing when the run occurred.

### Console warnings — non-blocking, expected

Two types of console warnings appear during the test run. Both are cosmetic
and **all tests pass despite them**:

| Warning | Source | Explanation |
|---------|--------|-------------|
| `<h2> cannot contain <h6>` | `ImageDetailModal.test.tsx` | A Material-UI component renders nested heading elements that violate HTML spec. jsdom warns about this; it does not affect test correctness. |
| `anchorEl is not a valid HTML element` | `SettingsPopover.test.tsx` | jsdom does not fully implement the MUI Popover positioning system. The component still renders correctly in a real browser. |

These warnings are printed to stderr during the test run. The PowerShell
script shows them on the console in red; the Bash script includes them in
`test-report.txt` via `2>&1`.

---

## Test File Inventory

| Test File | Type | Tests | What It Covers |
|-----------|------|------:|----------------|
| `src/store/slices/authSlice.test.ts` | Redux slice | 14 | Login, logout, register, avatar upload/delete, auth initialization from localStorage |
| `src/store/slices/projectSlice.test.ts` | Redux slice | 16 | Project CRUD, image management, metadata application, thumbnail upload |
| `src/store/slices/analysisSlice.test.ts` | Redux slice | 18 | AI batch analysis dispatch, segmentation fetch, health score state, polling transitions |
| `src/store/slices/inferenceSlice.test.ts` | Redux slice | 12 | Model status checks, inference task lifecycle, progress tracking, load model |
| `src/store/slices/reportSlice.test.ts` | Redux slice | 13 | Report generation, fetch by ID, delete, existing-report check |
| `src/store/slices/settingsSlice.test.ts` | Redux slice | 10 | HuggingFace token CRUD, inference mode preference, token loading states |
| `src/store/slices/uiSlice.test.ts` | Redux slice | 8 | Snackbar open/close, message and severity fields, multiple dispatches |
| `src/utils/healthScoring.test.ts` | Unit | 11 | Score computation, clamping, grade labels, GRADE_COLORS, custom weights |
| `src/utils/exportProject.test.ts` | Unit | 8 | ZIP file generation, manifest content, file-saver integration, empty image set |
| `src/utils/importProject.test.ts` | Unit | 8 | ZIP validation, manifest parsing, image extraction, invalid-input error paths |
| `src/components/analysis/WeightConfigPanel.test.tsx` | Component | 8 | Accordion expansion, factor labels, save/reset buttons, score preview, custom weights |
| `src/components/images/ImageDetailModal.test.tsx` | Component | 5 | Modal visibility, close button, delete confirmation prompt, metadata panel |
| `src/components/images/ImageGrid.test.tsx` | Component | 4 | Empty state, filename rendering, image click handler, analyzed badge |
| `src/components/images/ImageUploadArea.test.tsx` | Component | 5 | Drag-and-drop text, file type validation, 50 MB size limit, upload progress indicator |
| `src/components/layout/SettingsPopover.test.tsx` | Component | 4 | Settings title, notifications toggle, logout button, closed state |
| `src/components/settings/HFTokenDialog.test.tsx` | Component | 7 | Tutorial step navigation, token input field, visibility toggle, empty-token validation |
| `src/pages/LoginPage.test.tsx` | Component | 5 | Error alert, field rendering, disabled sign-in when empty, enabled when filled, password visibility |
| **TOTAL** | | **157** | |

---

## Running Individual Test Files

To run a single file and see only its results:

```powershell
# PowerShell
npx vitest run src/store/slices/authSlice.test.ts
```

```bash
# Bash / macOS / Linux
npx vitest run src/store/slices/authSlice.test.ts
```

To run a specific describe block or test by name:

```bash
npx vitest run --reporter=verbose -t "loginUser thunk"
```

To run all tests in watch mode (re-runs on file save):

```bash
npm run test:watch
```

---

## Troubleshooting

### 1. "Cannot find module '…'" error

Node dependencies are not installed. Fix:

```bash
npm install
```

The automation scripts do this automatically. If running `npm test` directly,
you must install first.

### 2. PowerShell execution policy error

```
File … cannot be loaded because running scripts is disabled on this system.
```

Run the script with the bypass flag — this is safe for local scripts:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tests.ps1
```

### 3. Port already in use

Not applicable. The tests run entirely inside jsdom — no HTTP server is
started and no port is required.

### 4. Tests pass locally but fail in CI

Check that:
- The CI environment has Node.js >= 18 installed.
- `npm install` has been run (or `npm ci` in CI).
- No environment variables are required — the test suite needs none.
- The command used in CI is `npx vitest run --reporter=verbose` (the
  `--reporter=verbose` flag makes failures easier to read in CI logs).

### 5. node_modules directory is missing

The automation scripts install dependencies automatically. To install
manually:

```bash
npm install
```

---

## Expected Results

When the project is in a healthy state, the expected outcome is:

| Metric | Expected Value |
|--------|---------------|
| Test files | 17 |
| Test cases | 157 |
| Failures | 0 |
| Approximate duration | 10 – 15 seconds |
| Console warnings | 2 (non-blocking — see above) |

If you see a different number of failures, open `scripts/test-report.txt`
and search for `FAIL` or `✗` to locate which test and file is affected.
