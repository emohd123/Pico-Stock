"""Build the client-facing Pico chair catalogue PDF (no prices).

Usage (from the project root):
    python scripts/chair-catalogue/build.py [output.pdf]

Reads scripts/chair-catalogue/chairs.json, embeds the photos, writes an HTML
file next to the output and prints it to PDF with headless Chrome.
"""
import base64
import html
import io
import json
import os
import subprocess
import sys
from datetime import date

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HERE = os.path.dirname(os.path.abspath(__file__))
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
PER_PAGE = 6

CONTACT_NAME = 'Ebrahim'
CONTACT_PHONE = '+973 3635 7377'
CONTACT_EMAIL = 'ebrahim@picobahrain.com'


def img_data_uri(rel_path, max_side=1100, keep_alpha=False):
    im = Image.open(os.path.join(ROOT, rel_path))
    if keep_alpha:
        # Logos keep their transparency so they sit cleanly on tinted pages.
        im = im.convert('RGBA')
        im.thumbnail((max_side, max_side), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, 'PNG', optimize=True)
        return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    if im.mode in ('RGBA', 'LA', 'P'):
        bg = Image.new('RGB', im.size, 'white')
        im = im.convert('RGBA')
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert('RGB')
    # Small source photos are upscaled 2x so they print smoothly instead of blocky.
    if max(im.size) < 400:
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=86, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()


def esc(text):
    return html.escape(text or '')


def card(item):
    meta = []
    if item.get('code'):
        meta.append(f'<span class="ref">Ref. {esc(item["code"])}</span>')
    size = f'<div class="size"><span>Size</span>{esc(item["size"])}</div>' if item.get('size') else ''
    if item.get('qty'):
        size += f'<div class="size qty"><span>Qty</span><b>{item["qty"]:,}</b> pcs available</div>'
    return f'''
    <article class="card">
      <div class="photo"><img src="{img_data_uri(item["image"])}" alt=""></div>
      <div class="info">
        <div class="title-row">
          <h3>{esc(item["name"])}</h3>
          <span class="chip">{esc(item["colour"])}</span>
        </div>
        {''.join(meta)}
        {size}
        <p>{esc(item["desc"])}</p>
      </div>
    </article>'''


def header(logo, section_title):
    return f'''
    <header class="page-head">
      <img class="logo-sm" src="{logo}" alt="Pico">
      <span class="head-label">Chair Collection</span>
    </header>
    <div class="section-title"><span class="bar"></span><h2>{esc(section_title)}</h2></div>'''


def footer(page_no):
    return f'''
    <footer class="page-foot">
      <span>{CONTACT_PHONE} &nbsp;·&nbsp; {CONTACT_EMAIL}</span>
      <span>{page_no:02d}</span>
    </footer>'''


def build_html(data):
    logo = img_data_uri('public/branding/pico-logo.png', 900, keep_alpha=True)
    total = sum(len(s['items']) for s in data['sections'])
    pages = []
    page_no = 2

    # Cover: four hero photos from different sections.
    hero_items = [s['items'][0] for s in data['sections']][:4]
    hero = ''.join(f'<div class="hero-tile"><img src="{img_data_uri(i["image"])}" alt=""></div>' for i in hero_items)
    toc = ''.join(f'<li><span>{esc(s["title"])}</span><b>{len(s["items"])}</b></li>' for s in data['sections'])
    pages.append(f'''
    <section class="page cover">
      <img class="logo-lg" src="{logo}" alt="Pico">
      <div class="cover-text">
        <span class="eyebrow">Furniture Rental · Bahrain</span>
        <h1>Chair<br>Collection</h1>
        <p class="lede">Seating for exhibitions, events, conferences and hospitality spaces, delivered and set up by Pico.</p>
      </div>
      <div class="hero">{hero}</div>
      <div class="cover-foot">
        <ul class="toc">{toc}</ul>
        <div class="edition">{total} chair styles<br><span>{date.today().year} edition</span></div>
      </div>
    </section>''')

    for section in data['sections']:
        items = section['items']
        for start in range(0, len(items), PER_PAGE):
            chunk = items[start:start + PER_PAGE]
            cont = ' (continued)' if start else ''
            intro = f'<p class="section-intro">{esc(section["intro"])}</p>' if not start else ''
            pages.append(f'''
    <section class="page inner">
      {header(logo, section["title"] + cont)}
      {intro}
      <div class="grid{' roomy' if len(chunk) <= 4 else ''}">{''.join(card(i) for i in chunk)}</div>
      {footer(page_no)}
    </section>''')
            page_no += 1

    pages.append(f'''
    <section class="page back">
      <img class="logo-lg" src="{logo}" alt="Pico">
      <div class="back-body">
        <h2>Ready to furnish your event?</h2>
        <p>Send us your event dates, venue and quantities. We will confirm availability and prepare a quotation for delivery, set-up and collection.</p>
        <div class="contact">
          <div><span>Contact</span>{CONTACT_NAME}</div>
          <div><span>Phone</span>{CONTACT_PHONE}</div>
          <div><span>Email</span>{CONTACT_EMAIL}</div>
        </div>
        <p class="note">Photos are for reference. Finishes and colours may vary slightly between batches. Dimensions are approximate. Quantities show our current stock as of {date.today().strftime('%d %B %Y')}; availability for your dates is confirmed with your quotation.</p>
      </div>
    </section>''')

    css = open(os.path.join(HERE, 'catalogue.css'), encoding='utf-8').read()
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Pico Chair Collection</title>
<style>{css}</style></head>
<body>{''.join(pages)}</body></html>'''


def main():
    out_pdf = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'output', 'Pico-Chair-Catalogue.pdf'))
    os.makedirs(os.path.dirname(out_pdf), exist_ok=True)
    data = json.load(open(os.path.join(HERE, 'chairs.json'), encoding='utf-8'))
    out_html = os.path.splitext(out_pdf)[0] + '.html'
    with open(out_html, 'w', encoding='utf-8') as fh:
        fh.write(build_html(data))
    subprocess.run([
        CHROME, '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
        '--run-all-compositor-stages-before-draw', '--virtual-time-budget=8000',
        f'--print-to-pdf={out_pdf}', 'file:///' + out_html.replace('\\', '/'),
    ], check=True, capture_output=True)
    print('PDF:', out_pdf)
    print('HTML:', out_html)


if __name__ == '__main__':
    main()
