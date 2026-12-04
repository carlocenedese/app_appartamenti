/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Bollino discreto (scheda 16) */
VESTI.push({
  id: 'bollino',
  n: 'Bollino discreto',
  src: '16',
  idea: "Il calore di un'app di consumo: forme tonde, pulsanti «gommosi» con un piccolo spessore, colori vivaci ma accordati, carattere arrotondato. La mascotte è ridotta a un segno e non sta mai vicino ai soldi.",
  changed: [
    '<b>Il passero sostituisce Bollino</b> negli stessi quattro posti: marchio, attesa, stato vuoto, conferma. È viola come il marchio, con il petto rosa: nessun colore di stato.',
    '<b>Il giallo dei segni è più scuro</b> (da #FFC23D a #C98300): il triangolo giallo chiaro su bianco aveva contrasto 1,6 : 1, ora 3,1 : 1.',
    'Le forme degli stati sono quelle comuni a tutte le vesti. Il nome è Robin.',
    'La fascia colorata in testa alle tessere segue i tre livelli del cruscotto, che non sono ancora decisi: una variazione (Sorbetto) colora per appartamento e non per stato.',
  ],
  c: {
    nav: 'side',
    apt: 'band',
    ico: 'bold',
    mk: 'fill',
    lab: 'pill',
    posti: 'mark',
    bird: 'geo',
    btnArrow: true,
    acArrow: false,
    lead: 'none',
    chev: false,
  },
  light: {
    bg: '#FFF8EE',
    surface: '#FFFFFF',
    sunken: '#F4EFFF',
    rule: '#ECE4D6',
    'rule-strong': '#D9CDB8',
    depth: '#E6DCCB',
    text: '#2A2140',
    muted: '#625A78',
    primary: '#5B4BDB',
    'primary-press': '#4B3CC9',
    'primary-depth': '#3F31B0',
    'on-primary': '#FFFFFF',
    link: '#4B3CC9',
    focus: '#5B4BDB',
    'nav-bg': '#F4EFFF',
    'nav-text': '#2A2140',
    'nav-muted': '#625A78',
    'nav-on-bg': '#FFFFFF',
    'nav-on-text': '#2A2140',
    ok: '#085630',
    'ok-fill': '#1FA463',
    'ok-bg': '#DDF7E8',
    todo: '#734400',
    'todo-fill': '#C98300',
    'todo-bg': '#FFF1CC',
    late: '#8C1820',
    'late-fill': '#E5484D',
    'late-bg': '#FFE3E3',
    ref: '#173F8F',
    'ref-fill': '#2F6FDB',
    'ref-bg': '#E3EDFF',
    'mk-ink': '#5B4BDB',
    'mk-acc': '#FF8FA3',
    'f-ui': SANS('Nunito'),
    'f-title': SANS('Nunito'),
    'w-title': '900',
    'fs-h1': '34px',
    'ls-title': '-.01em',
    'w-h2': '900',
    'fs-h2': '21px',
    'w-h3': '900',
    'fs-h3': '24px',
    'w-row': '800',
    'w-btn': '800',
    'w-num': '900',
    'w-brand': '900',
    'fs-brand': '22px',
    'r-s': '12px',
    'r-m': '14px',
    'r-l': '24px',
    'r-btn': '999px',
    'toast-bg': '#2A2140',
    'toast-text': '#FFFFFF',
    'toast-link': '#C4BBFF',
  },
  dark: {
    bg: '#16121F',
    surface: '#221C2F',
    sunken: '#1C1728',
    rule: '#2E2740',
    'rule-strong': '#40385A',
    depth: '#0D0A14',
    text: '#F3EEFF',
    muted: '#B3AAC9',
    primary: '#9A8CFF',
    'primary-press': '#B0A5FF',
    'primary-depth': '#6A5AE0',
    'on-primary': '#16121F',
    link: '#C4BBFF',
    focus: '#C4BBFF',
    'nav-bg': '#1C1728',
    'nav-text': '#F3EEFF',
    'nav-muted': '#B3AAC9',
    'nav-on-bg': '#2C2547',
    'nav-on-text': '#F3EEFF',
    ok: '#7FE8B4',
    'ok-fill': '#3DD68C',
    'ok-bg': '#173527',
    todo: '#FFD978',
    'todo-fill': '#FFC94D',
    'todo-bg': '#3A2F14',
    late: '#FF9EA2',
    'late-fill': '#FF6B70',
    'late-bg': '#3D1C22',
    ref: '#A9C6FF',
    'ref-fill': '#6FA0FF',
    'ref-bg': '#1C2A47',
    'mk-ink': '#9A8CFF',
    'mk-acc': '#FF8FA3',
    'toast-bg': '#F3EEFF',
    'toast-text': '#16121F',
    'toast-link': '#4B3CC9',
  },
  css: `
.v-bollino { font-weight:600 }
.v-bollino .nv { padding:18px 12px } .v-bollino .nv a { border-radius:999px; font-weight:700; min-height:40px; padding:0 14px } .v-bollino .nv a.on { box-shadow:0 2px 0 var(--depth); font-weight:800 }
.v-bollino .tb .sel, .v-bollino .tb .srch { border:2px solid var(--rule); min-height:40px; font-weight:700 }
.v-bollino .btn.pri { box-shadow:0 5px 0 var(--primary-depth); min-height:48px; padding:0 24px; margin-bottom:5px } .v-bollino .btn.pri.is-press { transform:translateY(3px); box-shadow:0 2px 0 var(--primary-depth) }
.v-bollino .btn.sec { border:2px solid var(--rule); box-shadow:0 3px 0 var(--depth) } .v-bollino .btn.sec.is-press { transform:translateY(2px); box-shadow:0 1px 0 var(--depth) }
.v-bollino .a { background:var(--surface); border-radius:24px; border:2px solid var(--rule); box-shadow:0 4px 0 var(--depth); padding:16px 18px; overflow:hidden; grid-template-areas:"hd hd" "st st" "rg sa" "nx nx" }
.v-bollino .a::before { content:""; position:absolute; inset:0 0 auto 0; height:92px; background:var(--band) } .v-bollino .a > * { position:relative }
.v-bollino .a[data-st=ok] { --band:var(--ok-bg) } .v-bollino .a[data-st=todo] { --band:var(--todo-bg) } .v-bollino .a[data-st=late] { --band:var(--late-bg) }
.v-bollino .a .lb-pill { background:var(--surface); --knock:var(--surface) } .v-bollino .a .stt { margin-top:8px }
.v-bollino .a .sa { margin-top:30px; text-align:right } .v-bollino .a .rg { margin-top:30px; text-align:left } .v-bollino .a .dots { justify-content:flex-start }
.v-bollino .a .nx { display:block; border-top:2px dashed var(--rule); padding-top:10px }
.v-bollino .ls, .v-bollino .tw { border:2px solid var(--rule); box-shadow:0 4px 0 var(--depth); border-radius:24px } .v-bollino .tw { background:var(--surface); padding:6px 10px 10px } .v-bollino .tw tr:last-child td { border-bottom:0 }
.v-bollino .td .ac { border:2px solid var(--rule); border-radius:999px; padding:6px 14px; box-shadow:0 2px 0 var(--depth); color:var(--text); background:var(--surface) }
.v-bollino .td li > .mk { width:22px; height:22px }
.v-bollino .seg { border:2px solid var(--rule); background:var(--surface) } .v-bollino .seg .on { background:var(--sunken); box-shadow:none; color:var(--link) }
.v-bollino .t .tot td, .v-bollino .bl .tot { border-top:2px solid var(--rule) }`,
  v: [
    {
      id: 'a',
      n: 'Gommoso',
      swap: 'è la versione rifinita, di riferimento per le altre tre',
      d: 'La scheda 16 rimessa in ordine: barra laterale lavanda, tessere con la fascia colorata in testa, pulsanti e tessere con lo spessore sotto, carattere Nunito pesante. Il passero è pieno, viola, con il petto rosa.',
    },
    {
      id: 'b',
      n: 'Carta ritagliata',
      swap: 'navigazione a colonna stretta di sole icone, tessere come fogli con la linguetta dello stato, ombra morbida al posto dello spessore, righe separate da un tratteggio «da ritagliare», icone piene, caratteri Gabarito e Figtree, accento ottanio, passero in linoleum',
      d: "Stesso calore, altra materia: tutto sembra carta colorata ritagliata e appoggiata. Niente bordi né spessori, i fogli si staccano dal fondo con un'ombra corta. Lo stato di ogni appartamento è una linguetta che sporge dal foglio.",
      c: {
        ico: 'solid',
        mk: 'soft',
        lab: 'pill',
        bird: 'lino',
        birdNav: 34,
        btnArrow: false,
        icoTile: true,
      },
      light: {
        bg: '#F4EEE2',
        surface: '#FFFDF8',
        sunken: '#EAE2D2',
        rule: '#DDD3C0',
        depth: '#DDD3C0',
        text: '#1F2A2E',
        muted: '#566469',
        primary: '#14607A',
        'primary-press': '#0E4C61',
        'primary-depth': '#0E4C61',
        link: '#14607A',
        focus: '#14607A',
        'nav-bg': '#EAE2D2',
        'nav-text': '#1F2A2E',
        'nav-muted': '#566469',
        'nav-on-bg': '#FFFDF8',
        'nav-on-text': '#14607A',
        'mk-ink': '#14607A',
        'mk-acc': '#F2A58E',
        'f-ui': SANS('Figtree'),
        'f-title': SANS('Gabarito'),
        'w-title': '800',
        'w-h2': '700',
        'w-h3': '700',
        'w-row': '650',
        'w-btn': '650',
        'w-num': '700',
        'f-brand': SANS('Gabarito'),
        'w-brand': '800',
        'nav-w': '92px',
        'r-l': '18px',
        'toast-bg': '#1F2A2E',
        'toast-link': '#9AD6E6',
        shadow: '0 1px 0 rgba(60,45,20,.06),0 12px 22px -14px rgba(60,45,20,.45)',
      },
      dark: {
        bg: '#141A1D',
        surface: '#1E2629',
        sunken: '#172023',
        rule: '#2E3A3E',
        depth: '#2E3A3E',
        text: '#EEF3F2',
        muted: '#A7B4B6',
        primary: '#7CC7DB',
        'on-primary': '#0B1518',
        'primary-press': '#9AD6E6',
        link: '#8FD3E4',
        focus: '#8FD3E4',
        'nav-bg': '#172023',
        'nav-text': '#EEF3F2',
        'nav-muted': '#A7B4B6',
        'nav-on-bg': '#263236',
        'nav-on-text': '#8FD3E4',
        'mk-ink': '#7CC7DB',
        'mk-acc': '#F2A58E',
        'toast-bg': '#EEF3F2',
        'toast-text': '#141A1D',
        'toast-link': '#14607A',
        shadow: '0 0 0 1px rgba(255,255,255,.06)',
      },
      css: `
.v-bollino-b { font-weight:500 }
.v-bollino-b .nv { padding:16px 8px; align-items:stretch } .v-bollino-b .nv .br { flex-direction:column; padding:0 0 14px; font-size:13px; gap:4px } .v-bollino-b .nv .sec { display:none }
.v-bollino-b .nv a { flex-direction:column; gap:3px; min-height:58px; padding:8px 2px; border-radius:16px; font-size:10.5px; font-weight:650; white-space:normal; text-align:center; line-height:1.15; justify-content:center; box-shadow:none }
.v-bollino-b .nv a.on { box-shadow:var(--shadow) } .v-bollino-b .nv .ct { position:absolute; margin:-6px 0 0 34px } .v-bollino-b .nv a { position:relative }
.v-bollino-b .tb .sel, .v-bollino-b .tb .srch { border:0; box-shadow:var(--shadow); font-weight:600 }
.v-bollino-b .btn.pri { box-shadow:0 10px 18px -10px var(--primary); margin:0 } .v-bollino-b .btn.pri.is-press { transform:scale(.98); box-shadow:none } .v-bollino-b .btn.sec { border:0; box-shadow:var(--shadow) }
.v-bollino-b .ap { margin-top:14px }
.v-bollino-b .a { border:0; box-shadow:var(--shadow); border-radius:6px 22px 22px 22px; overflow:visible; padding:26px 18px 16px; grid-template-areas:"hd hd" "sa rg" "nx nx" } .v-bollino-b .a::before { display:none }
.v-bollino-b .a .stt { position:absolute; top:-15px; left:14px; margin:0 } .v-bollino-b .a .stt .lb { box-shadow:var(--shadow); padding:6px 12px 6px 9px; border-radius:10px 10px 10px 2px; background:var(--cb); --knock:var(--cb) }
.v-bollino-b .a .sa { margin-top:12px; text-align:left } .v-bollino-b .a .rg { margin-top:12px; text-align:right } .v-bollino-b .a .dots { justify-content:flex-end } .v-bollino-b .a .nx { border-top:1.5px dashed var(--rule-strong,var(--rule)) }
.v-bollino-b .ls, .v-bollino-b .tw { border:0; box-shadow:var(--shadow); border-radius:18px } .v-bollino-b .ls li, .v-bollino-b .t td { border-color:transparent; background-image:linear-gradient(90deg,var(--rule) 60%,transparent 0); background-size:10px 1.5px; background-repeat:repeat-x; background-position:0 0 }
.v-bollino-b .ls li:first-child { background-image:none } .v-bollino-b .t td { background-position:0 100% } .v-bollino-b .t tr:last-child td, .v-bollino-b .t tr:nth-last-child(2) td { background-image:none }
.v-bollino-b .td .ac { border:0; box-shadow:none; background:var(--sunken); color:var(--link) } .v-bollino-b .seg { border:0; background:var(--sunken) } .v-bollino-b .seg .on { background:var(--surface); color:var(--text) }
.v-bollino-b .cat { --cat-bg:color-mix(in srgb,var(--primary) 14%,var(--surface)); --cat-ink:var(--primary); --r-cat:10px 10px 10px 2px }`,
    },
    {
      id: 'c',
      n: 'Sorbetto',
      swap: 'il colore dice quale appartamento, non quale stato; navigazione senza fondo, a pillole; pulsante prugna piatto; elenchi senza riquadro; icone con campitura; etichette con il testo in inchiostro',
      d: 'Ogni appartamento ha il suo colore pastello (acqua, glicine, sabbia), che lo accompagna ovunque. Lo stato si legge solo dal segno e dalla frase: così la pagina non diventa un semaforo, e funziona anche se i livelli del cruscotto non sono ancora decisi.',
      c: {
        ico: 'duo',
        mk: 'fill',
        lab: 'ink',
        aptLab: 'ink',
        posti: 'mark',
        bird: 'pennarello',
        btnArrow: false,
      },
      light: {
        bg: '#FFFFFF',
        sunken: '#F4F1FA',
        rule: '#E9E4F2',
        depth: '#E9E4F2',
        primary: '#2A2140',
        'primary-press': '#17102B',
        'primary-depth': '#17102B',
        link: '#4B3CC9',
        focus: '#4B3CC9',
        'nav-bg': '#FFFFFF',
        'nav-on-bg': '#EFEBFF',
        'nav-on-text': '#4B3CC9',
        'mk-ink': '#2A2140',
        'mk-acc': '#B7A9FF',
        'w-title': '800',
        'w-h2': '800',
        'w-h3': '800',
        'w-num': '800',
        'w-row': '700',
        id1: '#DDF1F4',
        id2: '#ECE6FF',
        id3: '#F3EBDD',
      },
      dark: {
        primary: '#F3EEFF',
        'on-primary': '#16121F',
        'primary-press': '#D9D0F5',
        'primary-depth': '#D9D0F5',
        'nav-bg': '#16121F',
        'nav-on-bg': '#2C2547',
        'nav-on-text': '#C4BBFF',
        'mk-ink': '#F3EEFF',
        'mk-acc': '#9A8CFF',
        id1: '#16323A',
        id2: '#2A2350',
        id3: '#3A3324',
      },
      css: `
.v-bollino-c .nv a.on { box-shadow:none } .v-bollino-c .tb .sel, .v-bollino-c .tb .srch { border-width:1.5px }
.v-bollino-c .btn.pri { box-shadow:none; margin:0; min-height:46px } .v-bollino-c .btn.pri.is-press { transform:scale(.98) } .v-bollino-c .btn.sec { box-shadow:none; border:1.5px solid var(--text) }
.v-bollino-c .a { border:0; box-shadow:none; border-radius:28px; padding:20px; background:var(--id1); grid-template-areas:"hd hd" "sa sa" "st st" "rg rg" } .v-bollino-c .a::before { display:none }
.v-bollino-c .a:nth-child(2) { background:var(--id2) } .v-bollino-c .a:nth-child(3) { background:var(--id3) }
.v-bollino-c .a { --knock:var(--id1) } .v-bollino-c .a:nth-child(2) { --knock:var(--id2) } .v-bollino-c .a:nth-child(3) { --knock:var(--id3) }
.v-bollino-c .a .sa { margin-top:18px; text-align:left } .v-bollino-c .a .sa .v { font-size:34px } .v-bollino-c .a .stt { margin-top:14px }
.v-bollino-c .a .rg { margin-top:12px; text-align:left; display:flex; justify-content:space-between; align-items:center; border-top:1.5px solid color-mix(in srgb,var(--text) 14%,transparent); padding-top:12px } .v-bollino-c .a .dots { margin:0 } .v-bollino-c .a .nx { display:none }
.v-bollino-c .a .k, .v-bollino-c .a .po { color:color-mix(in srgb,var(--text) 78%,transparent) }
.v-bollino-c .ls { border:0; box-shadow:none; border-radius:0; background:none; padding:0; border-top:2px solid var(--text) } .v-bollino-c .tw { border:0; box-shadow:none; padding:0; border-radius:0; background:none }
.v-bollino-c .td .ac { border:0; box-shadow:none; background:var(--sunken); color:var(--link) } .v-bollino-c .seg { border:0; background:var(--sunken) } .v-bollino-c .seg .on { background:var(--surface) }
.v-bollino-c .t th { border-bottom:2px solid var(--text) } .v-bollino-c .t .tot td, .v-bollino-c .bl .tot { border-top:2px solid var(--text) }`,
    },
    {
      id: 'd',
      n: 'Prugna',
      swap: 'barra laterale scura color prugna, i tre appartamenti in un solo pannello diviso da tratteggi, nessuna fascia colorata, segni di stato a contorno, testo in Figtree con titoli e cifre in Nunito',
      d: 'La versione calma, per chi la apre ogni giorno: una sola famiglia di viola dal fondo alla barra, gli stati come piccoli segni a contorno, lo spessore «gommoso» solo dove si preme. Più adulta, meno caramella.',
      c: { mk: 'line', lab: 'plain', aptLab: 'plain', posti: 'ink', bird: 'geo', ico: 'round' },
      light: {
        bg: '#FAF8FF',
        sunken: '#F1EDFB',
        rule: '#E5DFF3',
        depth: '#DAD2EE',
        'nav-bg': '#2A2140',
        'nav-text': '#EDE8FF',
        'nav-muted': '#A99FCB',
        'nav-on-bg': '#40335F',
        'nav-on-text': '#FFFFFF',
        'nav-ct-bg': '#B7A9FF',
        'nav-ct-text': '#2A2140',
        'f-ui': SANS('Figtree'),
        'f-title': SANS('Nunito'),
        'f-num': SANS('Nunito'),
        'f-h2': SANS('Nunito'),
        'f-h3': SANS('Nunito'),
        'f-brand': SANS('Nunito'),
        'w-row': '650',
        'w-btn': '700',
      },
      dark: {
        'nav-bg': '#100D18',
        'nav-on-bg': '#2C2547',
        'nav-ct-bg': '#9A8CFF',
        'nav-ct-text': '#16121F',
      },
      css: `
.v-bollino-d { font-weight:500 } .v-bollino-d .nv .br { --mk-ink:#B7A9FF; --mk-acc:#FF8FA3 } .v-bollino-d .nv a.on { box-shadow:none } .v-bollino-d .nv a { font-weight:600 }
.v-bollino-d .ap { gap:0; background:var(--surface); border:2px solid var(--rule); border-radius:24px; box-shadow:0 4px 0 var(--depth) }
.v-bollino-d .a { background:none; border:0; box-shadow:none; border-radius:0; padding:18px 20px; grid-template-areas:"hd hd" "sa sa" "st st" "rg rg" } .v-bollino-d .a::before { display:none }
.v-bollino-d .a + .a { border-left:2px dashed var(--rule) }
.v-bollino-d .a .sa { margin-top:14px; text-align:left } .v-bollino-d .a .sa .v { font-size:30px } .v-bollino-d .a .stt { margin-top:10px }
.v-bollino-d .a .rg { margin-top:14px; text-align:left; display:flex; justify-content:space-between; align-items:center } .v-bollino-d .a .dots { margin:0 } .v-bollino-d .a .nx { display:none }`,
    },
  ],
});
