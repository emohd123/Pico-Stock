import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import path from 'node:path';
import { nameArtBackground, NAME_ART_POSTER, NAME_ART_DEDICATION } from './config';
let fontsReady = false;
const { width: W, height: H } = NAME_ART_POSTER;

// Greedy wrap: a single word wider than the line stays whole and the type shrinks instead.
function wrapWords(ctx, words, maxWidth) {
  const lines = []; let current = '';
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(trial).width <= maxWidth) current = trial; else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines;
}

// Gold edge over a deep green fill.
function engraved(ctx, text, x, y, size) {
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * .024);
  ctx.shadowColor = '#44301880'; ctx.shadowBlur = 6; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 8;
  ctx.strokeStyle = '#76501e'; ctx.strokeText(text, x, y + 2);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#d8b76f'; ctx.lineWidth = Math.max(2, size * .014); ctx.strokeText(text, x, y);
  const fill = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  fill.addColorStop(0, '#264331'); fill.addColorStop(.45, '#092b20'); fill.addColorStop(1, '#163d2b');
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

/* The website's renderer, used when a dedication is typed on the web tablet page. It mirrors
   drawPoster() in the booth's app.js - same band, same label, same wrap - in the two faces
   this server carries, so a poster made here sits where a booth poster does. Booth posters
   are not re-rendered: the booth uploads its own. */
export async function renderNameArt(dedication, backgroundId) {
  if (!fontsReady) {
    GlobalFonts.registerFromPath(path.join(process.cwd(), 'public/name-art/Cinzel.ttf'), 'NameArtSerif');
    GlobalFonts.registerFromPath(path.join(process.cwd(), 'public/fonts/NotoSansArabic-Bold.ttf'), 'NameArtArabic');
    fontsReady = true;
  }
  const background = nameArtBackground(backgroundId);
  const canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
  ctx.drawImage(await loadImage(path.join(process.cwd(), 'public', background.src)), 0, 0, W, H);

  const arabic = /\p{Script=Arabic}/u.test(dedication), text = arabic ? dedication : dedication.toLocaleUpperCase('en');
  const label = arabic ? NAME_ART_DEDICATION.label.ar : NAME_ART_DEDICATION.label.en;
  const font = size => arabic ? `700 ${size}px NameArtArabic, NameArtSerif` : `600 ${size}px NameArtSerif, NameArtArabic`;
  const labelSize = arabic ? 108 : 72, gap = 46, leading = arabic ? 1.34 : 1.24;
  const top = H * background.top, bottom = H * background.bottom, maxWidth = W * background.width;

  let size = arabic ? 190 : 178, lines;
  for (;;) {
    ctx.font = font(size);
    lines = wrapWords(ctx, text.split(' '), maxWidth);
    const widest = Math.max(...lines.map(line => ctx.measureText(line).width));
    const tall = labelSize + gap + lines.length * size * leading;
    if ((lines.length <= NAME_ART_DEDICATION.lines && widest <= maxWidth && tall <= bottom - top) || size <= 24) break;
    size -= 4;
  }
  const lineHeight = size * leading;
  let y = (top + bottom) / 2 - (labelSize + gap + lines.length * lineHeight) / 2;

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = arabic ? 'rtl' : 'ltr';
  // The label is quiet on purpose: antique gold, no engraving, a short rule either side.
  ctx.font = font(labelSize);
  const half = ctx.measureText(label).width / 2, labelY = y + labelSize / 2;
  ctx.shadowColor = '#44301855'; ctx.shadowBlur = 4; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#9a7430'; ctx.fillText(label, W / 2, labelY);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#b8924a'; ctx.lineWidth = 3;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(W / 2 + side * (half + 44), labelY + 4); ctx.lineTo(W / 2 + side * (half + 194), labelY + 4); ctx.stroke(); }
  y += labelSize + gap;

  ctx.font = font(size);
  lines.forEach((line, index) => engraved(ctx, line, W / 2, y + lineHeight * (index + .5), size));
  return canvas.encode('jpeg', 92);
}
