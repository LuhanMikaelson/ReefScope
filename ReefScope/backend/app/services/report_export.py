"""Report export service: PDF, CSV, JSON rendering."""

from __future__ import annotations

import csv
import io
import json

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models.report import ReportContent


def export_json(content: ReportContent) -> bytes:
    """Export report content as pretty-printed JSON."""
    return json.dumps(content.model_dump(), indent=2, default=str).encode("utf-8")


_FACTORS_ORDER = [
    "live_coral", "bleached_coral", "dead_coral",
    "algae", "cot", "other_organisms",
]


def export_csv(content: ReportContent) -> bytes:
    """Export report as a clean, single-table CSV ready for analysis.

    Metadata (project, date, location, temperature) is written as comment
    lines prefixed with '#' so they are skipped by pandas/R comment readers
    while remaining human-readable.  The data table follows immediately with
    one header row and one row per image.
    """
    buf = io.StringIO()

    # ── Metadata comment block ────────────────────────────────────────────
    meta_section = next(
        (s for s in content.sections if s.section_type == "metadata"), None
    )
    meta = meta_section.data if meta_section and isinstance(meta_section.data, dict) else {}

    buf.write(f"# project: {content.project_name}\n")
    buf.write(f"# report_type: {content.report_type}\n")
    buf.write(f"# generated_at: {content.generated_at}\n")
    if meta.get("location"):
        buf.write(f"# location: {meta['location']}\n")
    if meta.get("date_range"):
        buf.write(f"# date_range: {meta['date_range']}\n")
    if meta.get("temperature") is not None:
        buf.write(f"# temperature_c: {meta['temperature']}\n")
    if meta.get("ph") is not None:
        buf.write(f"# ph: {meta['ph']}\n")

    # ── Find health section ───────────────────────────────────────────────
    health_section = next(
        (s for s in content.sections if s.section_type == "health"), None
    )
    if health_section is None or not isinstance(health_section.data, dict):
        buf.write("# no health scoring data available\n")
        return buf.getvalue().encode("utf-8")

    health_data = health_section.data
    per_image = health_data.get("per_image_scores", [])
    weights = health_data.get("weights", {})

    # Single-image report: wrap the single score as one row
    if not per_image and health_data.get("score") is not None:
        per_image = [{
            "image_id": meta.get("image_id", "image"),
            "score": health_data["score"],
            "grade": health_data.get("grade", ""),
            "factors": health_data.get("factors", {}),
            "condition": "",
        }]

    # ── Write weights as comments ─────────────────────────────────────────
    if weights:
        coeffs = ", ".join(f"{k}={v}" for k, v in weights.items())
        buf.write(f"# weights: {coeffs}\n")

    writer = csv.writer(buf)

    # ── Header row ────────────────────────────────────────────────────────
    header = ["image_id"]
    for f in _FACTORS_ORDER:
        header += [f"{f}_pct", f"{f}_coeff"]
    header += ["health_score", "grade", "condition"]
    writer.writerow(header)

    # ── Data rows ─────────────────────────────────────────────────────────
    for item in per_image:
        row = [item["image_id"]]
        item_factors = item.get("factors") or {}
        for f in _FACTORS_ORDER:
            row.append(round(float(item_factors.get(f, 0)), 4))
            row.append(weights.get(f, ""))
        row += [item["score"], item["grade"], item.get("condition", "")]
        writer.writerow(row)

    return buf.getvalue().encode("utf-8")


def _write_csv_dict(writer: csv.writer, section_type: str, data: dict) -> None:
    """Write a dict section to CSV based on its type."""
    if section_type == "coverage":
        factors = data.get("factors") or data.get("coverage", {})
        if factors:
            writer.writerow(["Factor", "Percentage"])
            for k, v in factors.items():
                writer.writerow([k, v])

    elif section_type == "health":
        per_image = data.get("per_image_scores", [])
        weights = data.get("weights", {})
        factors_order = [
            "live_coral", "bleached_coral", "dead_coral",
            "algae", "cot", "other_organisms",
        ]
        if per_image and per_image[0].get("factors"):
            header = ["image_id"]
            for f in factors_order:
                header += [f"{f}_pct", f"{f}_coeff"]
            header += ["health_score", "grade", "condition"]
            writer.writerow(header)
            for item in per_image:
                row = [item["image_id"]]
                item_factors = item.get("factors", {})
                for f in factors_order:
                    row.append(round(item_factors.get(f, 0), 4))
                    row.append(weights.get(f, ""))
                row += [item["score"], item["grade"], item.get("condition", "")]
                writer.writerow(row)
        elif per_image:
            writer.writerow(["image_id", "health_score", "grade", "condition"])
            for item in per_image:
                writer.writerow([item["image_id"], item["score"], item["grade"], item.get("condition", "")])
        else:
            for k, v in data.items():
                if not isinstance(v, (dict, list)):
                    writer.writerow([k, v])

    elif section_type == "alerts":
        alerts = data.get("alerts", [])
        if alerts:
            writer.writerow(["Level", "Type", "Message", "Value"])
            for a in alerts:
                writer.writerow([a["level"], a["type"], a["message"], a["value"]])

    elif section_type == "subproject_summaries":
        subs = data.get("subprojects", [])
        if subs:
            writer.writerow(["Subproject", "Score", "Grade", "Images", "Analyzed"])
            for s in subs:
                writer.writerow([
                    s["subproject_name"], s["mean_score"], s["grade"],
                    s["image_count"], s["analyzed_count"],
                ])

    elif section_type == "images":
        for label in ("best", "worst"):
            items = data.get(label, [])
            if items:
                writer.writerow([f"{label.capitalize()} Images"])
                writer.writerow(["Image ID", "Score", "Grade"])
                for item in items:
                    writer.writerow([item["image_id"], item["score"], item["grade"]])

    else:
        for k, v in data.items():
            if not isinstance(v, (dict, list)):
                writer.writerow([k, v])


def export_pdf(content: ReportContent) -> bytes:
    """Export report content as a professional PDF."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        fontSize=22,
        spaceAfter=12,
    )
    heading_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontSize=14,
        spaceBefore=16,
        spaceAfter=8,
        textColor=colors.HexColor("#1565C0"),
    )
    body_style = styles["Normal"]

    elements: list = []

    # Title page
    elements.append(Paragraph("ReefScope Report", title_style))
    elements.append(Paragraph(f"Project: {content.project_name}", body_style))
    elements.append(Paragraph(f"Type: {content.report_type.title()}", body_style))
    elements.append(Paragraph(f"Generated: {content.generated_at}", body_style))
    elements.append(Spacer(1, 12))

    # Sections
    for section in content.sections:
        elements.append(Paragraph(section.title, heading_style))

        if isinstance(section.data, str):
            elements.append(Paragraph(section.data, body_style))
        elif isinstance(section.data, dict):
            _render_pdf_section(elements, section.section_type, section.data, body_style)

        elements.append(Spacer(1, 8))

    doc.build(elements)
    return buf.getvalue()


def _render_pdf_section(
    elements: list, section_type: str, data: dict, body_style
) -> None:
    """Render a dict section into PDF elements."""
    description = data.get("description")
    if description:
        elements.append(Paragraph(str(description), body_style))
        elements.append(Spacer(1, 6))

    if section_type == "coverage":
        factors = data.get("factors") or data.get("coverage", {})
        if factors:
            table_data = [["Factor", "Percentage (%)"]]
            for k, v in factors.items():
                table_data.append([k.replace("_", " ").title(), f"{v:.1f}" if isinstance(v, float) else str(v)])
            _add_table(elements, table_data)

    elif section_type == "health":
        per_image = data.get("per_image_scores", [])
        if per_image:
            # Limit to 50 rows in PDF
            table_data = [["Image ID", "Score", "Grade"]]
            for item in per_image[:50]:
                table_data.append([item["image_id"][:12] + "...", str(item["score"]), item["grade"]])
            _add_table(elements, table_data)
            if len(per_image) > 50:
                elements.append(Paragraph(
                    f"... and {len(per_image) - 50} more images (see CSV/JSON export for full data)",
                    body_style,
                ))

        dist = data.get("score_distribution")
        if dist:
            table_data = [["Grade", "Count"]]
            for grade, count in dist.items():
                table_data.append([grade.title(), str(count)])
            _add_table(elements, table_data)

    elif section_type == "alerts":
        alerts = data.get("alerts", [])
        if not alerts:
            elements.append(Paragraph("No alerts.", body_style))
        else:
            table_data = [["Level", "Type", "Message"]]
            for a in alerts:
                table_data.append([a["level"].upper(), a["type"], a["message"]])
            _add_table(elements, table_data, alert=True)

    elif section_type == "subproject_summaries":
        subs = data.get("subprojects", [])
        if subs:
            table_data = [["Subproject", "Score", "Grade", "Images"]]
            for s in subs:
                table_data.append([
                    s["subproject_name"],
                    str(s["mean_score"]),
                    s["grade"],
                    str(s["image_count"]),
                ])
            _add_table(elements, table_data)

    elif section_type == "images":
        for label in ("best", "worst"):
            items = data.get(label, [])
            if items:
                elements.append(Paragraph(f"{label.capitalize()} Scoring Images:", body_style))
                table_data = [["Image ID", "Score", "Grade"]]
                for item in items:
                    table_data.append([item["image_id"][:12] + "...", str(item["score"]), item["grade"]])
                _add_table(elements, table_data)

    elif section_type == "metadata":
        table_data = [["Property", "Value"]]
        for k, v in data.items():
            if k == "description":
                continue
            if isinstance(v, (dict, list)):
                v = json.dumps(v)
            table_data.append([k.replace("_", " ").title(), str(v) if v is not None else "N/A"])
        _add_table(elements, table_data)

    elif section_type == "methodology":
        sampling = data.get("sampling", {})
        if sampling:
            elements.append(Paragraph(
                f"Total images: {sampling.get('total_images', 'N/A')}, "
                f"Sampled: {sampling.get('sampled_images', 'N/A')}, "
                f"{'Random sampling applied' if sampling.get('was_sampled') else 'All images included'}",
                body_style,
            ))


def _add_table(elements: list, table_data: list, alert: bool = False) -> None:
    """Add a styled table to elements."""
    table = Table(table_data, repeatRows=1)
    style_commands = [
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1565C0")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5F5F5")]),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]

    if alert:
        for i, row in enumerate(table_data[1:], start=1):
            if row[0] == "CRITICAL":
                style_commands.append(
                    ("TEXTCOLOR", (0, i), (0, i), colors.red)
                )

    table.setStyle(TableStyle(style_commands))
    elements.append(table)
    elements.append(Spacer(1, 8))
