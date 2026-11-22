// The booth uploads a background id with every poster and the API checks it against this
// list, so these must stay in step with DESIGNS in the booth's app.js.
// UAE National Day edition: guests write a dedication rather than a name. top/bottom are the
// band of the poster the dedication is set in and width how wide it may run, all as
// fractions of the canvas; the greeting at the head of the artwork is part of the image.
// The id is also the file name the poster screen washes with (/name-art/<id>.webp).
export const NAME_ART_BACKGROUNDS = [
  { id: 'uae', name: 'Two shores', src: '/name-art/uae.webp', top: .185, bottom: .415, width: .82 },
  { id: 'uae-frame', name: 'Dubai Frame', src: '/name-art/uae-frame.webp', top: .185, bottom: .45, width: .82 },
  { id: 'uae-desert', name: 'Desert heritage', src: '/name-art/uae-desert.webp', top: .185, bottom: .45, width: .82 },
  { id: 'uae-dhow', name: 'Gulf dhow', src: '/name-art/uae-dhow.webp', top: .185, bottom: .45, width: .82 },
];
// The poster is 1:2, the shape of the LED panel.
export const NAME_ART_POSTER = { width: 1536, height: 3072 };
// These must match MAX_CHARS, MAX_LINES and LABEL in the booth's app.js.
export const NAME_ART_DEDICATION = { max: 60, lines: 3, label: { ar: 'إهداء إلى', en: 'DEDICATED TO' } };
// `background` is the design a guest starts on before they pick one of their own. The idle
// poster screen no longer uses it: between guests the screen shows the fixed National Day
// plate at /name-art/idle-national-day.webp, which is brand artwork, not a guest backdrop.
// `pairingCode` is a permanent, reusable code so an unattended booth can re-pair itself
// after a reboot or cleared browser data. Change it from the admin at any time.
/* The selfie countdown runs on the booth tablet and on the big screen at the same moment.
   The server fixes when it starts - leadMs after the screen picks the poster up, time for the
   image to load and resolve - and tells each device how far away that is, so neither has to
   trust its own clock against the other's. seconds and the band window must match SELFIE_*
   and BAND_* in the booth's app.js, which runs offline and cannot import this file. */
// No band window is set for the UAE edition: equal hours switch the band prompt off.
export const NAME_ART_SELFIE = { leadMs: 2000, seconds: 5, bandFrom: 0, bandTo: 0 };
/* The client report counts from the event's first day (Bahrain time), so setup and test
   posters made before it stay out of the numbers. */
export const NAME_ART_REPORT = { from: '2026-12-02', event: 'UAE National Day 2026', venue: 'Bahrain International Airport' };
// Bahrain keeps UTC+3 all year, so the band's set is a fixed window in UTC.
export function nameArtBandIsOn(date = new Date()) {
  const hour = (date.getUTCHours() + 3) % 24 + date.getUTCMinutes() / 60;
  return hour >= NAME_ART_SELFIE.bandFrom && hour < NAME_ART_SELFIE.bandTo;
}
export const NAME_ART_DEFAULTS = { background: 'uae', duration: 18, motion: 'reveal', drift: true, paused: false, finishGrace: 10, pairingCode: '23157741' };
export function nameArtBackground(id) { return NAME_ART_BACKGROUNDS.find(item => item.id === id) || NAME_ART_BACKGROUNDS[0]; }
/* A dedication is free text, so it is held to a short line of letters, digits and plain
   punctuation: nothing the poster's faces cannot draw, and nothing longer than fits. */
export function cleanDedication(value) {
  if (typeof value !== 'string') return '';
  const text = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (text.length > NAME_ART_DEDICATION.max || !/\p{L}/u.test(text)) return '';
  return /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '\u2019\-.,\u060C!&]*$/u.test(text) ? text : '';
}
