# Methodology

## Model

ReefScope uses **SegFormer-B2**, a transformer-based semantic segmentation model, fine-tuned on the Coralscapes dataset by EPFL-ECEO. The model is hosted on HuggingFace at [`EPFL-ECEO/coralscapes-segformer-b2`](https://huggingface.co/EPFL-ECEO/coralscapes-segformer-b2).

At runtime, the model is exported to ONNX format and executed via ONNX Runtime, supporting both CPU and GPU (CUDA / DirectML / MPS) inference without requiring a full PyTorch installation in production.

---

## Coralscapes Classes (39)

| Category | Classes |
|---|---|
| Live coral | branching alive, massive alive, acropora alive, table acropora alive, pocillopora alive, stylophora alive, millepora, turbinaria |
| Bleached coral | branching bleached, massive/meandering bleached, other coral bleached |
| Dead coral | branching dead, massive/meandering dead, other coral dead, table acropora dead |
| Substrate | sand, rubble, algae covered substrate, unknown hard substrate |
| Fauna | fish, clam, sea cucumber, sea urchin, sponge, anemone, other animal |
| Threats | crown of thorn starfish |
| Other | seagrass, trash, human, transect tools, transect line, background, dark |

---

## Health Scoring Algorithm

The reef health score is a weighted sum of per-class pixel coverages, normalized to a 0–100 scale.

Each class is assigned a **base weight** reflecting its ecological significance:

- Live coral classes carry positive weight (contribution to health)
- Bleached and dead coral carry negative weight (degradation indicators)
- Substrate and fauna classes carry small neutral weights
- Crown-of-thorns starfish carries a strong negative penalty

The formula:

```
raw_score = Σ (coverage_i × weight_i)   for all classes i
health_score = clamp(raw_score × scale, 0, 100)
```

Weights are configurable per project via the Analysis panel. The defaults reflect standard reef health assessment conventions.

### Alerts

Two automatic alerts are generated:

1. **High bleaching** — triggered when combined bleached coral coverage exceeds a configurable threshold (default 20%)
2. **Crown-of-thorns present** — triggered when any crown-of-thorns coverage is detected

---

## Training Pipeline

The model training code is in `Model/src/`. It uses the HuggingFace `transformers` library to fine-tune SegFormer-B2 on the Coralscapes dataset.

| File | Purpose |
|---|---|
| `train.py` | Main training loop, optimizer, scheduler, checkpointing |
| `dataset.py` | Dataset loading and preprocessing |
| `model.py` | Model initialization and configuration |
| `eval.py` | Evaluation metrics (mIoU, per-class IoU) |
| `train.ipynb` | Interactive training with progress visualization |
| `dataCollection.ipynb` | Dataset download and inspection |
