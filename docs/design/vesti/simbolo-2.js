/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Robin · vesti, secondo giro del simbolo (20 nov 2026).
   user1 ha scelto due simboli: Geometria italiana (v2) e Linea viva, nelle pose Sguardo indietro e Tondo tagliato.
   Questo file sostituisce bird() di kit.js: tutte le vesti usano il simbolo scelto nella barra in alto.
   Geometria tratta dal file Figma «Robin · simbolo_v2» (pagina «Simboli principali»), viewBox 0 0 100 100. */

const SIMBOLI = { geo: 'Geometria italiana', lin: 'Linea viva' };
let SIMBOLO = 'geo';
try {
  const s = new URLSearchParams(location.search).get('s') || localStorage.getItem('robin-simbolo');
  if (SIMBOLI[s]) SIMBOLO = s;
} catch (e) {
  /* storage blocked: keep default */
}

// pose: a = Sguardo indietro, b = Tondo tagliato; c (Goccia) was dropped, so it falls back to Sguardo indietro
const SYM = {
  geo: {
    a: {
      sw: 3.2,
      legs: [
        [58, 68, 58, 77],
        [66, 68, 67, 77],
      ],
      perch: [42, 88, 78],
      tail: '46,47 13,66 48,58',
      body: [62, 51, 18],
      chest: 'M62 33 A18 18 0 0 1 62 69 Z',
      head: [62, 28, 11],
      wing: 'M62 51 L62 66 A15 15 0 0 1 47 51 Z',
      beak: '53,22 37,28 53,34',
      eye: [58, 27],
    },
    b: {
      sw: 3.2,
      legs: [
        [56, 69, 56, 77],
        [64, 69, 64, 77],
      ],
      perch: [40, 84, 78],
      tail: '46,43 10,56 46,57',
      body: [60, 50, 20],
      chest: 'M60 50 L80 50 A20 20 0 0 1 60 70 Z',
      wing: 'M60 50 L60 67 A17 17 0 0 1 43 50 Z',
      beak: '77,40 93,46 78,52',
      eye: [68, 41],
    },
  },
  lin: {
    a: {
      legs: [
        [58, 68, 58, 77],
        [66, 68, 67, 77],
      ],
      perch: [42, 88, 78],
      tail: '46,47 13,66 48,58',
      body: 'M54 36 C48 40 44 46 44 52 C44 62 52 69 62 69 C72 69 80 62 80 52 C80 42 76 32 71 26 L56 30 Z',
      head: [62, 30, 10.5],
      beak: '54,24 39,31 54,36',
      chest: 'M67 37 C76 40 80 46 80 52 C80 62 72 69 62 69 C68 61 70 48 67 37 Z',
      wing: 'M52 47 C54 57 60 61 69 59',
      eye: [58, 29],
    },
    b: {
      legs: [
        [56, 69, 56, 77],
        [64, 69, 64, 77],
      ],
      perch: [40, 84, 78],
      tail: '46,43 10,56 46,57',
      body: [60, 50, 20],
      beak: '77,40 92,45 78,51',
      chest: 'M60 70 A20 20 0 0 0 80 50 C73 50 68 54 66 60 C64 64 62 68 60 70 Z',
      wing: 'M49 47 A17 17 0 0 0 71 61',
      eye: [70, 42],
    },
  },
};

bird = function (style, size, o = {}) {
  const p = SYM[SIMBOLO][o.pose === 'b' || o.pose === undefined ? 'b' : 'a'],
    mono = o.mono;
  const ink = mono ? 'currentColor' : o.ink || 'var(--mk-ink)',
    acc = mono ? ink : o.acc || 'var(--mk-acc)',
    bg = o.bg || 'var(--mk-bg,var(--surface))';
  const ln = (d, c, w) =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const circle = (q, f, x = '') =>
    `<circle cx="${q[0]}" cy="${q[1]}" r="${q[2]}" fill="${f}" ${x}/>`;
  const base = (w) =>
    p.legs.map((l) => ln(`M${l[0]} ${l[1]} L${l[2]} ${l[3]}`, ink, w)).join('') +
    ln(`M${p.perch[0]} ${p.perch[2]} L${p.perch[1]} ${p.perch[2]}`, ink, w);
  let s;
  if (SIMBOLO === 'geo') {
    s =
      base(p.sw) +
      `<polygon points="${p.tail}" fill="${ink}"/>` +
      circle(p.body, ink) +
      `<path d="${p.chest}" fill="${acc}"/>` +
      (p.head ? circle(p.head, ink) : '') +
      `<path d="${p.wing}" fill="${bg}"/>` +
      `<polygon points="${p.beak}" fill="${acc}"/>` +
      circle([p.eye[0], p.eye[1], 4.4], bg) +
      circle([p.eye[0] + 0.6, p.eye[1], 2.1], ink);
  } else {
    // one outline around tail, body, head and beak: stroked copies under a filled copy
    const parts = [
      `<polygon points="${p.tail}" %/>`,
      typeof p.body === 'string'
        ? `<path d="${p.body}" %/>`
        : circle(p.body, '', '%').replace('fill="" ', ''),
      ...(p.head ? [circle(p.head, '', '%').replace('fill="" ', '')] : []),
      `<polygon points="${p.beak}" %/>`,
    ];
    s =
      parts
        .map((x) =>
          x.replace('%', `fill="${bg}" stroke="${ink}" stroke-width="8" stroke-linejoin="round"`),
        )
        .join('') +
      parts.map((x) => x.replace('%', `fill="${bg}"`)).join('') +
      (mono ? '' : `<path d="${p.chest}" fill="${acc}"/>`) +
      base(4) +
      ln(p.wing, ink, 4) +
      circle([p.eye[0], p.eye[1], 2.8], ink);
  }
  return `<svg class="bird" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Robin">${s}</svg>`;
};
for (const k of Object.keys(BIRDN)) BIRDN[k] = SIMBOLI[SIMBOLO];

// Accents rechecked for the new symbols (Figma «Stili grafici», 20 nov 2026): fondo at least 3:1, inchiostro at least 2:1 where the hue allows.
// [veste-variant, theme, accent on the page, accent in the nav bar]
const ACCENTI = [
  ['casa-d', 'light', '#2D4D90', '#2D4D90'],
  ['casa-d', 'dark', '#8DA8E2'],
  ['bollino-a', 'light', '#E0476A'],
  ['bollino-a', 'dark', '#FFD1D9'],
  ['bollino-b', 'light', '#DD6541'],
  ['bollino-b', 'dark', '#E54D1F'],
  ['bollino-c', 'light', '#9480FF'],
  ['bollino-d', 'light', '#E0476A', '#DE425E'],
  ['bollino-d', 'dark', '#FFD1D9', '#DE425E'],
  ['banca-a', 'light', '#E86140', '#C43917'],
  ['banca-a', 'dark', '#C43917', '#C43917'],
  ['banca-b', 'light', '#A88548'],
  ['banca-b', 'dark', '#C39F5A'],
  ['banca-d', 'light', '#AC8634', '#8D6E2B'],
  ['banca-d', 'dark', '#8D6E2B', '#8D6E2B'],
  ['svizzera-c', 'light', '#E8542C', '#E8542C'],
  ['svizzera-c', 'dark', '#E6491E', '#E8542C'],
  ['quaderno-b', 'light', '#B7432F'],
  ['quaderno-b', 'dark', '#B7432F'],
  ['terrazzo-a', 'light', '#BD715C'],
  ['terrazzo-a', 'dark', '#D89D8D'],
  ['terrazzo-b', 'light', '#C07763'],
  ['terrazzo-b', 'dark', '#D89D8D'],
];
document.head.insertAdjacentHTML(
  'beforeend',
  `<style id="simbolo-2">${ACCENTI.map(
    ([v, t, pg, nv]) =>
      `.vx.v-${v}[data-theme="${t}"] .bird { --mk-acc:${pg} !important }` +
      (nv ? `.vx.v-${v}[data-theme="${t}"] .nv .bird { --mk-acc:${nv} !important }` : ''),
  ).join('\n')}</style>`,
);

// symbol switch in the top bar; app.js rewrites only #vsel and #tsel, so this group survives re-renders
document.addEventListener('DOMContentLoaded', () => {
  const bar = document.querySelector('.bar'),
    g = document.createElement('div');
  g.className = 'g';
  g.id = 'ssel';
  g.setAttribute('aria-label', 'Simbolo');
  const draw = () => {
    g.innerHTML = Object.entries(SIMBOLI)
      .map(([k, n]) => `<button data-s="${k}" aria-pressed="${k === SIMBOLO}">${n}</button>`)
      .join('');
  };
  draw();
  bar.insertBefore(g, document.getElementById('tsel'));
  g.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]');
    if (!b) return;
    e.stopPropagation();
    SIMBOLO = b.dataset.s;
    try {
      localStorage.setItem('robin-simbolo', SIMBOLO);
    } catch (err) {
      /* not stored: fine */
    }
    for (const k of Object.keys(BIRDN)) BIRDN[k] = SIMBOLI[SIMBOLO];
    draw();
    render();
  });
  // note on top of every view: descriptions written for the first round still name the old birds
  const note = () => {
    const i = document.querySelector('#main .intro');
    if (i && !i.querySelector('.s2'))
      i.insertAdjacentHTML(
        'beforeend',
        `<p class="s2"><b>Secondo giro del simbolo.</b> In tutte le vesti il passero è ora ${SIMBOLI[SIMBOLO]} (si cambia in alto), nelle pose Tondo tagliato (marchio, barra, avvisi) e Sguardo indietro (attesa, stato vuoto). Gli accenti di quattordici varianti sono nuovi, perché con questi simboli il petto spariva nel fondo. Dove le descrizioni nominano un altro passero (penna, linoleum, stemma…) parlano del primo giro.</p>`,
      );
  };
  const r0 = render;
  render = function () {
    r0();
    note();
  };
  note();
});
