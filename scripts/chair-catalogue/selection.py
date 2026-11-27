"""One-page PDF for a short chair selection (no prices).

Usage (from the project root):
    python scripts/chair-catalogue/selection.py [output.pdf]

Reuses the catalogue's styling and image helpers from build.py; the items
are listed in ITEMS below.
"""
import os
import subprocess
import sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402

ITEMS = [
    {
        'code': 'FSSOFADGREY', 'name': 'Lounge Armchair', 'colour': 'Dark Grey',
        'size': 'H73 × D64 × W64 cm', 'qty': 500,
        'desc': 'PU leather, dark grey with quilted light-grey back, wooden legs.',
        'image': 'public/products/osfam/FSSOFADGREY.jpg',
    },
    {
        'code': 'FSSOFABEIGE1', 'name': 'Armchair', 'colour': 'Cream',
        'size': 'H75 × D80 × W80 cm', 'qty': 10,
        'desc': 'Cream PU leather seat and back in a faceted grey base.',
        'image': 'scripts/chair-catalogue/photos/FSSOFABEIGE1.jpg',
    },
    {
        'code': '', 'name': 'Banquet Chair', 'colour': 'Black',
        'size': '', 'qty': 100,
        'desc': 'Black banquet chair with upholstered seat.',
        'image': 'public/event-studio/furniture/photos/wh-banquet-chair.jpg',
    },
]

EXTRA_CSS = '''
.sel-list { display: grid; gap: 6mm; margin-top: 8mm; }
.sel-row { display: flex; height: 66mm; border: 0.6pt solid var(--line); border-radius: 3mm; overflow: hidden; }
.sel-row .photo { flex: 0 0 78mm; }
.sel-row .photo img { max-width: 86%; max-height: 58mm; }
.sel-row .info { flex: 1; padding: 8mm 8mm 0; }
.sel-row .info h3 { font-size: 15pt; }
.sel-row .size { font-size: 10pt; margin-top: 3mm; }
.sel-row .size span { width: 11mm; }
.sel-row .info p { font-size: 10pt; margin-top: 3mm; }
.sel-row .ref { font-size: 8.5pt; }
.sel-note { margin-top: 6mm; font-size: 8pt; color: var(--muted); }
'''


def row(item):
    ref = f'<span class="ref">Ref. {build.esc(item["code"])}</span>' if item['code'] else ''
    size = f'<div class="size"><span>Size</span>{build.esc(item["size"])}</div>' if item['size'] else ''
    qty = f'<div class="size qty"><span>Qty</span><b>{item["qty"]:,}</b> pcs available</div>'
    return f'''
    <article class="sel-row">
      <div class="photo"><img src="{build.img_data_uri(item["image"])}" alt=""></div>
      <div class="info">
        <div class="title-row"><h3>{build.esc(item["name"])}</h3><span class="chip">{build.esc(item["colour"])}</span></div>
        {ref}{size}{qty}
        <p>{build.esc(item["desc"])}</p>
      </div>
    </article>'''


def build_html():
    logo = build.img_data_uri('public/branding/pico-logo.png', 900, keep_alpha=True)
    css = open(os.path.join(build.HERE, 'catalogue.css'), encoding='utf-8').read() + EXTRA_CSS
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Pico Chair Selection</title>
<style>{css}</style></head><body>
<section class="page inner">
  <header class="page-head">
    <img class="logo-sm" src="{logo}" alt="Pico">
    <span class="head-label">Chair Selection</span>
  </header>
  <div class="section-title"><span class="bar"></span><h2>Chair Selection</h2></div>
  <div class="sel-list">{''.join(row(i) for i in ITEMS)}</div>
  <p class="sel-note">Photos are for reference. Quantities show current stock as of {date.today().strftime('%d %B %Y')}; availability for your dates is confirmed with your quotation.</p>
  <footer class="page-foot">
    <span>{build.CONTACT_NAME} &nbsp;·&nbsp; {build.CONTACT_PHONE} &nbsp;·&nbsp; {build.CONTACT_EMAIL}</span>
    <span>Pico Bahrain</span>
  </footer>
</section></body></html>'''


def main():
    out_pdf = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(build.ROOT, 'output', 'Pico-Chair-Selection.pdf'))
    os.makedirs(os.path.dirname(out_pdf), exist_ok=True)
    out_html = os.path.splitext(out_pdf)[0] + '.html'
    with open(out_html, 'w', encoding='utf-8') as fh:
        fh.write(build_html())
    subprocess.run([
        build.CHROME, '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
        '--run-all-compositor-stages-before-draw', '--virtual-time-budget=8000',
        f'--print-to-pdf={out_pdf}', 'file:///' + out_html.replace('\\', '/'),
    ], check=True, capture_output=True)
    print('PDF:', out_pdf)


if __name__ == '__main__':
    main()
