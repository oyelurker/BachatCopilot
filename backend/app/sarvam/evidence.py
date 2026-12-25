"""Render bounded crops only; discard the upload when processing finishes."""

import base64
import io
import threading

import pypdfium2
from PIL import Image, ImageDraw

PDF_LOCK = threading.Lock()


def crops(payload, content_type, bill):
    if content_type == "application/pdf":
        # PDFium calls must be serialized within a process.
        with PDF_LOCK, pypdfium2.PdfDocument(payload) as pdf:
            return render_matches(bill, lambda page: pdf[page - 1].render(scale=1.5).to_pil().copy(), len(pdf))
    with Image.open(io.BytesIO(payload)) as image:
        image.thumbnail((2000, 2000))
        return render_matches(bill, lambda _: image.copy(), 1)


def render_matches(bill, load_page, page_count):
    pages = {}
    targets = [(row["id"], row["evidence"]["amount"]) for row in bill["lines"]]
    targets.append(("printed_total", bill["printed_total_evidence"]))
    result = {}
    for key, evidence in targets:
        box, page = evidence["bbox_norm"], evidence["page_num"]
        if not box or type(page) is not int or not 1 <= page <= page_count:
            continue
        if page not in pages:
            pages[page] = load_page(page).convert("RGB")
        image = pages[page]
        width, height = image.size
        x1, y1, x2, y2 = box
        top = max(0, int(y1 * height) - 8)
        crop = image.crop((0, top, width, min(height, int(y2 * height) + 8)))
        overlay = Image.new("RGBA", crop.size)
        ImageDraw.Draw(overlay).rectangle(
            (x1 * width, y1 * height - top, x2 * width, y2 * height - top),
            fill=(255, 210, 60, 90), outline=(183, 115, 0, 230), width=2,
        )
        crop = Image.alpha_composite(crop.convert("RGBA"), overlay).convert("RGB")
        crop.thumbnail((900, 220))
        with io.BytesIO() as buffer:
            crop.save(buffer, format="JPEG", quality=85)
            result[key] = "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
    return result
