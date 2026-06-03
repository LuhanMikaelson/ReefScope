#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# ReefScope Frontend — Automated Test Runner (Bash)
#
# Usage:
#   bash scripts/run-tests.sh          # from the frontend root
#   ./scripts/run-tests.sh             # if marked executable
#
# Works on: Git Bash (Windows), WSL, macOS, Linux
# Exits with Vitest's exit code: 0 = all pass, non-zero = failures.
# ─────────────────────────────────────────────────────────────────────────────

# ── Navigate to the frontend root ─────────────────────────────────────────────
# BASH_SOURCE[0] is this script's path; dirname gives scripts/.
# Chaining with .. lands us at the frontend project root.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."   # cd to scripts/ directory, then up to frontend root

# ── Colour codes ──────────────────────────────────────────────────────────────
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'          # No Colour (reset)

# ── Constants ─────────────────────────────────────────────────────────────────
TIMESTAMP="$(date '+%Y-%m-%d %H:%M:%S')"
REPORT_PATH="scripts/test-report.txt"
DIVIDER="────────────────────────────────────────────────────"
SEP="============================================================"

# ── Helper ────────────────────────────────────────────────────────────────────
print_step() {
    echo ""
    echo "$DIVIDER"
    echo " $1"
    echo "$DIVIDER"
}

# ─────────────────────────────────────────────────────────────────────────────
# STEP 1 — HEADER
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "╔══════════════════════════════════════════════╗"
echo "║     ReefScope Frontend — Test Suite          ║"
echo "║     Automated Test Runner                    ║"
echo "╚══════════════════════════════════════════════╝"
echo "  Date/Time : $TIMESTAMP"
echo "  Directory : $(pwd)"
echo ""

# ─────────────────────────────────────────────────────────────────────────────
# STEP 2 — ENVIRONMENT CHECK
# ─────────────────────────────────────────────────────────────────────────────
print_step "[1/4] Environment Check"

# a) Node.js — abort if not found
if ! command -v node &>/dev/null; then
    echo -e "  ${RED}ERROR: Node.js is not installed or not in PATH.${NC}"
    echo    "         Install Node.js >=18.0.0 from https://nodejs.org"
    exit 1
fi
NODE_VERSION="$(node --version)"
echo -e "  Node.js      : ${CYAN}${NODE_VERSION}${NC}"

# b) npm — abort if not found
if ! command -v npm &>/dev/null; then
    echo -e "  ${RED}ERROR: npm is not installed or not in PATH.${NC}"
    exit 1
fi
NPM_VERSION="$(npm --version)"
echo -e "  npm          : ${CYAN}v${NPM_VERSION}${NC}"

# c) node_modules — install automatically if the directory is absent
if [ ! -d "node_modules" ]; then
    echo -e "  node_modules : ${YELLOW}NOT FOUND${NC}"
    echo -e "  ${YELLOW}Installing dependencies (npm install)...${NC}"
    if ! npm install; then
        echo -e "  ${RED}ERROR: npm install failed. See output above.${NC}"
        exit 1
    fi
    echo -e "  node_modules : ${GREEN}installed successfully.${NC}"
else
    echo -e "  node_modules : ${CYAN}present${NC}"
fi

# d) Vitest version (informational)
VITEST_VERSION="$(npx vitest --version 2>&1)"
echo -e "  Vitest       : ${CYAN}${VITEST_VERSION}${NC}"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 3 + 4 — RUN ALL TESTS  &  SAVE REPORT
# ─────────────────────────────────────────────────────────────────────────────
print_step "[2/4] Running Tests  (npx vitest run --reporter=verbose)"
echo ""

# Write a timestamped header to the report file before the run
{
    echo "ReefScope Frontend — Automated Test Report"
    echo "Run at    : $TIMESTAMP"
    echo "Directory : $(pwd)"
    echo "Command   : npx vitest run --reporter=verbose"
    echo "$SEP"
    echo ""
} > "$REPORT_PATH"

# Run vitest:
#   - 2>&1   merges stderr into stdout so both appear in the report
#   - tee -a appends the merged output to the report while also showing
#             it on the console in real time
#   - PIPESTATUS[0] captures vitest's own exit code (not tee's)
npx vitest run --reporter=verbose 2>&1 | tee -a "$REPORT_PATH"
VITEST_EXIT_CODE=${PIPESTATUS[0]}

# Append a footer to the report
{
    echo ""
    echo "$SEP"
    echo "End of test output. Exit code: $VITEST_EXIT_CODE"
} >> "$REPORT_PATH"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 5 — REPORT SAVED
# ─────────────────────────────────────────────────────────────────────────────
print_step "[3/4] Report Saved"
echo -e "  Location : ${CYAN}$(pwd)/${REPORT_PATH}${NC}"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 6 — RESULT SUMMARY
# ─────────────────────────────────────────────────────────────────────────────
print_step "[4/4] Summary"

# Extract the Vitest summary table from the saved report
SUMMARY_LINES="$(grep -E '^\s*(Test Files|Tests|Duration|Start at)' "$REPORT_PATH" | tail -6)"
if [ -n "$SUMMARY_LINES" ]; then
    while IFS= read -r line; do
        echo "  $line"
    done <<< "$SUMMARY_LINES"
    echo ""
fi

echo "  Full report : $(pwd)/$REPORT_PATH"
echo ""

# Colour-coded PASS / FAIL banner
if [ "$VITEST_EXIT_CODE" -eq 0 ]; then
    echo -e "  ${GREEN}╔════════════════════════════════════╗${NC}"
    echo -e "  ${GREEN}║   [OK]  ALL TESTS PASSED           ║${NC}"
    echo -e "  ${GREEN}╚════════════════════════════════════╝${NC}"
else
    echo -e "  ${RED}╔════════════════════════════════════╗${NC}"
    echo -e "  ${RED}║   [!!]  ONE OR MORE TESTS FAILED   ║${NC}"
    echo -e "  ${RED}╚════════════════════════════════════╝${NC}"
    echo -e "  ${RED}See the output above or open: $(pwd)/$REPORT_PATH${NC}"
fi
echo ""

# ─────────────────────────────────────────────────────────────────────────────
# STEP 7 — EXIT WITH VITEST'S CODE
# ─────────────────────────────────────────────────────────────────────────────
exit "$VITEST_EXIT_CODE"
