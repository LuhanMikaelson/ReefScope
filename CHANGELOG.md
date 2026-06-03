# Changelog

## [1.2.0] — 2026-06-03

### Added
- Notifications system with live unread-count badge, colour-coded alerts (critical/warning), and notification sound
- Clicking a notification navigates to the relevant image with a highlight flash
- Health alerts generated from both image batch analysis and video analysis
- Footer added to every page

### Fixed
- Login page username field label incorrectly showed "Email"
- Report viewer best/worst case "View" button now correctly loads the image
- Notification sound WAV correctly bundled in the packaged app
- Snackbar toast uses correct brand colours

### Build
- Installer size reduced (scipy excluded from bundle)
- Stale transformers dependency removed

---

## [1.1.0] — 2026-06-01

### Changed
- Replaced bundled PyTorch stack with ONNX Runtime — installer size reduced from ~2.5 GB to ~500–600 MB
- GPU acceleration on Windows: NVIDIA GPUs use CUDA automatically; any other GPU uses DirectML
- Segmentation model (~110 MB) now bundled inside the installer — no separate download on first launch
- Inference output numerically identical to the previous PyTorch backend (100% pixel agreement verified)

---

## [1.0.0] — 2026-06-01

Initial public release.

### Added
- Full-stack coral reef health assessment platform (React 19 + FastAPI)
- SegFormer-B2 semantic segmentation over 39 Coralscapes benthic classes
- HuggingFace API fallback for inference without a local GPU
- Project and image management with multi-file upload
- Weighted health scoring algorithm with configurable per-class weights
- Report generation at project, site, and image level
- PDF, CSV, and JSON report export
- Interactive map-based dive site picker (Leaflet)
- JWT authentication with avatar upload, password recovery
- Project metadata waterfall (apply site settings to all images)
- 169 automated tests — backend unit + integration, frontend unit + component + Redux, Playwright E2E
- Desktop installer for macOS (Apple Silicon) and Windows
