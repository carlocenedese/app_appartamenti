/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Robin · vesti grafiche: pagina. Stato dall'indirizzo: ?v=<veste|tutte>&t=light|dark&g=1 */
const Q = new URLSearchParams(location.search);
const state = {
  v: VESTI.some((x) => x.id === Q.get('v')) || Q.get('v') === 'tutte' ? Q.get('v') : VESTI[0].id,
  t: Q.get('t') === 'dark' ? 'dark' : 'light',
  g: Q.get('g') === '1',
};

const cssVars = (o) =>
  Object.entries(o)
    .map(([k, v]) => `--${k}:${v}`)
    .join(';');
const tokens = (V, x, t) =>
  t === 'dark'
    ? { ...V.light, ...(x.light || {}), ...V.dark, ...(x.dark || {}) }
    : { ...V.light, ...(x.light || {}) };
const conf = (V, x) => ({ ...V.c, ...(x.c || {}) });
function boards(V, x, t, parts) {
  const v = { c: conf(V, x) };
  return `<div class="vx v-${V.id} v-${V.id}-${x.id}" data-theme="${t}" style="${cssVars(tokens(V, x, t))}">${parts.map((p) => `<div class="fit">${p(v)}</div>`).join('')}</div>`;
}

// ---------- contrast audit (WCAG 2.x) ----------
function rgba(c) {
  c = c.trim();
  if (c[0] === '#') {
    const h = c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  const m = c.match(/[\d.]+/g).map(Number);
  return [m[0], m[1], m[2], m[3] ?? 1];
}
const over = (f, b) =>
  f[3] >= 1 ? f : [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
const lum = (c) =>
  [0, 1, 2]
    .map((i) => {
      const v = c[i] / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
function ratio(fg, bg, under) {
  const b = over(rgba(bg), rgba(under || '#fff')),
    f = over(rgba(fg), b),
    x = lum(f),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const PAIRS = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['muted', 'bg', 4.5],
  ['muted', 'surface', 4.5],
  ['on-primary', 'primary', 4.5],
  ['link', 'surface', 4.5],
  ['link', 'bg', 4.5],
  ['nav-text', 'nav-bg', 4.5],
  ['nav-muted', 'nav-bg', 4.5],
  ['nav-on-text', 'nav-on-bg', 4.5],
  ['ok', 'surface', 4.5],
  ['todo', 'surface', 4.5],
  ['late', 'surface', 4.5],
  ['ref', 'surface', 4.5],
  ['ok', 'bg', 4.5],
  ['todo', 'bg', 4.5],
  ['late', 'bg', 4.5],
  ['ref', 'bg', 4.5],
  ['ok', 'ok-bg', 4.5],
  ['todo', 'todo-bg', 4.5],
  ['late', 'late-bg', 4.5],
  ['ref', 'ref-bg', 4.5],
  ['ok-fill', 'surface', 3],
  ['todo-fill', 'surface', 3],
  ['late-fill', 'surface', 3],
  ['ref-fill', 'surface', 3],
];
function audit() {
  const fails = [];
  let n = 0;
  for (const V of VESTI)
    for (const x of V.v)
      for (const t of ['light', 'dark']) {
        const k = tokens(V, x, t);
        for (const [f, b, min] of PAIRS) {
          if (!k[f] || !k[b] || /var\(|mix\(/.test(k[f] + k[b])) continue;
          n++;
          const r = ratio(k[f], k[b], k.bg);
          if (r < min) fails.push(`${V.id}-${x.id} ${t} ${f}/${b} ${r.toFixed(2)}`);
        }
      }
  return { n, fails };
}

// ---------- page ----------
function fitAll() {
  document.querySelectorAll('.fit').forEach((f) => {
    if (f.closest('.th')) return;
    const k = Math.min(1, f.clientWidth / 1200),
      c = f.firstElementChild;
    c.style.zoom = k;
  });
}
function fill() {
  document.querySelectorAll('.vx').forEach((vx) => {
    const cs = getComputedStyle(vx),
      val = (n) => cs.getPropertyValue(n).trim(),
      fam = (n) => val(n).split(',')[0].replace(/["']/g, '').trim();
    vx.querySelectorAll('code[data-v]').forEach((c) => {
      c.textContent = val(c.dataset.v).toUpperCase();
    });
    vx.querySelectorAll('[data-fonts]').forEach((p) => {
      const a = fam('--f-title'),
        b = fam('--f-ui'),
        n = fam('--f-num');
      p.textContent = `Titoli: ${a} · Testo: ${b}` + (n && n !== b ? ` · Cifre: ${n}` : '');
    });
  });
}
function render() {
  const R = document.documentElement;
  R.dataset.t = state.t;
  document.body.classList.toggle('gray', state.g);
  document.getElementById('vcss').textContent = VESTI.map(
    (V) => (V.css || '') + V.v.map((x) => x.css || '').join('\n'),
  ).join('\n');
  document.getElementById('vsel').innerHTML =
    `<button data-v="tutte" aria-pressed="${state.v === 'tutte'}">Tutte</button>` +
    VESTI.map(
      (V) =>
        `<button data-v="${V.id}" class="${V.isNew ? 'new' : ''}" aria-pressed="${V.id === state.v}">${V.n}</button>`,
    ).join('');
  document.getElementById('tsel').innerHTML =
    [
      ['light', 'Chiaro'],
      ['dark', 'Scuro'],
    ]
      .map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === state.t}">${n}</button>`)
      .join('') +
    (state.v === 'tutte' ? `<button data-g="1" aria-pressed="${state.g}">In grigio</button>` : '');
  const M = document.getElementById('main');
  if (state.v === 'tutte') {
    const a = audit();
    M.innerHTML =
      `<div class="intro"><h1>Robin: sette vesti, ventiquattro varianti</h1>
      <p>Le cinque vesti che portiamo avanti, ognuna rifinita e in tre variazioni, più due stili nuovi. Ogni variazione cambia almeno un pezzo di struttura (navigazione, contenitori o blocco degli appartamenti), non solo colore e carattere. Qui sotto la sola Home, rimpicciolita, per confrontarle; un clic apre la veste con il Conguaglio e gli asset.</p>
      <p>«In grigio» serve a controllare che due varianti restino diverse anche senza colore.</p></div>` +
      VESTI.map(
        (V) =>
          `<h3 class="fam">${V.n}${V.isNew ? ' · nuovo' : ''}</h3><div class="grid-all">${V.v.map((x) => `<div class="go" role="link" tabindex="0" data-go="${V.id}" data-x="${V.id}-${x.id}"><div class="th">${boards(V, x, state.t, [home])}</div><b>${x.n}</b><span>${x.swap}</span></div>`).join('')}</div>`,
      ).join('') +
      `<div class="foot"><p>Controllo dei contrasti su tutte le varianti e i due temi: ${a.n} coppie verificate, ${a.fails.length} sotto soglia${a.fails.length ? ' (' + a.fails.join('; ') + ')' : ''}.</p></div>`;
  } else {
    const V = VESTI.find((x) => x.id === state.v);
    M.innerHTML =
      `<div class="intro"><h1>${V.n}</h1><p>${V.idea}</p>${V.changed ? `<p><b>${V.isNew ? 'Come è costruita' : 'Cosa ho cambiato rispetto alla scheda ' + V.src}</b></p><ul>${V.changed.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}</div>` +
      V.v
        .map(
          (
            x,
          ) => `<section class="var" id="${V.id}-${x.id}"><h2>${x.n}</h2><p>${x.d}</p><p class="sw"><b>Asset che cambiano:</b> ${x.swap}.${state.t === 'dark' ? ` Tema scuro: ${x.dark ? 'disegnato per questa variante' : 'quello della versione rifinita'}.` : ''}</p>
        ${boards(V, x, state.t, Q.get('p') === 'home' ? [home] : Q.get('p') === 'rest' ? [sheet, kit] : [home, sheet, kit])}</section>`,
        )
        .join('') +
      `<div class="foot"><p>Dati di esempio uguali in tutte le varianti; i nomi di persona sono inventati. Gli importi sono quelli del brief del secondo giro.</p>
        <p>Il cruscotto vero oggi dà conteggi per appartamento: i tre livelli (a posto, da fare, scaduto) e i loro colori non sono ancora decisi, quindi qui sono un'ipotesi di disegno. Il grafico del flusso di cassa è un esempio: il dato per mese va chiesto al back-end.</p>
        <p>Caratteri con licenza SIL OFL 1.1, incorporati nella pagina. Le forme dei segni di stato sono le stesse in tutte le vesti; cambia solo come sono disegnate.</p></div>`;
  }
  fill();
  fitAll();
  const a = audit();
  document.body.dataset.audit = `${a.n} coppie, ${a.fails.length} sotto soglia: ${a.fails.join(' | ')}`;
}
function go(g) {
  state.v = g.dataset.go;
  history.replaceState(null, '', `?v=${state.v}&t=${state.t}#${g.dataset.x}`);
  render();
  const el = document.getElementById(g.dataset.x);
  if (el) el.scrollIntoView();
}
document.addEventListener('keydown', (e) => {
  const g = e.target.closest && e.target.closest('.go');
  if (g && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    go(g);
  }
});
document.addEventListener('click', (e) => {
  const g = e.target.closest('.go');
  if (g) {
    go(g);
    return;
  }
  const b = e.target.closest('.bar button');
  if (!b) return;
  if (b.dataset.v) state.v = b.dataset.v;
  if (b.dataset.t) state.t = b.dataset.t;
  if (b.dataset.g) state.g = !state.g;
  history.replaceState(null, '', `?v=${state.v}&t=${state.t}${state.g ? '&g=1' : ''}`);
  render();
  window.scrollTo(0, 0);
});
window.addEventListener('resize', fitAll);
render();
if (document.fonts && document.fonts.ready)
  document.fonts.ready.then(() => {
    fill();
    fitAll();
  });
if (location.hash) {
  const el = document.getElementById(location.hash.slice(1));
  if (el) el.scrollIntoView();
}
