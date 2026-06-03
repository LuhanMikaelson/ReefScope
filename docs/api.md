# API Reference

Base URL: `http://localhost:8000`

Interactive docs: `http://localhost:8000/docs` (Swagger UI)

All protected endpoints require a Bearer token in the `Authorization` header, obtained from `POST /auth/login`.

---

## Auth — 10 endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Create a new account |
| POST | `/auth/login` | Login, returns JWT access token |
| GET | `/auth/me` | Get current user profile |
| PUT | `/auth/me` | Update profile (name, email) |
| PUT | `/auth/me/password` | Change password |
| POST | `/auth/forgot-password` | Request password reset email |
| POST | `/auth/reset-password` | Reset password with token |
| POST | `/auth/me/avatar` | Upload profile avatar |
| DELETE | `/auth/me/avatar` | Delete profile avatar |
| POST | `/auth/refresh` | Refresh access token |

---

## Projects — 9 endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/projects/` | List all projects for current user |
| POST | `/projects/` | Create a new project |
| GET | `/projects/{id}` | Get project detail |
| PUT | `/projects/{id}` | Update project metadata |
| DELETE | `/projects/{id}` | Delete project and all contents |
| GET | `/projects/{id}/thumbnail` | Get project thumbnail image |
| POST | `/projects/{id}/apply-metadata` | Push project metadata to all images |
| GET | `/projects/{id}/export` | Export project as JSON archive |
| POST | `/projects/import` | Import a project JSON archive |

---

## Images — 5 endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/projects/{id}/images` | Upload one or more images (multipart) |
| GET | `/projects/{id}/images` | List images in a project |
| GET | `/images/{id}` | Get image detail and metadata |
| GET | `/images/{id}/thumbnail` | Get image thumbnail |
| DELETE | `/images/{id}` | Delete image |

---

## Inference — 4 endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/inference/status` | Get current model status |
| POST | `/inference/load` | Load model (local ONNX or HuggingFace API) |
| POST | `/inference/run` | Submit images for inference (async task) |
| GET | `/inference/task/{task_id}` | Poll inference task status and results |

---

## Analysis — 5 endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/analysis/batch` | Run analysis on a set of inference results |
| GET | `/analysis/project/{id}` | Get project-level analysis summary |
| GET | `/analysis/image/{id}` | Get per-image analysis result |
| GET | `/analysis/weights/{id}` | Get health score weight configuration |
| PUT | `/analysis/weights/{id}` | Update health score weights for a project |

---

## Reports — 9 endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/reports/generate` | Generate a report (project / site / image scope) |
| GET | `/reports/project/{id}` | List reports for a project |
| GET | `/reports/{id}` | Get report detail |
| DELETE | `/reports/{id}` | Delete a report |
| GET | `/reports/{id}/export/pdf` | Download report as PDF |
| GET | `/reports/{id}/export/csv` | Download report as CSV |
| GET | `/reports/{id}/export/json` | Download report as JSON |
| GET | `/reports/image/{image_id}` | List reports for a specific image |
| POST | `/reports/image/{image_id}/generate` | Generate a single-image report |
