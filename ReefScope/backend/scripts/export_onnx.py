#!/usr/bin/env python3
"""
One-time export: SegFormer → ONNX.

Run from the repo root (needs torch + transformers in the environment):

    python3 backend/scripts/export_onnx.py

Produces reefscope_segformer.onnx in the current directory.
The file is ~350 MB (fp32).  For a ~175 MB INT8 version pass --quantize.

The exported model expects:
  input  "pixel_values"  float32  (1, 3, 1024, 1024)  ImageNet-normalised
  output "logits"        float32  (1, 40,  256,  256)  raw class scores
Upsampling to full resolution is done in inference_engine.py, not here.
"""
from __future__ import annotations

import argparse
import pathlib

import torch
from transformers import SegformerForSemanticSegmentation

DEFAULT_MODEL_ID = "EPFL-ECEO/segformer-b2-finetuned-coralscapes-1024-1024"
DEFAULT_OUT = pathlib.Path("reefscope_segformer.onnx")


def export(model_id: str, out: pathlib.Path, cache_dir: str | None) -> None:
    print(f"Loading {model_id} …")
    model = SegformerForSemanticSegmentation.from_pretrained(
        model_id,
        cache_dir=cache_dir,
    ).eval()

    dummy = torch.zeros(1, 3, 1024, 1024)

    print(f"Exporting to {out} …")
    torch.onnx.export(
        model,
        (dummy,),           # positional args tuple for legacy exporter
        str(out),
        opset_version=17,
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        dynamo=False,       # use legacy TorchScript-based exporter (no onnxscript dep)
    )
    size_mb = out.stat().st_size / 1_000_000
    print(f"Exported → {out}  ({size_mb:.0f} MB)")


def quantize(onnx_path: pathlib.Path) -> pathlib.Path:
    from onnxruntime.quantization import quantize_dynamic, QuantType

    out = onnx_path.with_name(onnx_path.stem + "_int8.onnx")
    print(f"Quantizing to INT8 → {out} …")
    quantize_dynamic(str(onnx_path), str(out), weight_type=QuantType.QInt8)
    size_mb = out.stat().st_size / 1_000_000
    print(f"Quantized → {out}  ({size_mb:.0f} MB)")
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Export SegFormer to ONNX.")
    parser.add_argument("--model-id", default=DEFAULT_MODEL_ID)
    parser.add_argument("--out", type=pathlib.Path, default=DEFAULT_OUT)
    parser.add_argument("--cache-dir", default=None, help="HF cache directory")
    parser.add_argument("--quantize", action="store_true", help="also produce an INT8 version")
    args = parser.parse_args()

    export(args.model_id, args.out, args.cache_dir)
    if args.quantize:
        quantize(args.out)


if __name__ == "__main__":
    main()
