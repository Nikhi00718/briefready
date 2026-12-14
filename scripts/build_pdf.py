"""Render docs/pdf/round3.html (or the page given as the third argument) to a PDF with the installed Edge and save page previews.

Usage: uv run --no-project --with playwright --with pypdfium2 --with pillow python scripts/build_pdf.py OUT.pdf [PREVIEW_DIR] [PAGE.html]
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else root / "docs" / "pdf" / "round3.html"
out_pdf = pathlib.Path(sys.argv[1]).resolve()
preview_dir = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    page = browser.new_page()
    page.goto(src.as_uri())
    page.wait_for_load_state("networkidle")
    overflow = page.evaluate(
        """() => [...document.querySelectorAll('.page')].map((pg, i) => {
            const box = pg.getBoundingClientRect();
            let maxBottom = 0;
            pg.querySelectorAll('*').forEach(el => {
              if (el.closest('.foot')) return;
              const r = el.getBoundingClientRect();
              if (r.height > 0) maxBottom = Math.max(maxBottom, r.bottom);
            });
            return {page: i + 1, spare_px: Math.round(box.bottom - 40 - maxBottom)};
        })"""
    )
    for row in overflow:
        print(row)
    page.pdf(path=str(out_pdf), prefer_css_page_size=True, print_background=True)
    browser.close()

print("wrote", out_pdf)
if preview_dir:
    import pypdfium2 as pdfium

    preview_dir.mkdir(parents=True, exist_ok=True)
    doc = pdfium.PdfDocument(str(out_pdf))
    for i in range(len(doc)):
        doc[i].render(scale=1.2).to_pil().save(preview_dir / f"p{i + 1:02d}.png")
    print("pages", len(doc))
