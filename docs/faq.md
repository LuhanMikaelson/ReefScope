# FAQ

## Inference

**The model takes a long time to load on first run — is that normal?**

For source builds, yes. On first use the SegFormer-B2 model is downloaded from HuggingFace and cached locally. This is a one-time step; subsequent runs load from cache instantly. The desktop installer bundles the model, so no download is needed.

**Can I run inference without an internet connection?**

Yes, once the model is cached locally (or when using the desktop installer). The HuggingFace API fallback requires internet access.

**Inference fails with "model not loaded".**

Go to the Inference panel and click **Load Model** before submitting images.

**My GPU is not being used.**

ONNX Runtime selects CUDA automatically if a compatible GPU is present. On Windows, DirectML is used as a fallback for non-NVIDIA GPUs. On macOS, Apple Silicon MPS is used. If CPU is still selected, verify the correct ONNX Runtime variant is installed (`onnxruntime-gpu` for CUDA).

---

## Setup

**I get a "SECRET_KEY not set" error when starting the backend.**

Copy `examples/sample_config.env` to `ReefScope/backend/.env` and set `SECRET_KEY`. Generate one with `openssl rand -hex 32`.

**The frontend shows a CORS error.**

Ensure the backend is on port 8000 and the frontend on port 5173. If you change ports, update the CORS origins in `ReefScope/backend/app/main.py`.

**`npm install` fails with peer dependency errors.**

Use Node.js 18 or newer. If errors persist, try `npm install --legacy-peer-deps`.

---

## Desktop app

**macOS: "app is damaged or can't be opened".**

Right-click the app → Open → Open again. Or run `xattr -cr /Applications/ReefScope.app` in Terminal.

**Where does the desktop app store data?**

- macOS: `~/Library/Application Support/ReefScope/`
- Windows: `%APPDATA%\ReefScope\`

---

## Reports

**PDF export is blank or missing charts.**

Ensure `reportlab` is installed (`pip install reportlab`). Chart images are rendered server-side; verify the backend has write access to a temp directory.

**Can I change the health score weights permanently?**

Yes — weight configurations are stored per project. Set them once in the Analysis panel and they persist for all subsequent analyses in that project.
