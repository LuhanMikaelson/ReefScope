# Usage Guide

## Workflow overview

1. **Create a project** — group related dive surveys under one project
2. **Add images** — upload raw underwater photographs to a project
3. **Run inference** — segment images with the SegFormer-B2 model
4. **Review analysis** — inspect coverage breakdowns and health scores
5. **Export reports** — download PDF, CSV, or JSON summaries

---

## Projects

### Creating a project

Click **New Project** from the dashboard. Fill in the project name and optional metadata:

- **Location** — select a dive site on the interactive map, or type coordinates manually
- **Date** — survey date
- **Depth**, **Temperature**, **pH** — environmental parameters

These values become the project defaults and can be propagated to all images via **Apply Metadata**.

### Apply Metadata (waterfall)

From the project detail page, choose **Apply Metadata** to push the project-level location, date, and environmental parameters down to all images that have not been individually overridden. Useful for bulk surveys where all images share the same dive conditions.

### Export / Import

Projects can be exported as a JSON archive (images + analysis results + reports) and re-imported into another ReefScope instance.

---

## Images

### Uploading

Drag and drop or click **Upload Images** to add one or more JPEG/PNG files to a project. Thumbnails are generated automatically.

Each image supports individual metadata (location, depth, temperature, pH) that overrides the project defaults.

### Image detail

Click a thumbnail to open the detail view, which shows:

- Original image alongside the segmentation overlay (when inference has been run)
- Class legend with per-class pixel coverage
- Health score for that image

---

## Inference

### Loading the model

Navigate to **Inference** and click **Load Model**. Choose:

- **Local** — uses the ONNX model on disk (downloads once from HuggingFace on first use for source builds; bundled in the desktop installer)
- **Online (HuggingFace)** — routes inference through the HuggingFace API; requires `HF_TOKEN` in `.env`

Model loading is asynchronous; status is polled automatically.

### Running inference

Select images and click **Run Inference**. Progress is shown per image. Results are stored and immediately available in the Analysis view.

---

## Analysis

The analysis dashboard shows:

- **Coverage breakdown** — donut chart and table of benthic class percentages
- **Health score** — weighted aggregate score (0–100) computed from class coverages
- **Alerts** — warnings for bleaching levels above threshold or crown-of-thorns presence
- **Weight configuration** — adjust per-class weights to reflect local ecological priorities

Analysis can be run at the project level (all images) or filtered to a subset.

---

## Notifications

The bell icon in the top bar shows a live count of unread alerts. Alerts are colour-coded — red for critical (e.g. crown-of-thorns detected), orange for warnings (e.g. high bleaching). Clicking a notification navigates directly to the relevant image.

---

## Reports

### Generating a report

From the Reports tab, click **Generate Report**. Choose the scope:

- **Project** — summary across all sites and images
- **Site** — summary for a single dive site
- **Image** — single-image detail report

### Export formats

| Format | Contents |
|---|---|
| PDF | Formatted report with coverage charts, health scores, and image thumbnails |
| CSV | Raw per-class coverage data, suitable for external analysis |
| JSON | Full structured data including metadata, coverage, weights, and scores |
