# Installation

## Desktop app (recommended)

Pre-built installers are available on the [Releases page](https://github.com/LuhanMikaelson/ReefScope/releases). The installer bundles the backend, frontend, and segmentation model — no manual setup required.

- **macOS (Apple Silicon)** — download the `.dmg`, open it, and drag ReefScope to Applications. On first launch right-click → Open to approve through Gatekeeper.
- **Windows** — download the `.exe` installer and follow the setup wizard. Windows SmartScreen may warn on first run — click More Info → Run Anyway.

---

## Running from source

### Requirements

| Component | Version |
|---|---|
| Python | 3.11+ |
| Node.js | 18+ |
| npm | 9+ |

A CUDA-capable GPU is optional but recommended for local inference. CPU inference is supported via ONNX Runtime.

### 1. Clone the repository

```bash
git clone https://github.com/LuhanMikaelson/ReefScope.git
cd ReefScope
```

### 2. Backend

```bash
cd ReefScope/backend

python -m venv .venv
source .venv/bin/activate          # macOS / Linux
# .venv\Scripts\activate           # Windows

pip install -r requirements.txt

cp ../../examples/sample_config.env .env
# Edit .env and set SECRET_KEY (generate with: openssl rand -hex 32)

uvicorn app.main:app --reload --port 8000
```

API available at `http://localhost:8000`. Swagger UI at `http://localhost:8000/docs`.

### 3. Frontend

Open a second terminal:

```bash
cd ReefScope/frontend
npm install
npm run dev    # → http://localhost:5173
```

### 4. Model

The segmentation model is not included in the repository. On first inference it is downloaded from HuggingFace and cached locally. Set `HF_TOKEN` in `.env` to authenticate. Alternatively, select **Online (HuggingFace)** in the inference panel to use cloud inference without a local download.

---

## Running tests

```bash
# Backend (99 tests)
cd ReefScope/backend && pytest -v

# Frontend (55 tests)
cd ReefScope/frontend && npm test

# E2E — requires both servers running
cd ReefScope && npx playwright test
```
