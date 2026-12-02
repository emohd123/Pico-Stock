"""GCC ministry meeting price list -> A4 PDF.

Offline copy of the ministry portal's fixed tender catalogue (mm_catalog_items),
for use while the website is down. Prices are BHD; "Max Qty" is the tender
quantity for one full meeting. Run from the repo root:

    python scripts/gcc-price-list/build.py
"""
import base64, io, json, os, subprocess, datetime, html
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.dirname(os.path.abspath(__file__))
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
OUT_DIR = os.path.join(ROOT, 'output')

CATEGORIES = ['Structures & Staging', 'Furniture', 'Branding & Decor', 'Audio Visual',
              'Stationery', 'Equipment (Rental)', 'Services']


def bhd(fils):
    return f'{fils / 1000:,.3f}'


def data_uri(rel):
    p = os.path.join(ROOT, rel)
    with open(p, 'rb') as f:
        return 'data:image/png;base64,' + base64.b64encode(f.read()).decode()


def thumb_uri(rel, box=220):
    """Item photo shrunk to a small JPEG on white, so the PDF stays light."""
    if not rel:
        return None
    p = os.path.join(ROOT, 'public', rel.lstrip('/'))
    if not os.path.exists(p):
        return None
    im = Image.open(p)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGB', im.size, 'white')
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert('RGB')
    im.thumbnail((box, box))
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=82)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()


def main():
    with open(os.path.join(HERE, 'items.json'), encoding='utf-8') as f:
        items = [i for i in json.load(f) if i.get('active', True)]
    logo = data_uri('public/brand/pico-logo.png')
    emblem = data_uri('public/brand/bahrain-emblem.png')
    today = datetime.date.today().strftime('%d %b %Y')

    rows, grand = [], 0
    for cat in CATEGORIES:
        group = sorted([i for i in items if i['category'] == cat], key=lambda i: i['sort_order'])
        if not group:
            continue
        sub = sum(i['unit_price_fils'] * i['default_qty'] for i in group)
        grand += sub
        rows.append(f'<tr class="cat"><td colspan="7">{html.escape(cat)}</td></tr>')
        for i in group:
            line = i['unit_price_fils'] * i['default_qty']
            fixed = ' <span class="fix">fixed</span>' if i['qty_fixed'] else ''
            uri = thumb_uri(i.get('image'))
            pic = f'<img src="{uri}">' if uri else '<div class="noimg">No photo</div>'
            rows.append(
                f'<tr><td class="no">{i["item_no"]}</td><td class="im">{pic}</td>'
                f'<td><div class="nm">{html.escape(i["name"])}</div><div class="ds">{html.escape(i["description"])}</div></td>'
                f'<td class="c">{html.escape(i["unit"])}</td>'
                f'<td class="r">{bhd(i["unit_price_fils"])}</td>'
                f'<td class="c q">{i["default_qty"]:,}{fixed}</td>'
                f'<td class="r">{bhd(line)}</td></tr>')
        rows.append(f'<tr class="sub"><td colspan="6">Subtotal — {html.escape(cat)}</td><td class="r">{bhd(sub)}</td></tr>')

    page = f"""<!doctype html><html><head><meta charset="utf-8">
<style>
@page {{ size: A4; margin: 12mm 11mm 14mm; }}
* {{ box-sizing: border-box; }}
body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #1d2529; font-size: 9.2pt; margin: 0;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
.head {{ display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #00C7B1; padding-bottom: 8px; }}
.head img.l {{ height: 38px; }} .head img.e {{ height: 44px; }}
h1 {{ font-size: 15pt; margin: 12px 0 2px; color: #00857A; }}
.meta {{ color: #75787B; font-size: 8.5pt; margin-bottom: 10px; }}
table {{ width: 100%; border-collapse: collapse; }}
thead th {{ background: #00857A; color: #fff; font-size: 8.3pt; font-weight: 600; padding: 6px 6px; text-align: left; }}
thead {{ display: table-header-group; }}
td {{ padding: 5px 6px; border-bottom: 1px solid #e3e6e6; vertical-align: top; }}
tr {{ page-break-inside: avoid; }}
td.no {{ color: #75787B; width: 26px; }}
td.im {{ width: 66px; padding: 4px 4px; }}
td.im img {{ width: 58px; height: 46px; object-fit: contain; display: block; border-radius: 4px; background: #fff; }}
.noimg {{ width: 58px; height: 46px; border-radius: 4px; background: #f3f4f3; color: #a0a4a7; font-size: 6.5pt; display: flex; align-items: center; justify-content: center; }}
.nm {{ font-weight: 600; }} .ds {{ color: #75787B; font-size: 7.8pt; margin-top: 1px; }}
.c {{ text-align: center; white-space: nowrap; }} .r {{ text-align: right; white-space: nowrap; }}
th.c {{ text-align: center; }} th.r {{ text-align: right; }}
td.q {{ font-weight: 700; }}
.fix {{ display: block; font-size: 6.8pt; font-weight: 500; color: #00857A; text-transform: uppercase; letter-spacing: .3px; }}
tr.cat td {{ background: #e6f6f5; color: #00857A; font-weight: 700; font-size: 9pt; padding-top: 7px; }}
tr.sub td {{ text-align: right; color: #4D4D4F; font-weight: 600; background: #fafafa; }}
tr.grand td {{ background: #00857A; color: #fff; font-weight: 700; font-size: 10.5pt; text-align: right; }}
.note {{ margin-top: 10px; font-size: 7.8pt; color: #75787B; line-height: 1.45; }}
</style></head><body>
<div class="head"><img class="l" src="{logo}"><img class="e" src="{emblem}"></div>
<h1>GCC Ministry Meetings — Item Price List</h1>
<div class="meta">Fixed tender prices in Bahraini Dinar (BHD) · {len(items)} items · Issued {today}</div>
<table>
<thead><tr><th>#</th><th></th><th>Item &amp; specification</th><th class="c">Unit</th><th class="r">Unit price (BHD)</th><th class="c">Max qty</th><th class="r">Max total (BHD)</th></tr></thead>
<tbody>
{''.join(rows)}
<tr class="grand"><td colspan="6">Full meeting at max quantities</td><td class="r">{bhd(grand)}</td></tr>
</tbody></table>
<div class="note">Max qty = the tender quantity for one full meeting. Items marked <b>FIXED</b> are quoted at that exact quantity.
Unit prices are fixed; the total is quoted per quotation from the quantities actually requested.</div>
</body></html>"""

    os.makedirs(OUT_DIR, exist_ok=True)
    out_html = os.path.join(OUT_DIR, 'GCC-Meeting-Price-List.html')
    out_pdf = os.path.join(OUT_DIR, 'GCC-Meeting-Price-List.pdf')
    with open(out_html, 'w', encoding='utf-8') as f:
        f.write(page)
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
                    f'--print-to-pdf={out_pdf}', 'file:///' + out_html.replace('\\', '/')],
                   check=True, capture_output=True)
    print(out_pdf, f'grand total BHD {bhd(grand)}')


if __name__ == '__main__':
    main()
