'use strict';
/*
 * Offline Name Art booth - UAE National Day edition ("Dedicated to").
 *
 * The poster is rendered here on the device, using the same geometry and colours as the
 * server renderer in lib/nameArt/render.js, so an offline poster is indistinguishable from
 * one the website produced. Nothing here needs a network.
 */

/* Guests write a dedication rather than a name.

   top/bottom are the band of the poster the dedication is set in and width how wide it may
   run, all as fractions of the canvas. The greeting at the head of the artwork is part of
   the image. Keep this list in step with NAME_ART_BACKGROUNDS in lib/nameArt/config.js: the
   website refuses a poster whose design id it does not know. */
var DESIGNS = [
  { id: 'uae',        name: 'Two shores',      src: 'img/uae.webp',        top: 0.185, bottom: 0.415, width: 0.82 },
  { id: 'uae-frame',  name: 'Dubai Frame',     src: 'img/uae-frame.webp',  top: 0.185, bottom: 0.45,  width: 0.82 },
  { id: 'uae-desert', name: 'Desert heritage', src: 'img/uae-desert.webp', top: 0.185, bottom: 0.45,  width: 0.82 },
  { id: 'uae-dhow',   name: 'Gulf dhow',       src: 'img/uae-dhow.webp',   top: 0.185, bottom: 0.45,  width: 0.82 }
];
// These match NAME_ART_DEDICATION in lib/nameArt/config.js.
var MAX_CHARS = 60, MAX_LINES = 3;
var LABEL = { ar: 'إهداء إلى', en: 'DEDICATED TO' };
// The poster is 1:2, the shape of the LED panel, so it fills the screen edge to edge
// instead of leaving bands above and below it.
var W = 1536, H = 3072, IDLE_RESET_MS = 90000;

// The render itself takes well under a second. The booth deliberately holds the moment so the
// guest watches their name resolve, rather than having it appear before they have looked up.
var GENERATE_MS = 3000;
var SCREEN_STEP = { en: 'Putting your dedication on the big screen…', ar: 'نضع إهداءك على الشاشة…' };
var STEPS = [
  { at: 0,    en: 'Preparing your design…',      ar: 'نجهّز تصميمك…' },
  { at: 800,  en: 'Setting your words in gold…',  ar: 'نكتب إهداءك بالذهب…' },
  { at: 1700, en: 'Engraving the lettering…',    ar: 'ننقش الحروف…' },
  { at: 2500, en: 'Almost ready…',               ar: 'اقتربنا…' }
];

/* The selfie moment: once the name is actually on the wall, the guest gets a short countdown
   to turn round and photograph it. While the band plays - 14:00 to 17:00 - the prompt is to
   take the selfie with the band instead. Bahrain keeps UTC+3 all year, with no daylight
   saving, so the window is worked out from UTC and does not depend on the tablet's zone. */
// These match NAME_ART_SELFIE in lib/nameArt/config.js, which the big screen counts from.
// No band window is set for this event: equal hours switch the band prompt off.
var SELFIE_SECONDS = 5, BAND_FROM = 0, BAND_TO = 0;
var SELFIE = {
  name: { kicker: 'YOUR DEDICATION IS ON THE BIG SCREEN', kickerAr: 'إهداؤك على الشاشة الكبيرة',
          target: 'with your dedication!', ar: 'التقط سيلفي مع إهدائك!',
          turn: 'Turn around \u2014 it\u2019s behind you',
          chips: [['Turn around', 'استدر'], ['Find your dedication', 'ابحث عن إهدائك'], ['Snap!', 'التقط!']],
          fx: ['\u2726', '\u2727', '\u2605', '\u2764'] },
  band: { kicker: 'THE BAND IS LIVE RIGHT NOW', kickerAr: 'الفرقة على المسرح الآن',
          target: 'with the band!', ar: 'التقط سيلفي مع الفرقة!',
          turn: 'Turn around \u2014 the band\u2019s behind you',
          chips: [['Face the stage', 'اتجه للمسرح'], ['Wave at the band', 'لوّح للفرقة'], ['Snap!', 'التقط!']],
          fx: ['\u266A', '\u266B', '\u266C', '\u2726'] }
};

function bandIsOn() {
  var now = new Date();
  var hour = (now.getUTCHours() + 3) % 24 + now.getUTCMinutes() / 60;
  return hour >= BAND_FROM && hour < BAND_TO;
}

/* The three styles. Each pairs a Latin face with an Arabic hand, so one tap restyles both
   lines of the poster rather than leaving an ornate Arabic name under a plain Latin one.
   The chip shows the Arabic word in its hand and its own label in its Latin face, so both
   halves of the pairing are visible before the guest commits. All SIL OFL - see font/. */
var SCRIPTS = [
  { id: 'ornate',   face: 'CalliOrnate',   latin: 'LatinOrnate',   latinWeight: '700',
    label: 'ORNATE',   sample: 'إهداء' },
  { id: 'classic',  face: 'CalliClassic',  latin: 'NameArtSerif',  latinWeight: '600',
    label: 'CLASSIC',  sample: 'إهداء' },
  { id: 'delicate', face: 'CalliDelicate', latin: 'LatinDelicate', latinWeight: '400',
    label: 'DELICATE', sample: 'إهداء' }
];

var $ = function (id) { return document.getElementById(id); };
var chosen = DESIGNS[0], script = SCRIPTS[0], idleTimer = null, stepTimers = [];
// Bumped on every reset, so a countdown or a QR still arriving for the last guest is dropped.
var session = 0, selfieTimer = null, fxTimer = null;

/* A dedication is free text, so it is held to a short line of letters, digits and plain
   punctuation: nothing the poster's faces cannot draw, and nothing longer than fits. */
function cleanDedication(value) {
  if (typeof value !== 'string') return '';
  var text = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (text.length > MAX_CHARS || !/\p{L}/u.test(text)) return '';
  return /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '\u2019\-.,\u060C!&]*$/u.test(text) ? text : '';
}

function loadImage(src) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () { resolve(img); };
    img.onerror = function () { reject(new Error('Could not load ' + src)); };
    img.src = src;
  });
}

/* Mirrors renderNameArt(): backdrop, shrink-to-fit, gold stroke, then the emerald gradient fill. */
/* The dedication block.

   `image` may be null, which draws the lettering alone on a transparent canvas. The preview
   uses that so the backdrop can sit in its own <img> underneath and the lettering can be
   masked on its own for the writing reveal. The saved file is always drawn with the
   background in the same call, so the two can never drift apart.

   A small "Dedicated to" label between two gold rules, then what the guest wrote on up to
   three lines, shrunk until it sits inside the design's band. The label follows the script
   the guest typed in. */
function drawPoster(ctx, image, rawText, design) {
  ctx.clearRect(0, 0, W, H);
  if (image) ctx.drawImage(image, 0, 0, W, H);
  if (!rawText) return;

  var arabic = /\p{Script=Arabic}/u.test(rawText);
  var face = arabic ? 'calligraphy' : 'latin';
  var text = arabic ? rawText : rawText.toLocaleUpperCase('en');
  var label = arabic ? LABEL.ar : LABEL.en;
  var labelSize = arabic ? 124 : 72, gap = arabic ? 30 : 46;
  // The Arabic hands swing well below the baseline, so they are given more room per line.
  var leading = arabic ? 1.36 : 1.24;
  var top = H * design.top, bottom = H * design.bottom, maxWidth = W * design.width;

  var size = arabic ? 236 : 178, lines;
  for (;;) {
    ctx.font = faceFont(face, size);
    lines = wrapWords(ctx, text.split(' '), maxWidth);
    var widest = 0;
    for (var i = 0; i < lines.length; i++) widest = Math.max(widest, ctx.measureText(lines[i]).width);
    var tall = labelSize + gap + lines.length * size * leading;
    if ((lines.length <= MAX_LINES && widest <= maxWidth && tall <= bottom - top) || size <= 24) break;
    size -= 4;
  }

  var lineHeight = size * leading;
  var y = (top + bottom) / 2 - (labelSize + gap + lines.length * lineHeight) / 2;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.direction = arabic ? 'rtl' : 'ltr';

  drawLabel(ctx, label, face, labelSize, y + labelSize / 2);
  y += labelSize + gap;

  ctx.font = faceFont(face, size);
  lines.forEach(function (line, index) {
    drawEngraved(ctx, line, W / 2, y + lineHeight * (index + 0.5), size);
  });
}

/* Greedy wrap: a word goes on the current line while it fits. A single word wider than the
   line stays whole - the caller shrinks the type until it fits. */
function wrapWords(ctx, words, maxWidth) {
  var lines = [], current = '';
  words.forEach(function (word) {
    var trial = current ? current + ' ' + word : word;
    if (!current || ctx.measureText(trial).width <= maxWidth) current = trial;
    else { lines.push(current); current = word; }
  });
  if (current) lines.push(current);
  return lines;
}

/* The label is quiet on purpose: antique gold, no engraving, a short rule either side. */
function drawLabel(ctx, label, face, size, y) {
  ctx.font = faceFont(face, size);
  var half = ctx.measureText(label).width / 2;
  ctx.shadowColor = '#44301855'; ctx.shadowBlur = 4; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#9a7430';
  ctx.fillText(label, W / 2, y);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#b8924a';
  ctx.lineWidth = 3;
  [-1, 1].forEach(function (side) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + side * (half + 44), y + 4);
    ctx.lineTo(W / 2 + side * (half + 194), y + 4);
    ctx.stroke();
  });
}

// Each face falls back to its partner, so a dedication that mixes scripts is still drawn in
// the chosen pair rather than in a system font.
function faceFont(face, size) {
  if (face === 'calligraphy') return '400 ' + size + 'px ' + script.face + ', ' + script.latin;
  return script.latinWeight + ' ' + size + 'px ' + script.latin + ', ' + script.face;
}

/* Gold edge over a deep green fill - the same treatment the server renderer uses. */
function drawEngraved(ctx, text, x, y, size) {
  ctx.lineWidth = Math.max(3, size * 0.024);
  ctx.shadowColor = '#44301880'; ctx.shadowBlur = 6; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 8;
  ctx.strokeStyle = '#76501e';
  ctx.strokeText(text, x, y + 2);

  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  ctx.lineWidth = Math.max(2, size * 0.014);
  ctx.strokeStyle = '#d8b76f';
  ctx.strokeText(text, x, y);

  var fill = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  fill.addColorStop(0, '#264331');
  fill.addColorStop(0.45, '#092b20');
  fill.addColorStop(1, '#163d2b');
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function buildScriptPicker() {
  var host = $('scripts');
  SCRIPTS.forEach(function (option) {
    var button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(option === script));
    button.innerHTML = '<b style="font-family:' + option.face + '">' + option.sample +
                       '</b><i style="font-family:' + option.latin + ';font-weight:' +
                       option.latinWeight + '">' + option.label + '</i>';
    button.addEventListener('click', function () {
      script = option;
      Array.prototype.forEach.call(host.children, function (child, index) {
        child.setAttribute('aria-pressed', String(SCRIPTS[index] === script));
      });
      refreshPreview();
      touch();
    });
    host.appendChild(button);
  });
}

function buildDesignPicker() {
  var host = $('designs');
  DESIGNS.forEach(function (design) {
    var button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(design.id === chosen.id));
    button.innerHTML = '<img src="' + design.src + '" alt=""><span>' + design.name + '</span>';
    button.addEventListener('click', function () {
      chosen = design;
      Array.prototype.forEach.call(host.children, function (child, index) {
        child.setAttribute('aria-pressed', String(DESIGNS[index].id === chosen.id));
      });
      refreshPreview();
      touch();
    });
    host.appendChild(button);
  });
}

var preview = $('preview'), pctx = preview.getContext('2d'), stage = $('stage');
preview.width = W; preview.height = H;
document.documentElement.style.setProperty('--gen', GENERATE_MS + 'ms');
document.documentElement.style.setProperty('--selfie', SELFIE_SECONDS + 's');

function refreshPreview() {
  $('bg').src = chosen.src;
  // Screened, not merely well-formed: a blocked word must never reach the preview either.
  // The tablet faces the queue, so drawing it there would defeat the point of refusing it.
  drawPoster(pctx, null, dedicationIsUsable($('name').value) || '', chosen);
}

function touch() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(reset, IDLE_RESET_MS);
}

function clearSteps() {
  stepTimers.forEach(clearTimeout);
  stepTimers = [];
}

function reset() {
  session++;
  clearTimeout(idleTimer);
  clearSteps();
  stopSelfie();
  // The poster screen follows the booth: once this guest is done their name comes off it.
  try { if (window.AndroidBooth && window.AndroidBooth.clearScreen) window.AndroidBooth.clearScreen(); } catch (error) { }
  stage.classList.remove('working', 'revealed');
  $('name').value = '';
  chosen = DESIGNS[0];
  Array.prototype.forEach.call($('designs').children, function (child, index) {
    child.setAttribute('aria-pressed', String(index === 0));
  });
  script = SCRIPTS[0];
  Array.prototype.forEach.call($('scripts').children, function (child, index) {
    child.setAttribute('aria-pressed', String(index === 0));
  });
  $('err').hidden = true;
  $('saveNote').hidden = true;
  $('qr').hidden = true;
  $('genPanel').hidden = true;
  $('donePanel').hidden = true;
  $('selfiePanel').hidden = true;
  $('formPanel').hidden = false;
  validate();
  refreshPreview();
}

/* A blocked name is refused quietly. The guest is told the name cannot be used, not which
   rule caught it, so the screening does not become a game to beat. */
var NAME_HINT = 'Please write a dedication that can be shown on the big screen.';

function screener() {
  return window.NameArtProfanity || null;
}

/* Returns the dedication to use, or '' when it is malformed or not fit for a public screen. */
function dedicationIsUsable(raw) {
  var text = cleanDedication(raw);
  if (!text) return '';
  return dedicationIsClean(text) ? text : '';
}

/* The screener was written for single names, so a dedication is screened word by word. Runs
   of one- and two-letter words are also screened joined together, which is how a blocked
   word gets spelled out with spaces. A token with no letters in it - a year, a number - has
   nothing to screen and is passed over rather than refused.

   SAFE_WORDS are ordinary words the name screener folds onto a blocked one ("kiss" loses its
   double letter and lands on a blocked spelling); they are let through only as typed.
   SHORT_WORDS are everyday one- and two-letter words: a run made only of these is a phrase
   ("an Al Ain fan"), not a word being spelled out, so it is not joined. An Arabic word is
   also screened without its leading "ال", so the article does not carry a blocked word past. */
var SAFE_WORDS = ['as', 'kiss'];
var SHORT_WORDS = ['a', 'i', 'an', 'al', 'el', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'in', 'is', 'it',
                   'me', 'my', 'no', 'of', 'on', 'or', 'so', 'to', 'up', 'us', 'we', 'ya', 'bu', 'um'];

function dedicationIsClean(text) {
  var guard = screener();
  if (!guard) return true;
  var refused = function (word) { return guard.normalise(word) && !guard.isClean(word); };
  var words = text.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  for (var i = 0; i < words.length; i++) {
    var word = words[i], lower = word.toLowerCase();
    if (SAFE_WORDS.indexOf(lower) === -1 && (refused(word) || refused(word.replace(/^ال/, '')))) return false;

    var joined = word, everyday = SHORT_WORDS.indexOf(lower) !== -1;
    for (var j = i + 1; j < words.length && j < i + 6; j++) {
      if (words[j].length > 2 || words[j - 1].length > 2) break;
      joined += words[j];
      everyday = everyday && SHORT_WORDS.indexOf(words[j].toLowerCase()) !== -1;
      if (!everyday && refused(joined)) return false;
    }
  }
  return true;
}

function validate() {
  var formatted = cleanDedication($('name').value);
  var usable = dedicationIsUsable($('name').value);
  var box = $('err');
  $('create').disabled = !usable;

  // Only speak up once what they typed is a plausible name but not one we can display.
  if (formatted && !usable) {
    box.textContent = NAME_HINT;
    box.hidden = false;
  } else if (box.textContent === NAME_HINT) {
    box.hidden = true;
  }
}

function fail(message) {
  var box = $('err');
  box.textContent = message;
  box.hidden = false;
}

function bridgeCall(method, arg1, arg2) {
  try {
    var booth = window.AndroidBooth;
    if (!booth || !booth[method]) return '';
    return booth[method](arg1, arg2) || '';
  } catch (error) { return ''; }
}

function drawQr(url) {
  var png = bridgeCall('qrDataUrl', url, 480);
  if (!png) return false;
  $('qr').src = png;
  $('qr').hidden = false;
  return true;
}

/* The guest's QR opens their own poster on the website, which any phone can reach on any
   network. It used to point at the tablet's own address, which only worked for a phone on
   the tablet's Wi-Fi - most guests are on mobile data, so for them it simply did not open.

   The link exists once the upload has returned, which is normally before the name reaches
   the screen. When it has not arrived yet the panel says so and fills the code in as soon as
   it does. With no internet at all it falls back to the tablet itself, which then only works
   on the same Wi-Fi, and says as much. */
function showGuestQr() {
  var mine = session;
  $('qr').hidden = true;
  $('addr').textContent = '';
  $('qrLead').textContent = 'Preparing your download link\u2026';

  var until = Date.now() + 12000;
  (function look() {
    if (mine !== session) return;
    var url = bridgeCall('shareUrl');
    if (url && drawQr(url)) {
      $('qrLead').textContent = 'Scan to download your poster.';
      $('addr').textContent = 'pico-stock.vercel.app';
      return;
    }
    var state = bridgeCall('cloudState');
    var gaveUp = state === 'failed' || state === 'off' || state === '' || Date.now() > until;
    if (!gaveUp) { setTimeout(look, 400); return; }

    var local = bridgeCall('boothAddress');
    if (local && drawQr(local)) {
      $('qrLead').textContent = 'Join this tablet\u2019s Wi-Fi, then scan to download.';
      return;
    }
    $('qrLead').textContent = 'Your poster is saved on this tablet.';
  })();
}

function runSteps() {
  clearSteps();
  STEPS.forEach(function (stepData) {
    stepTimers.push(setTimeout(function () {
      $('step').textContent = stepData.en;
      $('stepAr').textContent = stepData.ar;
    }, stepData.at));
  });
}

/* Resolves true once the poster is on the screen, false when it will not be - no network,
   screen switched off - or once we have waited long enough. Returns at once when nothing is
   being published, so an offline booth is not slowed down. */
async function waitForScreen() {
  var state = bridgeCall('cloudState');
  if (state === 'shown') return true;
  if (!state || state === 'off' || state === 'failed') return false;

  $('step').textContent = SCREEN_STEP.en;
  $('stepAr').textContent = SCREEN_STEP.ar;

  var until = Date.now() + 9000;
  while (Date.now() < until) {
    await wait(250);
    state = bridgeCall('cloudState');
    if (state === 'shown') return true;
    if (!state || state === 'failed' || state === 'off') return false;
  }
  return false;
}

/* ---- The selfie moment ---- */

function startFx(glyphs) {
  var layer = $('fx');
  clearInterval(fxTimer);
  fxTimer = setInterval(function () {
    if (layer.childElementCount > 18) return;          // keep the tablet's frame rate
    var bit = document.createElement('span');
    bit.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
    bit.style.left = (4 + Math.random() * 92) + '%';
    bit.style.fontSize = (18 + Math.random() * 26) + 'px';
    bit.style.animationDuration = (2.6 + Math.random() * 1.8) + 's';
    bit.addEventListener('animationend', function () { bit.remove(); });
    layer.appendChild(bit);
  }, 160);
}

function stopSelfie() {
  clearTimeout(selfieTimer);
  clearInterval(fxTimer);
  $('fx').textContent = '';
  stage.classList.remove('live');
  document.body.classList.remove('snap', 'bandMode');
}

function restartAnimation(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;                                  // a reflow lets the same animation run again
  el.classList.add(name);
}

/* startAt is when the countdown begins, on this tablet's clock. The server fixed it and the big
   screen counts from the same moment, so the two show the same number together. Every step is
   worked out from the time elapsed rather than counted tick by tick, so a tablet that heard
   late joins at the number the screen is already showing instead of running a second behind. */
function runSelfie(startAt) {
  var mine = session, total = SELFIE_SECONDS * 1000;
  // Joining with under a second to go would be a flicker, not a countdown.
  if (Date.now() - startAt > total - 1000) return Promise.resolve();
  var copy = bandIsOn() ? SELFIE.band : SELFIE.name;
  document.body.classList.toggle('bandMode', copy === SELFIE.band);

  $('selfieKicker').textContent = copy.kicker;
  $('selfieKickerAr').textContent = copy.kickerAr;
  $('selfieTarget').textContent = copy.target;
  $('selfieAr').textContent = copy.ar;
  $('turnText').textContent = copy.turn;
  $('chips').innerHTML = copy.chips.map(function (chip) {
    return '<li><b>' + chip[0] + '</b><span class="ar" dir="rtl">' + chip[1] + '</span></li>';
  }).join('');

  return new Promise(function (resolve) {
    var started = false, shown = null;

    function begin(elapsed) {
      started = true;
      $('genPanel').hidden = true;
      $('selfiePanel').hidden = false;
      restartAnimation($('selfiePanel'), 'enter');
      // A negative delay starts the ring part-drained, level with the screen's.
      $('ringArc').style.animationDelay = (-elapsed) + 'ms';
      restartAnimation($('ringArc'), 'drain');
      stage.classList.add('live');
      startFx(copy.fx);
    }

    function show(left) {
      $('selfieNum').textContent = left;
      $('ring').classList.toggle('hurry', left <= 2);
      restartAnimation($('selfieNum'), 'pop');
      var active = Math.min(2, Math.floor((SELFIE_SECONDS - left) * 3 / SELFIE_SECONDS));
      Array.prototype.forEach.call($('chips').children, function (chip, index) {
        chip.classList.toggle('on', index === active);
      });
    }

    function snap() {
      $('selfieNum').textContent = 'SNAP!';
      restartAnimation($('selfieNum'), 'pop');
      document.body.classList.add('snap');              // the camera flash
      selfieTimer = setTimeout(function () {
        if (mine !== session) return;
        stopSelfie();
        $('selfiePanel').hidden = true;
        resolve();
      }, 900);
    }

    (function frame() {
      if (mine !== session) return;
      var elapsed = Date.now() - startAt;
      if (elapsed < 0) { selfieTimer = setTimeout(frame, -elapsed); return; }
      if (!started) begin(elapsed);
      if (elapsed >= total) { snap(); return; }
      var left = SELFIE_SECONDS - Math.floor(elapsed / 1000);
      if (left !== shown) { shown = left; show(left); }
      selfieTimer = setTimeout(frame, 1000 - (elapsed % 1000));   // wake on the next second
    })();
  });
}

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function create() {
  // Re-screened here as well: validate() guards the button, this guards the render.
  var name = dedicationIsUsable($('name').value);
  if (!name) { validate(); return; }
  $('create').disabled = true;
  $('err').hidden = true;

  // Start the performance first so the guest never stares at a frozen button.
  $('formPanel').hidden = true;
  $('genPanel').hidden = false;
  $('step').textContent = STEPS[0].en;
  $('stepAr').textContent = STEPS[0].ar;
  stage.classList.remove('revealed');
  stage.classList.add('working');
  runSteps();

  var startedAt = Date.now();
  try {
    // Canvas silently falls back to a system font unless the face is actually loaded first.
    await document.fonts.load(script.latinWeight + ' 210px ' + script.latin);
    await document.fonts.load('700 205px NameArtArabic');
    await document.fonts.load('400 250px ' + script.face);

    var image = await loadImage(chosen.src);
    var out = document.createElement('canvas');
    out.width = W; out.height = H;
    drawPoster(out.getContext('2d'), image, name, chosen);

    // Draw the finished poster straight away; the CSS resolves it out of a blur.
    drawPoster(pctx, null, name, chosen);

    var dataUrl = out.toDataURL('image/jpeg', 0.88);

    var stamp = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var file = 'Dedication-' + name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').slice(0, 40) + '-' +
      stamp.getFullYear() + pad(stamp.getMonth() + 1) + pad(stamp.getDate()) + '-' +
      pad(stamp.getHours()) + pad(stamp.getMinutes()) + pad(stamp.getSeconds()) + '.jpg';

    var saved = '';
    if (window.AndroidBooth && window.AndroidBooth.savePoster) {
      saved = window.AndroidBooth.savePoster(dataUrl, file);
    }

    /* Mirror the poster to the website so a laptop on any network can show it. Fire and
       forget: the booth works offline, so this must never delay or fail a guest's poster. */
    try {
      if (window.AndroidBooth && window.AndroidBooth.publishToCloud) {
        var requestId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
          : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
              var r = Math.random() * 16 | 0;
              return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
            });
        window.AndroidBooth.publishToCloud(dataUrl, name, chosen.id, requestId);
      }
    } catch (error) { }

    // Hold the full window even when the render finished in a fraction of it.
    await wait(Math.max(0, GENERATE_MS - (Date.now() - startedAt)));

    /* Then hold a moment longer, until the name is actually on the big screen.

       The upload and the screen's own poll take a couple of seconds, and handing a guest
       their QR while the wall is still blank makes the booth look broken. So the generating
       sequence simply continues with a line about the screen, and the QR arrives once the
       poster is up. This waits on the real state rather than a guessed delay - and it caps
       itself, so a screen that is switched off or offline never strands anybody. */
    var onScreen = await waitForScreen();

    clearSteps();
    stage.classList.remove('working');
    stage.classList.add('revealed');

    // Only ask for the selfie when the name really is up there to be photographed. It starts
    // when the server says, which is when the big screen starts its own countdown; until then
    // the tablet keeps saying the name is on its way to the screen.
    if (onScreen) {
      var lead = parseInt(bridgeCall('selfieInMs'), 10);
      $('step').textContent = SCREEN_STEP.en;
      $('stepAr').textContent = SCREEN_STEP.ar;
      await runSelfie(Date.now() + (isNaN(lead) ? 0 : lead));
    }

    showGuestQr();
    if (!saved) {
      $('saveNote').textContent = 'Could not save a copy on this tablet.';
      $('saveNote').hidden = false;
    }
    $('genPanel').hidden = true;
    $('donePanel').hidden = false;
    touch();
  } catch (error) {
    clearSteps();
    stage.classList.remove('working');
    $('genPanel').hidden = true;
    $('formPanel').hidden = false;
    fail(error && error.message ? error.message : 'Could not create the poster.');
    $('create').disabled = false;
  }
}

$('name').addEventListener('input', function () { validate(); refreshPreview(); touch(); });
$('create').addEventListener('click', create);
$('finish').addEventListener('click', reset);
document.addEventListener('touchstart', touch, { passive: true });

/* Canvas never triggers @font-face loading - only text in the document does. NameArtSerif and
   NameArtArabic are pulled in by the markup, but the calligraphic face appears nowhere except
   in a canvas call, so without this it silently falls back to a system Naskh and the guest
   gets ordinary type where the calligraphy should be. Prime it, then redraw. */
function primeFonts() {
  if (!document.fonts || !document.fonts.load) return;
  var wanted = [document.fonts.load('700 205px NameArtArabic')];
  SCRIPTS.forEach(function (option) {
    wanted.push(document.fonts.load('400 250px ' + option.face));
    wanted.push(document.fonts.load(option.latinWeight + ' 210px ' + option.latin));
  });
  Promise.all(wanted).then(refreshPreview, function () {});
}

buildDesignPicker();
// A single design leaves nothing to choose, so the picker and its heading would stay out of the way.
if (DESIGNS.length < 2) { $('designs').hidden = true; $('designsLabel').hidden = true; }
buildScriptPicker();
primeFonts();
validate();
refreshPreview();
