"""Regenerate the three one-page upload samples with ReportLab."""

import json
import os
from pathlib import Path
from textwrap import wrap

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "fixtures" / "documents"


def render(doc):
    pdf = Canvas(str(TARGET / f"{doc['id']}.pdf"), pagesize=A4, invariant=True)
    width, height = A4
    ink, quiet = HexColor("#192938"), HexColor("#506371")
    accent = HexColor({"agreement": "#795329", "ac": "#1A7274", "two_wheeler": "#384E88"}[doc["domain"]])

    def line(x, y, text, size=11, font="Helvetica", color=ink):
        pdf.setFillColor(color)
        pdf.setFont(font, size)
        pdf.drawString(x, y, text)

    pdf.setTitle(doc["title"])
    pdf.setAuthor("BachatCopilot synthetic fixtures")
    pdf.setFillColor(accent)
    pdf.rect(0, height-9, width, 9, fill=1, stroke=0)
    line(44, 775, doc["issuer"].upper(), 12, "Helvetica-Bold", accent)
    line(44, 721, doc["title"], 29, "Helvetica-Bold")
    line(44, 688, f"Prepared {doc['date']}     /     Currency INR", 11, color=quiet)
    y = 646
    for note in doc["notes"]:
        for part in wrap(note, 80):
            line(44, y, part)
            y -= 17
    y -= 34
    if doc["domain"] == "agreement":
        for clause in doc["clauses"]:
            line(44, y, f"{clause['id']}.  {clause['type'].replace('_', ' ').upper()}", 10, "Helvetica-Bold", accent)
            for part in wrap(clause["text"], 78):
                y -= 18
                line(44, y, part, 12)
            y -= 34
    else:
        entry_font = "Helvetica"
        if doc["domain"] == "two_wheeler":
            font_path = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/segoepr.ttf"
            if font_path.is_file():
                pdfmetrics.registerFont(TTFont("WorkshopWriting", str(font_path)))
                entry_font = "WorkshopWriting"
            else:
                entry_font = "Helvetica-Oblique"
        if doc.get("city"):
            line(44, y, f"Service location: {doc['city']}")
            y -= 36
        pdf.setFillColor(HexColor("#EDF2F4"))
        pdf.rect(40, y-10, width-80, 29, fill=1, stroke=0)
        for x, title in [(46, "DESCRIPTION"), (335, "QTY"), (384, "UNIT / INR"), (477, "AMOUNT / INR")]:
            line(x, y, title, 9, "Helvetica-Bold", quiet)
        for row in doc["lines"]:
            y -= 43
            line(46, y, row["description"], font=entry_font)
            line(344, y, str(row["quantity"]), font=entry_font)
            for right, key in [(438, "unit_paise"), (550, "line_paise")]:
                pdf.drawRightString(right, y, format_amount(row[key]))
            pdf.setStrokeColor(HexColor("#D6DFE3"))
            pdf.line(44, y-13, 552, y-13)
        y -= 54
        line(44, y, "Total estimate", 15, "Helvetica-Bold")
        pdf.drawRightString(550, y, "INR " + format_amount(doc["printed_total_paise"]))
    pdf.setStrokeColor(accent)
    pdf.line(44, 84, 550, 84)
    line(44, 62, "Synthetic demo document  /  BachatCopilot", 10, color=quiet)
    line(527, 62, "1 / 1", 9, color=quiet)
    pdf.showPage()
    pdf.save()


def format_amount(paise):
    return f"{paise // 100:,}.{paise % 100:02d}"


if __name__ == "__main__":
    TARGET.mkdir(parents=True, exist_ok=True)
    for path in sorted((ROOT / "fixtures").glob("*.json")):
        render(json.loads(path.read_text(encoding="utf-8")))
