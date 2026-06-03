<p align="center">
  <img src="assets/ReefScope.svg" width="110" alt="ReefScope logo"/>
</p>

<h1 align="center">ReefScope</h1>

<p align="center">
  <em>AI-powered coral reef health assessment for field researchers</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white" alt="Python"/>
  <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white" alt="FastAPI"/>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React"/>
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/PyTorch-2.x-EE4C2C?logo=pytorch&logoColor=white" alt="PyTorch"/>
  <img src="https://img.shields.io/badge/HuggingFace-Transformers-FFD21E?logo=huggingface&logoColor=black" alt="HuggingFace"/>
  <img src="https://img.shields.io/badge/License-MIT-22c55e" alt="MIT License"/>
  <img src="https://img.shields.io/badge/Tests-169_passing-22c55e" alt="Tests"/>
</p>

---

## Overview

ReefScope uses deep learning to automatically analyze coral reef images, identifying benthic organisms across 39 categories and computing weighted health scores. It is built for marine biologists conducting underwater photographic surveys in remote locations with limited connectivity.

Inference runs locally on the researcher's machine (CPU or GPU). When network access is available, a HuggingFace API fallback provides cloud-based inference without requiring local model setup.

---

## Key Features

- **Semantic segmentation** — SegFormer-B2 model trained on the [Coralscapes](https://huggingface.co/datasets/EPFL-ECEO/coralscapes) dataset, 39 benthic classes
- **Weighted health scoring** — configurable per-class weights, alerts for bleaching and crown-of-thorns presence
- **Project management** — hierarchical projects → sites → images with metadata waterfall
- **Report generation** — PDF, CSV, and JSON export at project, site, and image level
- **Offline-first** — fully functional without internet; HuggingFace fallback when online
- **Interactive map** — Leaflet-based dive site picker with GPS coordinate capture
- **Desktop app** — packaged macOS and Windows installers (see [Releases](../../releases))

---

## Architecture

```
ReefScope/
├── frontend/          React 19 + TypeScript + Vite + Redux Toolkit + Material-UI
├── backend/           FastAPI + SQLAlchemy (async) + SQLite + SegFormer inference
├── e2e/               Playwright end-to-end test suite
└── Model/src/         SegFormer-B2 training pipeline
```

### Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Redux Toolkit, Material-UI, Vite |
| Backend | FastAPI, SQLAlchemy (async), Pydantic v2, SQLite |
| ML | PyTorch, HuggingFace Transformers, SegFormer-B2, ONNX Runtime |
| Maps | Leaflet + React-Leaflet |
| Charts | Chart.js + react-chartjs-2 |
| Reports | ReportLab (PDF), JSON, CSV |
| Testing | Pytest (99), Vitest (55), Playwright (15) |

---

## Installation

See [docs/installation.md](docs/installation.md) for the full setup guide.

**Quick start:**

```bash
# Backend
cd ReefScope/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp ../../examples/sample_config.env .env   # fill in SECRET_KEY
uvicorn app.main:app --reload --port 8000

# Frontend (separate terminal)
cd ReefScope/frontend
npm install
npm run dev    # → http://localhost:5173
```

The segmentation model is bundled in the desktop installers. For source builds, it is downloaded automatically on first inference.

---

## API Reference

42 REST endpoints across 6 modules. See [docs/api.md](docs/api.md) for the full reference.

| Module | Endpoints | Description |
|---|---|---|
| Auth | 10 | Register, login, JWT, profile, password recovery, avatar |
| Projects | 9 | CRUD, hierarchy, thumbnails, metadata waterfall, export/import |
| Images | 5 | Upload (multi-file), list, get, thumbnail, delete |
| Inference | 4 | Model status, load, run, poll task |
| Analysis | 5 | Batch analysis, health scoring, weight configuration |
| Reports | 9 | Generate, list, get, delete, export (PDF/CSV/JSON) |

---

## Documentation

| Document | Description |
|---|---|
| [Installation](docs/installation.md) | Environment setup, dependencies, configuration |
| [Usage](docs/usage.md) | Workflows, features, and interface guide |
| [API Reference](docs/api.md) | All 42 REST endpoints |
| [Methodology](docs/methodology.md) | Model architecture, health scoring algorithm, Coralscapes classes |
| [FAQ](docs/faq.md) | Troubleshooting and common questions |

---

## Test Coverage

```
Backend    99 tests   (28 unit + 71 integration)
Frontend   55 tests   (17 unit + 8 component + 30 Redux)
E2E        15 specs   (Playwright — auth, projects, analysis)
─────────────────────────────────────────────────────────
Total     169 tests
```

---

## Authors

| | Name | GitHub |
|---|---|---|
| | Luhan Mikaelson | [@LuhanMikaelson](https://github.com/LuhanMikaelson) |
| | Taniya Dibaee | [@Taniya-Diba](https://github.com/Taniya-Diba) |
| | Ivan Mitriakhin | [@ivan-mitriakhin](https://github.com/ivan-mitriakhin) |

---

## Citation

If you use ReefScope in your research, please cite:

```bibtex
@software{reefscope2026,
  author  = {Mikaelson, Luhan and Dibaee, Taniya and Mitriakhin, Ivan},
  title   = {ReefScope: AI-Powered Coral Reef Health Assessment},
  year    = {2026},
  version = {1.2.0},
  license = {MIT},
  url     = {https://github.com/LuhanMikaelson/ReefScope}
}
```

A `CITATION.cff` file is included for automated citation tools.

---

## Acknowledgments

- **[EPFL-ECEO](https://www.epfl.ch/labs/eceo/)** for the [Coralscapes dataset](https://huggingface.co/datasets/EPFL-ECEO/coralscapes)
- **[HuggingFace](https://huggingface.co/)** for model hosting and the Transformers library

---

## License

MIT — see [LICENSE](LICENSE).

---

<p align="center">
  Built for coral reef conservation
  <br/>
  🪸 🐠 🌊 🐡 🦀 🐙 🦈 🐢
  <br/>
  <em>Protecting our oceans, one image at a time</em>
</p>
