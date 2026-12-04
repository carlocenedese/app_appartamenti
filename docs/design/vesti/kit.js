/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Robin · kit grafico condiviso: icone, segni di stato, passero, tavole.
   Nessuna libreria, nessuna rete. Ogni veste passa solo variabili CSS e poche scelte. */

// ---------- icons (24 grid): s = strokes, f = closed body, k = details knocked out of a solid body ----------
const IC = {
  home: {
    s: 'M4 11 L12 4.5 L20 11 V19.5 H14.5 V14.5 H9.5 V19.5 H4 Z',
    f: 'M4 11 L12 4.5 L20 11 V19.5 H4 Z',
    k: 'M9.8 19.5 V14.8 H14.2 V19.5',
  },
  inbox: {
    s: 'M4 13.5 L6.8 5.5 H17.2 L20 13.5 V18.5 H4 Z M4 13.5 H8.6 A3.4 3.4 0 0 0 15.4 13.5 H20',
    f: 'M4 13.5 L6.8 5.5 H17.2 L20 13.5 V18.5 H4 Z',
    k: 'M5 13.5 H8.6 A3.4 3.4 0 0 0 15.4 13.5 H19',
  },
  building: {
    s: 'M6 20 V4.5 H18 V20 M4 20 H20 M9.5 8.5 H10.5 M13.5 8.5 H14.5 M9.5 12 H10.5 M13.5 12 H14.5 M10.5 20 V16 H13.5 V20',
    f: 'M6 20 V4.5 H18 V20 Z',
    k: 'M9.5 8.5 H10.5 M13.5 8.5 H14.5 M9.5 12 H10.5 M13.5 12 H14.5 M10.6 20 V16.2 H13.4 V20',
  },
  calendar: {
    s: 'M5.5 5.5 H18.5 A1.5 1.5 0 0 1 20 7 V18.5 A1.5 1.5 0 0 1 18.5 20 H5.5 A1.5 1.5 0 0 1 4 18.5 V7 A1.5 1.5 0 0 1 5.5 5.5 Z M4 10 H20 M8.5 3.5 V7 M15.5 3.5 V7',
    f: 'M5.5 5.5 H18.5 A1.5 1.5 0 0 1 20 7 V18.5 A1.5 1.5 0 0 1 18.5 20 H5.5 A1.5 1.5 0 0 1 4 18.5 V7 A1.5 1.5 0 0 1 5.5 5.5 Z',
    k: 'M5 10 H19 M8.5 14.5 H10.5 M13.5 14.5 H15.5',
    x: 'M8.5 3.5 V5 M15.5 3.5 V5',
  },
  swap: { s: 'M5 8.5 H19 M15.5 5 L19 8.5 L15.5 12 M19 15.5 H5 M8.5 12 L5 15.5 L8.5 19' },
  percent: {
    s: 'M6 3.5 H18 V20.5 H6 Z M9.5 15.5 L14.5 8.5 M8.6 9.2 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M13.4 14.8 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0',
    f: 'M6 3.5 H18 V20.5 H6 Z',
    k: 'M9.5 15.5 L14.5 8.5 M8.6 9.2 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M13.4 14.8 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0',
  },
  sliders: {
    s: 'M5 7 H13 M17 7 H19 M5 12 H8 M12 12 H19 M5 17 H14 M18 17 H19 M13 7 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M8 12 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M14 17 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0',
  },
  search: { s: 'M4.5 10.5 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M15 15 L20 20' },
  plus: { s: 'M12 5 V19 M5 12 H19' },
  undo: { s: 'M8.5 6.5 L4.5 10.5 L8.5 14.5 M4.5 10.5 H14.5 A5 5 0 0 1 14.5 20.5 H10' },
  arrow: { s: 'M5 12 H19 M13.5 6.5 L19 12 L13.5 17.5' },
  chev: { s: 'M9.5 6 L15.5 12 L9.5 18' },
  chevd: { s: 'M6 9.5 L12 15.5 L18 9.5' },
  download: { s: 'M12 4 V14.5 M8 10.5 L12 14.5 L16 10.5 M5 16 V20 H19 V16' },
  bolt: {
    s: 'M13.5 3 L5.5 13.5 H11.5 L10.5 21 L18.5 10.5 H12.5 Z',
    f: 'M13.5 3 L5.5 13.5 H11.5 L10.5 21 L18.5 10.5 H12.5 Z',
  },
  flame: {
    s: 'M12 3 C12.6 7 17.5 9 17.5 14.5 A5.5 5.5 0 0 1 6.5 14.5 C6.5 12.2 7.8 10.8 8.8 9.4 C9.5 11 10.2 11.7 11 12 C10.6 8.6 11 5.6 12 3 Z',
    f: 'M12 3 C12.6 7 17.5 9 17.5 14.5 A5.5 5.5 0 0 1 6.5 14.5 C6.5 12.2 7.8 10.8 8.8 9.4 C9.5 11 10.2 11.7 11 12 C10.6 8.6 11 5.6 12 3 Z',
  },
  drop: {
    s: 'M12 3.5 C9 8 6.5 11 6.5 14.5 A5.5 5.5 0 0 0 17.5 14.5 C17.5 11 15 8 12 3.5 Z',
    f: 'M12 3.5 C9 8 6.5 11 6.5 14.5 A5.5 5.5 0 0 0 17.5 14.5 C17.5 11 15 8 12 3.5 Z',
  },
  wifi: {
    s: 'M4 10 A11.5 11.5 0 0 1 20 10 M7 13.5 A7.2 7.2 0 0 1 17 13.5 M10 17 A2.9 2.9 0 0 1 14 17 M11.2 19.7 a.8 .8 0 1 0 1.6 0 a.8 .8 0 1 0 -1.6 0',
  },
  bin: {
    s: 'M5 7 H19 M9.5 7 V4.5 H14.5 V7 M6.5 7 L7.5 20 H16.5 L17.5 7 M10.5 11 V16.5 M13.5 11 V16.5',
    f: 'M6.5 7 L7.5 20 H16.5 L17.5 7 Z',
    k: 'M10.5 11 V16.5 M13.5 11 V16.5',
    x: 'M5 7 H19 M9.5 7 V4.5 H14.5 V7',
  },
  doc: {
    s: 'M6 3.5 H14.5 L18.5 7.5 V20.5 H6 Z M14.5 3.5 V7.5 H18.5 M9 12 H15.5 M9 15.5 H13',
    f: 'M6 3.5 H14.5 L18.5 7.5 V20.5 H6 Z',
    k: 'M9 12 H15.5 M9 15.5 H13',
  },
  person: {
    s: 'M8.4 8.5 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0 M5 20 C5.8 15.6 8.6 13.6 12 13.6 C15.4 13.6 18.2 15.6 19 20',
    f: 'M8.4 8.5 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0 M5 20 C5.8 15.6 8.6 13.6 12 13.6 C15.4 13.6 18.2 15.6 19 20 Z',
  },
  check: { s: 'M5 12.5 L10 17.5 L19 7' },
  cloud: {
    s: 'M7.5 18.5 A4 4 0 0 1 7 10.6 A5.5 5.5 0 0 1 17.6 11.2 A3.7 3.7 0 0 1 17 18.5 Z M9.5 14.3 L11.5 16.2 L15 12.5',
  },
  scale: {
    s: 'M12 4 V20 M7 20 H17 M5 7.5 H19 M5 7.5 L2.8 13 A2.6 2.6 0 0 0 7.2 13 Z M19 7.5 L16.8 13 A2.6 2.6 0 0 0 21.2 13 Z',
  },
};
const ICF = {
  thin: [1.5, 'round', 'round'],
  round: [1.75, 'round', 'round'],
  bold: [2.2, 'round', 'round'],
  square: [2, 'butt', 'miter'],
  duo: [1.75, 'round', 'round'],
  solid: [1.6, 'round', 'round'],
  hand: [1.9, 'round', 'round'],
  draft: [1.5, 'square', 'miter'],
  over: [1.75, 'round', 'round'],
};
function icon(name, fam = 'round', size = 20) {
  const i = IC[name],
    [w, cap, join] = ICF[fam] || ICF.round;
  let body = `<path d="${i.s}"/>`;
  if (fam === 'duo' && i.f)
    body = `<path d="${i.f}" fill="currentColor" opacity=".2" stroke="none"/>` + body;
  if (fam === 'solid' && i.f)
    body =
      `<path d="${i.f}" fill="currentColor"/>` +
      (i.k ? `<path d="${i.k}" stroke="var(--ico-bg,var(--surface))"/>` : '') +
      (i.x ? `<path d="${i.x}"/>` : '');
  if (fam === 'over' && i.f)
    body =
      `<path d="${i.f}" fill="var(--spot)" stroke="none" transform="translate(1.8 1.6)"/>` + body;
  const flt = fam === 'hand' ? ' filter="url(#fh)"' : '';
  return `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="${join}"${flt} aria-hidden="true">${body}</svg>`;
}

// ---------- status marks (16 grid): one shape per meaning, the family only changes how it is drawn ----------
const MK = {
  ok: {
    t: 'ok',
    n: 'cerchio con spunta',
    sh: '<circle cx="8" cy="8" r="6.9"/>',
    g: 'M4.8 8.3 L7 10.5 L11.2 5.9',
  },
  todo: {
    t: 'todo',
    n: 'triangolo',
    sh: '<path d="M8 1.9 L14.6 13.7 H1.4 Z"/>',
    g: 'M8 6.2 V9.5 M8 11.7 v.01',
  },
  late: {
    t: 'late',
    n: 'quadrato',
    sh: '<rect x="1.7" y="1.7" width="12.6" height="12.6" rx="1.6"/>',
    g: 'M8 4.6 V8.9 M8 11.4 v.01',
  },
  part: {
    t: 'todo',
    n: 'mezzo cerchio',
    sh: '<circle cx="8" cy="8" r="6.2"/>',
    half: 'M8 1.8 A6.2 6.2 0 0 1 8 14.2 Z',
  },
  pay: {
    t: 'late',
    n: 'rombo',
    sh: '<path d="M8 1.4 L14.6 8 L8 14.6 L1.4 8 Z"/>',
    g: 'M5.9 8 H10.1',
  },
  ref: {
    t: 'ref',
    n: 'cartellino con freccia',
    sh: '<path d="M6.2 2.6 H14.2 V13.4 H6.2 L1.6 8 Z"/>',
    g: 'M11.6 8 H6.9 M8.7 6.1 L6.8 8 L8.7 9.9',
  },
  soon: { t: 'soon', n: 'anello', sh: '<circle cx="8" cy="8" r="6.2"/>' },
};
const HATCH =
  'M-4 6 L6 -4 M-4 10 L10 -4 M-4 14 L14 -4 M-4 18 L18 -4 M0 18 L18 0 M4 18 L18 4 M8 18 L18 8 M12 18 L18 12';
const HATCH2 = 'M-2 4 L12 18 M2 0 L18 16 M6 -2 L20 12 M10 -2 L20 8 M-2 8 L8 18 M-2 12 L4 18';
function mark(st, fam = 'fill', size = 16) {
  const pen = fam === 'pen';
  if (pen) fam = 'line';
  const m = MK[st],
    t = m.t === 'soon' ? 'muted' : m.t;
  const tx = `var(--${t})`,
    fl = t === 'muted' ? 'var(--muted)' : `var(--${t}-fill)`,
    bg = t === 'muted' ? 'var(--sunken)' : `var(--${t}-bg)`;
  const kn = 'var(--knock,var(--surface))';
  const G = (c, w = 1.8) =>
    m.g ? `<path d="${m.g}" stroke="${c}" stroke-width="${w}" fill="none"/>` : '';
  const S = (attrs) => m.sh.replace('/>', ` ${attrs}/>`);
  let b;
  if (st === 'soon')
    b = S(
      `fill="none" stroke="${fam === 'fill' || fam === 'soft' ? fl : tx}" stroke-width="1.5"${fam === 'hatch' ? ' stroke-dasharray="2.2 2"' : ''}`,
    );
  else if (st === 'part')
    b =
      S(`fill="none" stroke="${fam === 'fill' || fam === 'soft' ? fl : tx}" stroke-width="1.6"`) +
      `<path d="${m.half}" fill="${fam === 'fill' || fam === 'soft' ? fl : tx}"/>`;
  else if (fam === 'fill')
    b =
      st === 'pay'
        ? S(`fill="none" stroke="${fl}" stroke-width="1.7"`) + G(fl)
        : S(`fill="${fl}" stroke="${fl}" stroke-width="1"`) + G(kn);
  else if (fam === 'soft') b = S(`fill="${bg}" stroke="${fl}" stroke-width="1.2"`) + G(tx, 1.6);
  else if (fam === 'line')
    b =
      st === 'late'
        ? S(`fill="${tx}" stroke="${tx}" stroke-width="1"`) + G(kn)
        : S(`fill="none" stroke="${tx}" stroke-width="1.6"`) + G(tx, 1.6);
  else if (fam === 'stamp')
    b =
      st === 'ok'
        ? `<circle cx="8" cy="8" r="7" fill="none" stroke="${tx}" stroke-width="1.1"/><circle cx="8" cy="8" r="5" fill="none" stroke="${tx}" stroke-width="1"/><path d="M5.6 8.2 L7.3 9.9 L10.5 6.4" stroke="${tx}" stroke-width="1.5" fill="none"/>`
        : st === 'late'
          ? S(`fill="${tx}" stroke="${tx}" stroke-width="1"`) + G(kn)
          : S(`fill="none" stroke="${tx}" stroke-width="1.5"`) + G(tx, 1.5);
  else if (fam === 'hatch') {
    const h = (d) =>
      `<g clip-path="url(#cp-${st})"><path d="${d}" stroke="${tx}" stroke-width="1" fill="none"/></g>`;
    b =
      st === 'ok'
        ? S(`fill="${tx}" stroke="${tx}" stroke-width="1"`) + G(kn)
        : st === 'todo'
          ? h(HATCH) + S(`fill="none" stroke="${tx}" stroke-width="1.5"`)
          : st === 'late'
            ? h(HATCH) + h(HATCH2) + S(`fill="none" stroke="${tx}" stroke-width="2"`)
            : S(`fill="none" stroke="${tx}" stroke-width="1.5"`) + G(tx, 1.5);
  }
  return `<svg class="mk" viewBox="0 0 16 16" width="${size}" height="${size}" stroke-linecap="round" stroke-linejoin="round"${pen ? ' filter="url(#fh)"' : ''} aria-hidden="true">${b}</svg>`;
}
const label = (st, text, c = {}) =>
  `<span class="lb lb-${c.lab || 'plain'}" data-t="${MK[st].t}">${c.nomk ? '' : mark(st, c.mk || 'fill', 14)}<span>${text}</span></span>`;

// ---------- the bird (poses from mascotte/forme-7.html) ----------
const POSE = {
  a: {
    legs: [
      [58, 68, 58, 77],
      [66, 68, 67, 77],
    ],
    perch: [42, 88, 78],
    eye: [58, 29],
    tail: '46,47 13,66 48,58',
    beak: '54,24 39,31 54,36',
    body: [
      {
        d: 'M54 36 C48 40 44 46 44 52 C44 62 52 69 62 69 C72 69 80 62 80 52 C80 42 76 32 71 26 L56 30 Z',
      },
      { c: [62, 30, 10.5] },
    ],
    breast: 'M67 37 C76 40 80 46 80 52 C80 62 72 69 62 69 C68 61 70 48 67 37 Z',
    wing: 'M52 47 C54 57 60 61 69 59',
    wing2: 'M57 46 C59 52 63 55 70 53',
    hatch: 'M70 34 L64 42 M75 40 L65 52 M78 48 L66 62 M77 57 L69 66',
    geo: {
      tail: '46,47 13,66 48,58',
      body: [{ c: [62, 51, 18] }, { c: [62, 28, 11] }],
      chest: { d: 'M62 33 A18 18 0 0 1 62 69 Z' },
      wing: { d: 'M62 51 L62 69 A18 18 0 0 1 44 51 Z' },
      beak: '53,22 37,28 53,34',
      eye: [58, 27],
    },
  },
  b: {
    legs: [
      [56, 69, 56, 77],
      [64, 69, 64, 77],
    ],
    perch: [40, 84, 78],
    eye: [70, 42],
    tail: '46,43 10,56 46,57',
    beak: '77,40 92,45 78,51',
    body: [{ c: [60, 50, 20] }],
    breast: 'M60 70 A20 20 0 0 0 80 50 C73 50 68 54 66 60 C64 64 62 68 60 70 Z',
    wing: 'M49 47 A17 17 0 0 0 71 61',
    wing2: 'M54 46 A12 12 0 0 0 68 56',
    hatch: 'M72 50 L63 64 M77 54 L66 69 M80 59 L72 69',
    geo: {
      tail: '46,43 10,56 46,57',
      body: [{ c: [60, 50, 20] }],
      chest: { d: 'M60 50 L80 50 A20 20 0 0 1 60 70 Z' },
      wing: { d: 'M60 50 L60 67 A17 17 0 0 1 43 50 Z' },
      beak: '77,39 93,45 78,51',
      eye: [68, 41],
    },
  },
  c: {
    legs: [
      [56, 68, 56, 77],
      [64, 68, 65, 77],
    ],
    perch: [44, 88, 78],
    eye: [72, 40],
    beak: '80,36 95,42 81,47',
    body: [
      { d: 'M13 66 C36 40 54 28 68 30 C80 32 84 44 80 56 C76 66 64 70 52 68 C38 66 24 66 13 66 Z' },
    ],
    breast: 'M68 30 C80 32 84 44 80 56 C77 64 67 69 57 68.5 C65 60 70 46 68 30 Z',
    wing: 'M40 57 C50 51 58 53 63 61',
    wing2: 'M33 61 C42 57 49 58 55 63',
    hatch: 'M72 38 L64 46 M77 44 L65 56 M79 52 L68 64',
    geo: {
      body: [{ d: 'M13 68 L64 28 A20 20 0 0 1 64 68 Z' }],
      chest: { d: 'M64 28 A20 20 0 0 1 64 68 Z' },
      wing: '36,68 64,68 64,46',
      beak: '82,38 97,44 82,50',
      eye: [71, 40],
    },
  },
};
const BIRDN = {
  linea: 'Linea viva · peso unico',
  aperta: 'Linea viva · linea aperta',
  pieno: 'Linea viva · linea e pieno',
  pennarello: 'Disegnato a mano · pennarello',
  penna: 'Disegnato a mano · penna',
  lino: 'Disegnato a mano · linoleum',
  geo: 'Geometria italiana · due colori',
  sagoma: 'Sagoma piena',
  anello: 'Stemma · anello sottile',
  negativo: 'Stemma · negativo',
  sigillo: 'Stemma · sigillo',
  tratteggio: 'Linea viva · petto a tratteggio',
  intarsio: 'Geometria italiana · intarsio',
};
function bird(style, size, o = {}) {
  const p = POSE[o.pose || 'b'],
    mono = o.mono;
  const ink = mono ? 'currentColor' : o.ink || 'var(--mk-ink)',
    acc = mono ? 'currentColor' : o.acc || 'var(--mk-acc)',
    bg = o.bg || 'var(--mk-bg,var(--surface))';
  const sh = (s, a) =>
    typeof s === 'string'
      ? `<polygon points="${s}" ${a}/>`
      : s.d
        ? `<path d="${s.d}" ${a}/>`
        : `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.c[2]}" ${a}/>`;
  const ln = (d, c, w, x = '') =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  const parts = [...(p.tail ? [p.tail] : []), ...p.body, p.beak];
  const base = (c, w) =>
    p.legs.map((l) => ln(`M${l[0]} ${l[1]} L${l[2]} ${l[3]}`, c, w)).join('') +
    ln(`M${p.perch[0]} ${p.perch[2]} L${p.perch[1]} ${p.perch[2]}`, c, w);
  const dot = (c, r) => `<circle cx="${p.eye[0]}" cy="${p.eye[1]}" r="${r}" fill="${c}"/>`;
  const union = (w, c, b) =>
    parts
      .map((s) =>
        sh(s, `fill="${b}" stroke="${c}" stroke-width="${w * 2}" stroke-linejoin="round"`),
      )
      .join('') + parts.map((s) => sh(s, `fill="${b}"`)).join('');
  const sil = (c) => parts.map((s) => sh(s, `fill="${c}"`)).join('');
  const kam = (fg, b) =>
    base(fg, 3) + sil(fg) + ln(p.wing, b, 2.6) + ln(p.wing2, b, 2) + dot(b, 2.6);
  const fit = (x, k = 0.76) =>
    `<g transform="translate(50 51) scale(${k}) translate(-50 -52)">${x}</g>`;
  const chest = mono ? '' : `<path d="${p.breast}" fill="${acc}"/>`;
  const g = p.geo;
  let s;
  switch (style) {
    case 'aperta':
      s =
        union(2.4, ink, bg) +
        (mono
          ? ''
          : `<path d="${p.breast}" fill="${acc}" transform="translate(3 2)" opacity=".9"/>`) +
        base(ink, 2.4) +
        ln(p.wing, ink, 2.4) +
        dot(ink, 2.3);
      break;
    case 'pieno':
      s =
        union(3, ink, bg) +
        (p.tail ? sh(p.tail, `fill="${ink}"`) : '') +
        sh(p.beak, `fill="${ink}"`) +
        chest +
        base(ink, 3) +
        ln(p.wing, ink, 3) +
        dot(ink, 2.5);
      break;
    case 'pennarello':
      s = `<g filter="url(#fh)">${union(3.6, ink, bg)}${mono ? '' : `<path d="${p.breast}" fill="${acc}" transform="translate(2.5 2)"/>`}${base(ink, 3.6)}${ln(p.wing, ink, 3.6)}${dot(ink, 2.9)}</g>`;
      break;
    case 'penna':
      s = `<g filter="url(#fh)"><g opacity=".45" transform="translate(1.3 1)">${union(1.3, ink, bg)}</g>${union(1.7, ink, bg)}${ln(p.hatch, acc, 1.5)}${ln(p.hatch, acc, 1.5, 'transform="translate(-3.4 -.6)"')}${base(ink, 1.9)}${ln(p.wing, ink, 1.7)}${ln(p.wing2, ink, 1.3)}${dot(ink, 2.1)}</g>`;
      break;
    case 'lino':
      s = `<g filter="url(#fl)">${base(ink, 3.2)}${sil(ink)}${chest}${ln(p.hatch, bg, 1.6)}${ln(p.wing, bg, 2.6)}${ln(p.wing2, bg, 1.8)}${dot(bg, 2.6)}</g>`;
      break;
    case 'tratteggio':
      s =
        union(3, ink, bg) +
        ln(p.hatch, ink, 1.5) +
        ln(p.hatch, ink, 1.5, 'transform="translate(-3.4 -.6)"') +
        base(ink, 3) +
        ln(p.wing, ink, 3) +
        dot(ink, 2.5);
      break;
    case 'geo':
      s =
        base(ink, 3.2) +
        (g.tail ? sh(g.tail, `fill="${ink}"`) : '') +
        g.body.map((x) => sh(x, `fill="${ink}"`)).join('') +
        sh(g.chest, `fill="${acc}"`) +
        sh(g.wing, `fill="${bg}"`) +
        sh(g.beak, `fill="${acc}"`) +
        `<circle cx="${g.eye[0]}" cy="${g.eye[1]}" r="4.4" fill="${bg}"/><circle cx="${g.eye[0] + 0.6}" cy="${g.eye[1]}" r="2.1" fill="${ink}"/>`;
      break;
    case 'intarsio': {
      const j = `stroke="${o.joint || 'var(--brass)'}" stroke-width="1"`,
        c2 = mono ? ink : o.acc2 || 'var(--mk-acc2)';
      s =
        base(ink, 3) +
        (g.tail ? sh(g.tail, `fill="${c2}" ${j}`) : '') +
        g.body.map((x) => sh(x, `fill="${ink}" ${j}`)).join('') +
        sh(g.chest, `fill="${acc}" ${j}`) +
        sh(g.wing, `fill="${c2}" ${j}`) +
        sh(g.beak, `fill="${o.joint || 'var(--brass)'}"`) +
        `<circle cx="${g.eye[0]}" cy="${g.eye[1]}" r="3.6" fill="${bg}" ${j}/><circle cx="${g.eye[0] + 0.5}" cy="${g.eye[1]}" r="1.7" fill="${ink}"/>`;
      break;
    }
    case 'sagoma':
      s = base(ink, 3.2) + sil(ink) + ln(p.wing, bg, 3) + dot(bg, 2.6);
      break;
    case 'anello':
      s =
        `<circle cx="50" cy="50" r="45" fill="none" stroke="${ink}" stroke-width="2.6"/>` +
        fit(kam(ink, bg), 0.78);
      break;
    case 'negativo':
      s = `<circle cx="50" cy="50" r="47" fill="${ink}"/>` + fit(kam(mono ? bg : acc, ink));
      break;
    case 'sigillo':
      s =
        `<rect x="6" y="6" width="88" height="88" rx="14" fill="${ink}"/>` +
        fit(kam(mono ? bg : acc, ink));
      break;
    default:
      s = union(4, ink, bg) + chest + base(ink, 4) + ln(p.wing, ink, 4) + dot(ink, 2.8);
  }
  return `<svg class="bird" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Robin">${s}</svg>`;
}

// ---------- canonical sample data (docs/design/proposte/BRIEF-giro-2.md; first names are invented) ----------
const APT = [
  {
    n: 'Berchet',
    st: 'ok',
    ph: 'Tutto a posto',
    posti: 5,
    bad: 0,
    saldo: '€ 412,30',
    nx: 'Niente da fare.',
    sp: [9, 11, 10, 13, 12, 15, 17],
  },
  {
    n: 'Lovarini',
    st: 'todo',
    ph: '2 cose da fare',
    posti: 4,
    bad: 0,
    saldo: '€ 188,75',
    nx: 'Bolletta gas da confermare',
    sp: [15, 16, 13, 14, 11, 12, 9],
  },
  {
    n: 'Pulci',
    st: 'late',
    ph: '1 scadenza passata',
    posti: 4,
    bad: 1,
    saldo: '- € 63,00',
    neg: 1,
    nx: 'Affitto di novembre non ricevuto',
    sp: [12, 11, 10, 9, 7, 6, 3],
  },
];
const TODO = [
  {
    st: 'todo',
    cat: 'flame',
    t: 'Bolletta Hera gas di Lovarini da confermare',
    m: 'Lovarini · arrivata ieri · € 187,40',
    lb: 'Da confermare',
    ac: 'Controlla',
  },
  {
    st: 'late',
    cat: 'home',
    t: 'Affitto di novembre non ricevuto: Giulia R. (Pulci)',
    m: 'Pulci · atteso entro il 5/11 · € 420,00',
    lb: 'Scaduto',
    ac: 'Apri',
  },
  {
    st: 'soon',
    cat: 'building',
    t: 'Rata condominio Lovarini in scadenza il 10/12',
    m: 'Lovarini · € 320,00 · tra 29 giorni',
    lb: 'In scadenza',
    ac: 'Vedi',
  },
  {
    st: 'todo',
    cat: 'scale',
    t: 'Conguaglio Pulci da inviare',
    m: 'Pulci · calcolato il 28/10 · 4 inquilini',
    lb: 'Da inviare',
    ac: 'Apri',
  },
];
const OPS = [
  ['P', 'Piero ha confermato la bolletta luce di Berchet', 'oggi · 09:42', 1],
  ['M', "Marta ha importato l'estratto conto di ottobre", 'ieri · 18:10'],
  ['P', "Piero ha registrato l'affitto di Sofia B.", 'ieri · 11:05'],
];
const CONG = [
  ['Marco T.', '12', '€ 418,60', '€ 360,00', '€ 58,60', 'pay', 'Da pagare'],
  ['Sofia B.', '12', '€ 402,15', '€ 360,00', '€ 42,15', 'part', 'Parziale'],
  ['Luca P.', '10', '€ 300,00', '€ 300,00', '€ 0,00', 'ok', 'Saldato'],
  ['Anna V.', '12', '€ 305,40', '€ 360,00', '- € 54,60', 'ref', 'Da rimborsare'],
  ['Elena C.', '12', '€ 446,85', '€ 360,00', '€ 86,85', 'ok', 'Saldato'],
];
const BLOCKS = [
  ['bolt', 'Elettricità', '6 bollette', '€ 812,46'],
  ['flame', 'Gas', '', '€ 412,40'],
  ['drop', 'Acqua', '', '€ 188,30'],
  ['wifi', 'Internet', '', '€ 359,40'],
  ['bin', 'TARI', '', '€ 100,44'],
  ['building', 'Condominio', 'nessuna rata trovata', '€ 0,00'],
];
const NAV = [
  ['home', 'Home'],
  ['inbox', 'Da rivedere', 3],
  ['building', 'Appartamenti'],
  0,
  ['calendar', 'Scadenze e pagamenti'],
  ['swap', 'Saldo tra conti'],
  ['percent', 'Tasse e stime'],
];
const ALL_STATES = [
  ['ok', 'Saldato'],
  ['todo', 'Da fare'],
  ['late', 'Scaduto'],
  ['part', 'Parziale'],
  ['pay', 'Da pagare'],
  ['ref', 'Da rimborsare'],
  ['soon', 'In arrivo'],
];

// ---------- small pieces ----------
function posti(a, c) {
  const k = c.posti || 'dot';
  if (k === 'none') return '';
  if (k === 'pie') {
    const f = (a.posti - a.bad) / a.posti,
      e = f * 6.2832 - 1.5708,
      big = f > 0.5 ? 1 : 0;
    return `<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="12.2" fill="none" stroke="var(--text)" stroke-width="1.4"/>${f >= 1 ? '<circle cx="14" cy="14" r="12.2" fill="var(--spot)"/>' : `<path d="M14 14 L14 1.8 A12.2 12.2 0 ${big} 1 ${(14 + 12.2 * Math.cos(e)).toFixed(2)} ${(14 + 12.2 * Math.sin(e)).toFixed(2)} Z" fill="var(--spot)"/>`}</svg>`;
  }
  return Array.from({ length: a.posti }, (_, i) => {
    const bad = i >= a.posti - a.bad;
    if (k === 'mark') return mark(bad ? 'late' : 'ok', c.mk, 13);
    return `<i class="p p-${k}${bad ? ' bad' : ''}"></i>`;
  }).join('');
}
function spark(a) {
  const pts = a.sp.map((v, i) => [i * (120 / 6), 34 - v * 1.7]),
    d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const col = a.neg ? 'var(--late-fill)' : 'var(--primary)';
  return `<svg class="spk" viewBox="-2 0 124 38" width="124" height="38" fill="none" aria-hidden="true"><path d="${d} L120 38 L0 38 Z" fill="${col}" opacity=".1"/><path d="${d}" stroke="${col}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${pts[6][0]}" cy="${pts[6][1]}" r="2.4" fill="${col}"/></svg>`;
}
function hatchRect(x, y, w, h, step, col, sw = 1.2) {
  let d = '';
  for (let k = -h + step / 2; k < w; k += step) {
    let x1 = x + k,
      y1 = y + h,
      x2 = x + k + h,
      y2 = y;
    if (x1 < x) {
      y1 -= x - x1;
      x1 = x;
    }
    if (x2 > x + w) {
      y2 += x2 - (x + w);
      x2 = x + w;
    }
    d += `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} `;
  }
  return `<path d="${d}" stroke="${col}" stroke-width="${sw}" fill="none"/>`;
}
// A schematic row of rooms: only the number of places and their state, never the real plan.
function plan(a, win) {
  const n = a.posti,
    W = 240,
    H = 74,
    cw = (W - 8) / n;
  let s = `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="none" stroke="var(--line)" stroke-width="3"/>`;
  for (let i = 0; i < n; i++) {
    const x = 4 + i * cw,
      bad = i >= n - a.bad;
    if (i)
      s += `<path d="M${x} 4 V${H - 22}" stroke="var(--line)" stroke-width="1.5"/><path d="M${x} ${H - 22} A14 14 0 0 1 ${x + 14} ${H - 8}" stroke="var(--line)" stroke-width=".8" fill="none" stroke-dasharray="2 2"/>`;
    s += bad
      ? hatchRect(x + 3, 7, cw - 6, 40, 7, 'var(--late)') +
        `<rect x="${x + 3}" y="7" width="${cw - 6}" height="40" fill="none" stroke="var(--late)" stroke-width="1.4"/>`
      : `<rect x="${x + 3}" y="7" width="${cw - 6}" height="40" fill="var(--line)" opacity=".1"/><circle cx="${x + cw / 2}" cy="27" r="3" fill="var(--line)"/>`;
  }
  return `<svg class="pln" viewBox="0 0 ${W} ${H}" width="100%" fill="none" role="img" aria-label="${a.posti} posti, ${a.posti - a.bad} in regola">${s}</svg>`;
}
// A little house front: one window per place.
function facade(a) {
  const n = a.posti,
    cols = n > 4 ? 3 : 2,
    rows = Math.ceil(n / cols),
    W = 120,
    H = 96;
  let s = `<path d="M8 ${H - 4} V34 L60 8 L112 34 V${H - 4} Z" fill="var(--surface)" stroke="var(--line)" stroke-width="2.2" stroke-linejoin="round"/><path d="M2 ${H - 4} H118" stroke="var(--line)" stroke-width="2.2" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols),
      c = i % cols,
      inRow = Math.min(cols, n - r * cols),
      x = 60 - (inRow * 22 - 6) / 2 + c * 22,
      y = 40 + r * 24,
      bad = i >= n - a.bad;
    s += bad
      ? hatchRect(x, y, 16, 18, 5.5, 'var(--late)', 1.1) +
        `<rect x="${x}" y="${y}" width="16" height="18" fill="none" stroke="var(--late)" stroke-width="1.6"/>`
      : `<rect x="${x}" y="${y}" width="16" height="18" fill="var(--line)" opacity=".85"/><path d="M${x + 8} ${y} V${y + 18}" stroke="var(--surface)" stroke-width="1.2"/>`;
  }
  return `<svg class="fcd" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="none" role="img" aria-label="${a.posti} posti, ${a.posti - a.bad} in regola">${s}</svg>`;
}
const shapeBig = (st) =>
  ({
    ok: '<circle cx="24" cy="24" r="21"/>',
    todo: '<path d="M24 4 L46 43 H2 Z"/>',
    late: '<rect x="4" y="4" width="40" height="40"/>',
  })[st];

// ---------- boards ----------
function nav(c) {
  const fam = c.ico || 'round',
    items = NAV.map((i) =>
      !i
        ? `<span class="sec">Banca e fisco</span>`
        : `<a${i[0] === 'home' ? ' class="on"' : ''}>${c.navIco === false ? '' : `<span class="ni">${icon(i[0], c.navFam || fam, 18)}</span>`}<span>${i[1]}</span>${i[2] ? `<i class="ct">${i[2]}</i>` : ''}</a>`,
    ).join('');
  return `<nav class="nv"><span class="br"><span class="bm">${bird(c.bird, c.birdNav || 26, { mono: c.birdNavMono })}</span><span>Robin</span></span>${items}<span class="sp"></span>${c.navExtra || ''}<a class="st">${c.navIco === false ? '' : `<span class="ni">${icon('sliders', c.navFam || fam, 18)}</span>`}<span>Impostazioni</span></a></nav>`;
}
function apt(a, c) {
  const lead =
    c.lead === 'initial'
      ? `<span class="ld in">${a.n[0]}</span>`
      : c.lead === 'none'
        ? ''
        : c.lead === 'shape'
          ? `<svg class="ld big" viewBox="0 0 48 48" width="44" height="44" fill="var(--${a.st}-fill)" aria-hidden="true">${shapeBig(a.st)}</svg>`
          : `<span class="ld">${icon('home', c.leadFam || c.ico || 'round', 18)}</span>`;
  const extra =
    c.apt === 'account'
      ? spark(a)
      : c.apt === 'plan'
        ? plan(a)
        : c.apt === 'facade'
          ? facade(a)
          : '';
  return `<article class="a" data-st="${a.st}">
    <div class="hd">${lead}<h3>${a.n}</h3><span class="po">${a.posti} posti${c.chev === false ? '' : icon('chev', 'round', 14)}</span></div>
    <div class="stt">${label(a.st, a.ph, { lab: c.aptLab || c.lab, mk: c.mk })}</div>
    <div class="sa"><span class="k">Saldo di cassa</span><span class="v num${a.neg ? ' neg' : ''}">${a.saldo}</span></div>
    <div class="rg"><span class="k">${a.posti - a.bad} su ${a.posti} in regola</span><span class="dots">${posti(a, c)}</span></div>
    ${extra ? `<div class="xt">${extra}</div>` : ''}
    <div class="nx">${a.nx}</div>
  </article>`;
}
function hero(c) {
  const B = [
      [62, 52],
      [66, 50],
      [56, 60],
      [78, 70],
      [70, 64],
      [40, 26],
    ],
    M = ['giu', 'lug', 'ago', 'set', 'ott', 'nov'];
  const bars = B.map(
    (b, i) =>
      `<g transform="translate(${i * 62} 0)" opacity="${i === 5 ? 0.5 : 1}"><rect x="0" y="${84 - b[0]}" width="12" height="${b[0]}" rx="${c.barR ?? 3}" fill="var(--primary)"/><rect x="16" y="${84 - b[1]}" width="12" height="${b[1]}" rx="${c.barR ?? 3}" fill="var(--bar2,var(--rule-strong,var(--muted)))"/></g>`,
  ).join('');
  return `<section class="hero"><div class="hb"><span class="k">Saldo di cassa · tre appartamenti</span><span class="tv num">€ 538,05</span>
    <span class="br3">${APT.map((a) => `<span>${a.n} <b class="num${a.neg ? ' neg' : ''}">${a.saldo}</b></span>`).join('')}</span></div>
    ${
      c.heroArt
        ? `<div class="hc art">${c.heroArt}</div>`
        : `<div class="hc"><div class="hk"><b>Flusso di cassa</b><span>ultimi 6 mesi · esempio</span><i class="l1"></i>Entrate<i class="l2"></i>Uscite</div>
    <svg viewBox="0 -4 350 108" width="350" height="108" aria-hidden="true">${bars}<path d="M-6 84.5 H346" stroke="var(--rule)"/>${M.map((m, i) => `<text x="${i * 62 + 14}" y="100" text-anchor="middle" font-size="11" fill="var(--muted)">${m}</text>`).join('')}</svg></div>`
    }</section>`;
}
function todo(c) {
  const lead = (t) =>
    c.rowLead === 'cat'
      ? `<span class="cat" data-c="${t.cat}">${icon(t.cat, c.catFam || c.ico || 'round', 16)}</span>`
      : c.rowLead === 'none'
        ? '<span></span>'
        : mark(t.st, c.mk, c.rowMk || 18);
  return `<section class="sx td"><div class="shd"><h2>Cose da fare</h2><span class="seg"><span class="on">Tutti</span><span>Per me</span></span></div>
    <ul class="ls">${TODO.map((t) => `<li data-t="${MK[t.st].t}">${lead(t)}<div><b>${t.t}</b><small>${t.m}</small></div>${c.rowLab === false ? '<span></span>' : label(t.st, t.lb, { lab: c.rowLabStyle || 'plain', mk: c.mk, nomk: c.rowLead !== 'cat' })}<a class="ac">${t.ac}${c.acArrow === false ? '' : icon(c.acIcon || 'chev', c.ico === 'square' ? 'square' : 'round', 14)}</a></li>`).join('')}</ul></section>`;
}
function ops(c) {
  return `<section class="sx op"><div class="shd"><h2>Operazioni recenti</h2><a class="ac">Vedi tutte</a></div>
    <ul class="ls">${OPS.map((o) => `<li><span class="av">${o[0]}</span><div><b>${o[1]}</b><small>${o[2]}${o[3] ? ' · <a class="ac">Annulla</a>' : ''}</small></div></li>`).join('')}</ul></section>`;
}
function home(v) {
  const c = v.c,
    top = c.nav === 'top';
  const hl = `<header class="hl"><div><h1>Buongiorno.</h1><p class="sb">${c.note ? `<span class="hw">${c.note}</span>` : 'Mercoledì 11 novembre 2026. Tre cose aspettano una tua occhiata, il resto è in ordine.'}</p></div>
    ${c.cta === false ? '' : `<div class="cta"><button class="btn pri">Rivedi (3)${c.btnArrow ? icon('arrow', c.ico === 'square' ? 'square' : 'round', 18) : ''}</button><small>1 bolletta e 2 bonifici da confermare</small></div>`}</header>`;
  const tb =
    c.tb === false
      ? ''
      : `<div class="tb"><span class="sel">Tutti ${icon('chevd', 'round', 14)}</span><span class="sel">2025-26 ${icon('chevd', 'round', 14)}</span><span class="srch">${icon('search', c.ico === 'square' ? 'square' : 'round', 16)}Cerca bollette, inquilini, importi<kbd>Ctrl K</kbd></span><span class="sy">${icon('cloud', 'round', 16)}Sincronizzato · 2 min fa</span><span class="us">Marta<i>M</i></span></div>`;
  const aps = `<div class="ap ap-${c.apt || 'widget'}">${c.aptHead ? `<div class="aph">${c.aptHead}</div>` : ''}${APT.map((a) => apt(a, c)).join('')}${c.aptTail || ''}</div>`;
  const body =
    c.lay === 'feed'
      ? `${c.hero ? hero(c) : ''}<div class="lo"><div class="st1">${todo(c)}${ops(c)}</div>${aps}</div>`
      : `${c.hero ? hero(c) : ''}${aps}<div class="lo">${todo(c)}${ops(c)}</div>`;
  return `<div class="bd${top ? ' top' : ''}">${nav(c)}<div class="mn">${tb}${hl}${body}</div>${c.deco || ''}</div>`;
}
function sheet(v) {
  const c = v.c,
    sq = c.ico === 'square' ? 'square' : 'round';
  return `<div class="bd sh2"><header class="hl"><div><h1>Berchet · Annualità 2025-26</h1><p class="sb">Calcolato oggi alle 09:40 · non ancora inviato agli inquilini</p></div>
      <div class="cta"><button class="btn pri">Prepara il messaggio${c.btnArrow ? icon('arrow', sq, 18) : ''}</button><small>Lo rileggi tu prima di mandarlo</small></div></header>
    <div class="tabs"><span>Affitti e pagamenti</span><span>Bollette</span><span class="on">Conguaglio</span><span>Inquilini</span><span>Condominio</span><span>Excel</span></div>
    <div class="cg"><div><div class="tw"><table class="t"><thead><tr><th>Inquilino</th><th>Mesi</th><th>Quota costi</th><th>Forfait incassato</th><th>Differenza</th><th>Stato</th></tr></thead>
      <tbody>${CONG.map((r) => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num"><b>${r[4]}</b></td><td>${label(r[5], r[6], { lab: c.lab, mk: c.mk })}</td></tr>`).join('')}
      <tr class="tot"><td>Totale</td><td class="num">58</td><td class="num">€ 1.873,00</td><td class="num">€ 1.740,00</td><td class="num">€ 133,00</td><td>netto</td></tr></tbody></table></div>
      <p class="fn">Gli importi contano solo le voci trovate nell'estratto conto.</p></div>
    <section class="sx"><div class="shd"><h2>Bollette per tipologia</h2></div><ul class="ls bl">${BLOCKS.map((b) => `<li><span class="cat" data-c="${b[0]}">${icon(b[0], c.catFam || c.ico || 'round', 16)}</span><div><b>${b[1]}</b>${b[2] ? `<small>${b[2]}</small>` : ''}</div><span class="num">${b[3]}</span></li>`).join('')}
      <li class="tot"><span></span><div><b>Totale</b></div><span class="num">€ 1.873,00</span></li></ul></section></div>
    <div class="toast" role="status"><span class="tm">${bird(c.birdToast || c.bird, 30, { mono: c.toastMono !== false, bg: 'var(--toast-bg,var(--text))' })}</span><span>Bolletta confermata</span><u>Annulla</u></div>${c.deco2 || ''}</div>`;
}
function kit(v) {
  const c = v.c,
    sq = c.ico === 'square' ? 'square' : 'round';
  const btnRow = (cls, t) =>
    ['', 'is-hover', 'is-press', 'is-focus', 'is-dis']
      .map(
        (s) =>
          `<button class="btn ${cls} ${s}">${t}${cls === 'pri' && c.btnArrow ? icon('arrow', sq, 18) : ''}</button>`,
      )
      .join('');
  return `<div class="kit">
    <section class="k-btn"><h4>Pulsanti · normale, sopra, premuto, fuoco, disattivo</h4><div class="rw">${btnRow('pri', 'Conferma')}</div><div class="rw">${btnRow('sec', 'Rivedi')}</div><div class="rw">${btnRow('txt', 'Annulla')}</div></section>
    <section class="k-fld"><h4>Campi e selettori</h4><div class="rw fl"><label class="fd"><span>Importo</span><span class="in focus"><span class="num">1.234,56</span><i>€</i></span></label>
      <label class="fd"><span>Scadenza</span><span class="in err"><span class="num">31/02/2026</span></span><small>${mark('late', c.mk, 13)}Questa data non esiste.</small></label></div>
      <div class="rw"><span class="seg"><span class="on">Mese</span><span>Trimestre</span><span>Anno</span></span></div></section>
    <section class="k-st"><h4>Segni di stato · una forma per significato</h4><div class="rw wrap">${ALL_STATES.map((s) => label(s[0], s[1], { lab: c.lab, mk: c.mk })).join('')}</div>
      <div class="rw gray">${ALL_STATES.map((s) => mark(s[0], c.mk, 16)).join('')}<span class="cap">a 16 px, in grigio</span></div></section>
    <section class="k-ico"><h4>Icone · ${{ thin: 'tratto 1,5 tondo', round: 'tratto 1,75 tondo', bold: 'tratto 2,2 tondo', square: 'tratto 2 a spigolo', duo: 'tratto più campitura', solid: 'piene', hand: 'tratto a mano', draft: 'tratto 1,5 a spigolo, da disegno tecnico', over: 'tratto più campitura fuori registro' }[c.ico || 'round']}</h4>
      <div class="rw wrap ics">${['home', 'inbox', 'building', 'calendar', 'swap', 'percent', 'doc', 'person', 'bolt', 'flame', 'drop', 'wifi', 'bin', 'search', 'undo', 'download'].map((n) => `<span class="${c.icoTile ? 'cat' : 'pl'}" data-c="${n}">${icon(n, c.ico || 'round', 20)}</span>`).join('')}</div></section>
    <section class="k-bird"><h4>Il passero · ${BIRDN[c.bird] || BIRDN.linea}</h4><div class="rw brd"><span class="lk"><span class="bm">${bird(c.bird, 44)}</span>Robin</span>${[32, 24, 16].map((n) => bird(c.bird, n, { mono: n < 24 })).join('')}</div>
      <div class="rw wt"><span class="bm">${bird(c.bird, 40, { pose: 'a' })}</span><div><span>Sto leggendo l'estratto conto…</span><span class="perch"><i></i></span></div></div>
      <div class="rw em"><span class="bm">${bird(c.bird, 48, { pose: 'c' })}</span><span>Niente da rivedere.</span></div></section>
    <section class="k-type"><h4>Caratteri</h4><p class="t1">Conguaglio 2026</p><p class="t2 num">€ 1.259,66</p><p class="t3">La bolletta del gas è arrivata e corrisponde all'estratto conto.</p>
      <p class="cap" data-fonts></p></section>
    <section class="k-col"><h4>Colori</h4><div class="rw wrap chips">${[
      ['--bg', 'Fondo'],
      ['--surface', 'Superficie'],
      ['--text', 'Inchiostro'],
      ['--muted', 'Tenue'],
      ['--primary', 'Azione'],
      ['--ok-fill', 'Positivo'],
      ['--todo-fill', 'Attenzione'],
      ['--late-fill', 'Scaduto'],
      ['--ref-fill', 'Rimborso'],
      ['--mk-acc', 'Passero'],
    ]
      .map(
        (x) =>
          `<span class="chip"><i style="background:var(${x[0]})"></i>${x[1]}<code data-v="${x[0]}"></code></span>`,
      )
      .join('')}</div></section>
  </div>`;
}

// ---------- generated ornaments (deterministic: same seed, same drawing) ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
// Seamless terrazzo tile as a CSS background. Only for areas that carry no text.
function terrazzo(seed, ground, chips, n = 60, size = 220) {
  const r = rng(seed);
  let s = `<rect width="${size}" height="${size}" fill="${ground}"/>`;
  for (let i = 0; i < n; i++) {
    const cx = r() * size,
      cy = r() * size,
      rad = 2.5 + r() * r() * 11,
      k = 4 + Math.floor(r() * 3),
      a0 = r() * 6.28,
      col = chips[Math.floor(r() * chips.length)];
    const pts = Array.from({ length: k }, (_, j) => {
      const a = a0 + (j * 6.283) / k + (r() - 0.5) * 0.7,
        d = rad * (0.6 + r() * 0.5);
      return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
    });
    for (const [dx, dy] of [
      [0, 0],
      [size, 0],
      [-size, 0],
      [0, size],
      [0, -size],
    ]) {
      if (
        (dx || dy) &&
        !(cx + dx > -16 && cx + dx < size + 16 && cy + dy > -16 && cy + dy < size + 16)
      )
        continue;
      s += `<polygon points="${pts.map((p) => (p[0] + dx).toFixed(1) + ',' + (p[1] + dy).toFixed(1)).join(' ')}" fill="${col}"/>`;
    }
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${s}</svg>`)}")`;
}
// Crazy paving: jittered grid of stone pieces with grout showing between them.
function palladiana(seed, w, h, nx, ny, pal, grout) {
  const r = rng(seed),
    P = [];
  for (let j = 0; j <= ny; j++) {
    P.push([]);
    for (let i = 0; i <= nx; i++)
      P[j].push([
        ((i + (i && i < nx ? (r() - 0.5) * 0.64 : 0)) * w) / nx,
        ((j + (j && j < ny ? (r() - 0.5) * 0.64 : 0)) * h) / ny,
      ]);
  }
  const piece = (q) => {
    const cx = q.reduce((a, p) => a + p[0], 0) / q.length,
      cy = q.reduce((a, p) => a + p[1], 0) / q.length;
    return `<polygon points="${q.map((p) => (cx + (p[0] - cx) * 0.92).toFixed(1) + ',' + (cy + (p[1] - cy) * 0.92).toFixed(1)).join(' ')}" fill="${pal[Math.floor(r() * pal.length)]}"/>`;
  };
  let s = `<rect width="${w}" height="${h}" fill="${grout}"/>`;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const q = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]];
      s += r() < 0.34 ? piece([q[0], q[1], q[2]]) + piece([q[0], q[2], q[3]]) : piece(q);
    }
  return `<svg class="pal" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`;
}
// Banknote rosette.
function guilloche(n = 14) {
  let s = '';
  for (let k = 0; k < n; k++) {
    let d = '';
    for (let i = 0; i <= 240; i++) {
      const t = (i / 240) * 6.2832,
        rr = 60 + 26 * Math.sin(8 * t + (k * 6.2832) / n) + 8 * Math.sin(3 * t - k * 0.5);
      d +=
        (i ? 'L' : 'M') +
        (100 + rr * Math.cos(t)).toFixed(1) +
        ' ' +
        (100 + rr * Math.sin(t)).toFixed(1);
    }
    s += `<path d="${d}Z"/>`;
  }
  return `<svg class="gui" viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width=".55" aria-hidden="true">${s}<circle cx="100" cy="100" r="97"/><circle cx="100" cy="100" r="25"/></svg>`;
}
