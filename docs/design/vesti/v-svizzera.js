/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Scuola svizzera (scheda 02) */
VESTI.push({
  id: 'svizzera',
  n: 'Scuola svizzera',
  src: '02',
  idea: 'Una pagina bianca su una griglia rigorosa: i numeri grandi sono i protagonisti, i filetti sostituiscono i riquadri, un solo carattere grottesco, nessun angolo arrotondato, nessuna ombra.',
  changed: [
    '<b>Il pulsante principale è nero, non più rosso</b>: il rosso resta solo a ciò che è scaduto. Era il difetto segnalato dal concilio.',
    "<b>Il tema scuro esiste</b>: la scheda 02 non l'aveva. Non è l'inverso del chiaro: il pulsante diventa bianco pieno, i filetti restano sottili.",
    "Importi e giorno corretti: la scheda mostrava saldi diversi dal brief e «martedì» per l'11 novembre 2026, che è mercoledì.",
    "Il verde e l'ocra del testo di stato sono più scuri (7 : 1). Il passero è geometrico e solo nero. Il nome è Robin.",
  ],
  c: {
    nav: 'side',
    apt: 'column',
    ico: 'square',
    navIco: false,
    mk: 'fill',
    lab: 'ink',
    rowLead: 'mark',
    rowLab: false,
    posti: 'sq',
    bird: 'geo',
    btnArrow: true,
    lead: 'none',
    chev: false,
    acArrow: false,
    aptHead: '<b>Appartamenti</b><span>Annualità in corso · saldo del conto dedicato</span>',
  },
  light: {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    sunken: '#F3F3F1',
    rule: '#DADAD6',
    'rule-strong': '#0A0A0A',
    text: '#0A0A0A',
    muted: '#5C5C5C',
    primary: '#0A0A0A',
    'primary-press': '#333333',
    'on-primary': '#FFFFFF',
    link: '#0A0A0A',
    focus: '#1F4E9C',
    'nav-bg': '#FFFFFF',
    'nav-text': '#0A0A0A',
    'nav-muted': '#5C5C5C',
    'nav-on-bg': '#FFFFFF',
    'nav-on-text': '#0A0A0A',
    'nav-ct-bg': 'transparent',
    'nav-ct-text': '#0A0A0A',
    ok: '#00602F',
    'ok-fill': '#007A3D',
    'ok-bg': '#E3F2EA',
    todo: '#6B4A00',
    'todo-fill': '#B57F00',
    'todo-bg': '#FBF1D6',
    late: '#B00020',
    'late-fill': '#D40511',
    'late-bg': '#FBE4E7',
    ref: '#1F4E9C',
    'ref-fill': '#1F4E9C',
    'ref-bg': '#E5ECF7',
    'mk-ink': '#0A0A0A',
    'mk-acc': '#0A0A0A',
    'f-ui': SANS('Inter'),
    'f-title': SANS('Inter'),
    'w-title': '700',
    'fs-h1': '54px',
    'ls-title': '-.038em',
    'fs-saldo': '44px',
    'w-num': '700',
    'ls-num': '-.035em',
    'w-h3': '700',
    'fs-h3': '28px',
    'ls-h3': '-.03em',
    'w-h2': '700',
    'fs-h2': '13px',
    'ls-h2': '0',
    'r-s': '0',
    'r-m': '0',
    'r-l': '0',
    'r-btn': '0',
    'r-seg': '0',
    'seg-shadow': 'none',
  },
  dark: {
    bg: '#0B0B0B',
    surface: '#0B0B0B',
    sunken: '#171717',
    rule: '#2F2F2F',
    'rule-strong': '#F2F2F0',
    text: '#F2F2F0',
    muted: '#A6A6A2',
    primary: '#F2F2F0',
    'primary-press': '#CFCFCB',
    'on-primary': '#0B0B0B',
    link: '#F2F2F0',
    focus: '#7FA6E6',
    'nav-bg': '#0B0B0B',
    'nav-text': '#F2F2F0',
    'nav-muted': '#A6A6A2',
    'nav-on-bg': '#0B0B0B',
    'nav-on-text': '#F2F2F0',
    'nav-ct-text': '#F2F2F0',
    ok: '#4FC48C',
    'ok-fill': '#4FC48C',
    'ok-bg': '#10291C',
    todo: '#E8B940',
    'todo-fill': '#E8B940',
    'todo-bg': '#2E2610',
    late: '#FF6F66',
    'late-fill': '#FF6F66',
    'late-bg': '#331414',
    ref: '#7FA6E6',
    'ref-fill': '#7FA6E6',
    'ref-bg': '#14213A',
    'mk-ink': '#F2F2F0',
    'mk-acc': '#F2F2F0',
  },
  css: `
.v-svizzera .bd, .v-svizzera .kit { border-radius:0 }
.v-svizzera .nv { border-right:1px solid var(--rule); padding:22px 22px } .v-svizzera .nv .br { padding:0 0 22px; font-weight:700; font-size:20px; letter-spacing:-.03em }
.v-svizzera .nv a { padding:0; min-height:30px; border-radius:0; position:relative } .v-svizzera .nv a.on { font-weight:700 } .v-svizzera .nv a.on::before { content:""; position:absolute; left:-22px; top:5px; bottom:5px; width:3px; background:var(--text) }
.v-svizzera .nv .sec { padding:18px 0 6px } .v-svizzera .nv .ct { min-width:0; padding:0; font-size:14px }
.v-svizzera .mn { padding:20px 40px 36px; gap:24px }
.v-svizzera .tb .sel { border:0; padding:0; background:none; font-weight:600; margin-right:10px } .v-svizzera .tb .srch { border:0; border-bottom:1px solid var(--text); border-radius:0; background:none; padding:0 }
.v-svizzera .tb kbd { background:none; border:1px solid var(--rule); border-radius:0 } .v-svizzera .tb .us i { display:none }
.v-svizzera .btn.pri { min-height:56px; min-width:230px; justify-content:space-between; font-size:17px; padding:0 20px } .v-svizzera .btn.sec { border-color:var(--text) }
.v-svizzera .ap { column-gap:24px; row-gap:0 }
.v-svizzera .aph { grid-column:1 / -1; display:flex; justify-content:space-between; border-top:2px solid var(--text); padding:9px 0 16px; font-size:13px; color:var(--muted) } .v-svizzera .aph b { color:var(--text); font-weight:700 }
.v-svizzera .a { grid-template-columns:1fr auto; grid-template-areas:"hd hd" "st st" "sa sa" "rg rg" "nx nx" }
.v-svizzera .a .po { display:none } .v-svizzera .a .stt { margin-top:8px } .v-svizzera .a .lb { font-size:14.5px }
.v-svizzera .a .sa { margin-top:18px; display:flex; flex-direction:column-reverse } .v-svizzera .a .sa .v { margin:0 0 2px; line-height:1 }
.v-svizzera .a .rg { margin-top:16px; border-top:1px solid var(--rule); border-bottom:1px solid var(--rule); padding:10px 0; display:flex; justify-content:space-between; align-items:center; text-align:left } .v-svizzera .a .rg .k { color:var(--text); font-size:14px } .v-svizzera .a .dots { margin:0; gap:3px }
.v-svizzera .a .nx { display:block; margin-top:10px }
.v-svizzera .sx { border-top:2px solid var(--text); padding-top:6px } .v-svizzera .shd { margin-bottom:2px }
.v-svizzera .ls { background:none; padding:0; border-radius:0 } .v-svizzera .ls li { padding:11px 0 } .v-svizzera .ls li:first-child { border-top:1px solid var(--rule) } .v-svizzera .ls li b { font-size:15px }
.v-svizzera .ac { font-weight:700; font-size:14px } .v-svizzera .seg { background:none; padding:0; gap:14px } .v-svizzera .seg span { padding:2px 0; border-radius:0 } .v-svizzera .seg .on { background:none; box-shadow:0 2px 0 var(--text) }
.v-svizzera .av { display:none } .v-svizzera .op .ls li { grid-template-columns:minmax(0,1fr) } .v-svizzera .cat { display:none } .v-svizzera .bl li { grid-template-columns:minmax(0,1fr) auto } .v-svizzera .bl li > span:first-child { display:none }
.v-svizzera .t th { border-bottom:2px solid var(--text) } .v-svizzera .toast { border-radius:0 }`,
  v: [
    {
      id: 'a',
      n: 'Griglia',
      swap: 'è la versione rifinita, di riferimento per le altre tre',
      d: 'La scheda 02 rimessa in ordine: tre colonne aperte da un filetto nero, il saldo a 44 px, i posti in regola come quadratini, la navigazione solo di parole, un rettangolo nero con la freccia come unico pulsante pieno.',
    },
    {
      id: 'b',
      n: 'Manifesto',
      swap: 'carattere Archivo stretto e nero al posto di Inter, navigazione in alto come riga di parole in maiuscolo, lo stato di ogni appartamento come grande forma piena, il pulsante è una fascia blu oltremare larga quanto la pagina, righe più grandi',
      d: 'La Home come un manifesto: il saluto e i saldi in un grottesco stretto e nerissimo, e lo stato di ogni appartamento disegnato grande (cerchio, triangolo, quadrato) prima ancora della parola. Un solo colore pieno: la fascia blu che dice cosa fare adesso.',
      c: { nav: 'top', lead: 'shape', bird: 'geo', aptHead: '' },
      light: {
        primary: '#1A3FD0',
        'primary-press': '#12309F',
        link: '#0A0A0A',
        focus: '#1A3FD0',
        'mk-acc': '#1A3FD0',
        'f-ui': SANS('Archivo'),
        'f-title': SANS('Archivo'),
        'f-num': SANS('Archivo'),
        'w-title': '800',
        'fs-h1': '96px',
        'ls-title': '-.02em',
        'fs-saldo': '74px',
        'w-num': '800',
        'ls-num': '-.01em',
        'w-h3': '800',
        'fs-h3': '30px',
        'ls-h3': '0',
        'fs-h2': '14px',
      },
      dark: {
        primary: '#8FA6FF',
        'primary-press': '#A9BBFF',
        'on-primary': '#0B0B0B',
        focus: '#8FA6FF',
        'mk-acc': '#8FA6FF',
      },
      css: `
.v-svizzera-b .hl h1, .v-svizzera-b .a h3, .v-svizzera-b .a .sa .v, .v-svizzera-b .k-type .t1, .v-svizzera-b .k-type .t2 { font-stretch:66% } .v-svizzera-b .hl h1 { line-height:.92 } .v-svizzera-b .a h3 { text-transform:uppercase }
.v-svizzera-b .nv { border:0; border-bottom:2px solid var(--text); padding:14px 40px; gap:22px } .v-svizzera-b .nv .br { padding:0 18px 0 0; text-transform:uppercase; letter-spacing:.02em; font-weight:800 }
.v-svizzera-b .nv a { font-size:12.5px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; padding:0 } .v-svizzera-b .nv a.on::before { left:0; right:0; top:auto; bottom:-16px; width:auto; height:4px }
.v-svizzera-b .hl { display:grid; grid-template-columns:1fr; gap:18px; align-items:start } .v-svizzera-b .hl .cta { align-items:stretch; flex-direction:column-reverse }
.v-svizzera-b .btn.pri { width:100%; min-height:64px; font-size:21px; text-transform:uppercase; letter-spacing:.03em; font-weight:700 } .v-svizzera-b .sh2 .hl h1 { font-size:64px }
.v-svizzera-b .ap { column-gap:32px } .v-svizzera-b .a { border-top:2px solid var(--text); padding-top:16px } .v-svizzera-b .a .hd { gap:14px } .v-svizzera-b .a .sa { margin-top:8px }
.v-svizzera-b .ls li b { font-size:17px; font-weight:700 } .v-svizzera-b .ls li > .mk { width:22px; height:22px } .v-svizzera-b .ac { text-transform:uppercase; letter-spacing:.06em; font-size:12.5px }
.v-svizzera-b .t th { text-transform:uppercase; letter-spacing:.08em; font-size:11px } .v-svizzera-b .tabs span { text-transform:uppercase; letter-spacing:.08em; font-size:12px }`,
    },
    {
      id: 'c',
      n: 'Segnaletica',
      swap: 'barra laterale blu segnale con pittogrammi pieni in riquadri bianchi, ogni appartamento come una targa con la testata blu, frecce su ogni azione, carattere Archivo, fondo grigio cemento, angoli appena smussati, passero a sigillo',
      d: 'La scuola svizzera fuori dalla pagina, sui cartelli: targhe blu con scritte bianche, pittogrammi pieni, una freccia per ogni cosa che porta altrove. Si legge da lontano e non chiede di essere interpretata.',
      c: {
        ico: 'solid',
        navIco: true,
        navFam: 'solid',
        mk: 'fill',
        lab: 'ink',
        bird: 'sigillo',
        acArrow: true,
        acIcon: 'arrow',
        aptHead: '',
        icoTile: true,
        rowLead: 'mark',
        lead: 'icon',
        leadFam: 'solid',
      },
      light: {
        bg: '#EEF0F2',
        surface: '#FFFFFF',
        sunken: '#E3E6EA',
        rule: '#D5D9DF',
        primary: '#14387F',
        'primary-press': '#0D2A63',
        link: '#14387F',
        focus: '#14387F',
        'nav-bg': '#14387F',
        'nav-text': '#FFFFFF',
        'nav-muted': '#B9C8E8',
        'nav-on-bg': '#FFFFFF',
        'nav-on-text': '#14387F',
        'nav-ct-bg': '#FFFFFF',
        'nav-ct-text': '#14387F',
        'mk-ink': '#14387F',
        'mk-acc': '#FFFFFF',
        'f-ui': SANS('Archivo'),
        'f-title': SANS('Archivo'),
        'f-num': SANS('Archivo'),
        'fs-h1': '44px',
        'ls-title': '-.02em',
        'fs-saldo': '36px',
        'ls-num': '-.015em',
        'fs-h3': '24px',
        'ls-h3': '-.01em',
        'r-s': '4px',
        'r-m': '6px',
        'r-l': '8px',
        'r-btn': '6px',
        'r-seg': '6px',
        'r-cat': '6px',
      },
      dark: {
        bg: '#0C1220',
        surface: '#141C2E',
        sunken: '#1A2438',
        rule: '#263352',
        'rule-strong': '#3A4A70',
        text: '#EEF2FA',
        muted: '#A3AEC4',
        primary: '#9DB8FF',
        'on-primary': '#0C1220',
        'primary-press': '#B7CAFF',
        link: '#A9C0FF',
        focus: '#A9C0FF',
        'nav-bg': '#0A1E4A',
        'nav-text': '#FFFFFF',
        'nav-muted': '#9FB3E0',
        'nav-on-bg': '#FFFFFF',
        'nav-on-text': '#0A1E4A',
        'nav-ct-bg': '#FFFFFF',
        'nav-ct-text': '#0A1E4A',
        'mk-ink': '#9DB8FF',
        'mk-acc': '#0C1220',
        plate: '#1C3A8A',
      },
      css: `
.v-svizzera-c .bd, .v-svizzera-c .kit { border-radius:8px } .v-svizzera-c .nv { border:0; padding:18px 14px } .v-svizzera-c .nv .br { --mk-ink:#FFFFFF; --mk-acc:#14387F; padding:0 6px 20px; letter-spacing:-.01em }
.v-svizzera-c .nv a { padding:0 8px; min-height:42px; border-radius:6px; gap:12px; font-weight:600 } .v-svizzera-c .nv a.on::before { display:none }
.v-svizzera-c .nv .ni { width:28px; height:28px; border-radius:5px; background:#FFFFFF; color:#14387F; --ico-bg:#FFFFFF } .v-svizzera-c .nv a.on .ni { background:#14387F; color:#FFFFFF; --ico-bg:#14387F }
.v-svizzera-c .nv .sec { padding:16px 8px 6px } .v-svizzera-c .nv .ct { padding:0 6px; min-width:22px; font-size:12px }
.v-svizzera-c .tb .srch { border-bottom:0; background:var(--surface); padding:0 12px; border-radius:6px } .v-svizzera-c .tb kbd { border-radius:4px }
.v-svizzera-c .btn.pri { min-height:52px; min-width:0; gap:18px }
.v-svizzera-c .ap { column-gap:16px } .v-svizzera-c .a { background:var(--surface); border-radius:8px; overflow:hidden; padding:0 16px 14px; grid-template-areas:"hd hd" "sa sa" "st st" "rg rg" }
.v-svizzera-c .a .hd { background:var(--plate,var(--primary)); color:#FFFFFF; margin:0 -16px; padding:12px 16px } .v-svizzera-c .a .ld { background:#FFFFFF; color:#14387F; --ico-bg:#FFFFFF; border-radius:5px; width:30px; height:30px }
.v-svizzera-c .a .po { display:flex; color:#FFFFFF; opacity:.85 } .v-svizzera-c .a .sa { margin-top:14px } .v-svizzera-c .a .stt { margin-top:10px } .v-svizzera-c .a .rg { border-bottom:0; padding-bottom:0 } .v-svizzera-c .a .nx { display:none }
.v-svizzera-c .sx { border-top:0; padding-top:0 } .v-svizzera-c .sx h2 { font-size:17px } .v-svizzera-c .shd { margin-bottom:10px }
.v-svizzera-c .ls { background:var(--surface); padding:0 14px; border-radius:8px } .v-svizzera-c .ls li:first-child { border-top:0 } .v-svizzera-c .seg { background:var(--sunken); padding:3px; gap:2px } .v-svizzera-c .seg span { padding:5px 12px; border-radius:4px } .v-svizzera-c .seg .on { background:var(--surface); box-shadow:none }
.v-svizzera-c .cat { display:grid; --cat-bg:var(--primary); --cat-ink:#FFFFFF } .v-svizzera-c[data-theme=dark] .cat { --cat-ink:#0C1220 } .v-svizzera-c .bl li { grid-template-columns:auto minmax(0,1fr) auto } .v-svizzera-c .bl li > span:first-child { display:grid }
.v-svizzera-c .tw { background:var(--surface); border-radius:8px; padding:4px 8px 8px } .v-svizzera-c .toast { border-radius:6px }`,
    },
    {
      id: 'd',
      n: 'Due inchiostri',
      swap: 'nero più un solo colore di stampa, il blu-viola: gli stati sono solo forme nere, senza verde, ocra e rosso; appartamenti in fasce orizzontali al posto delle colonne; i posti in regola come una torta piena o intaccata; icone con la campitura fuori registro; titoli di sezione evidenziati; passero in Linea aperta',
      d: "La pagina come un foglio stampato a due colori: nero per tutto, un blu-viola per l'azione e per i pieni, leggermente fuori registro come nelle stampe vere. È la versione più radicale della regola «lo stato si legge dalla forma»: qui il colore non lo dice affatto.",
      c: {
        ico: 'over',
        navIco: true,
        mk: 'line',
        lab: 'ink',
        posti: 'pie',
        bird: 'aperta',
        aptHead: '',
        apt: 'band',
      },
      light: {
        spot: '#4A3FFF',
        primary: '#3F35E8',
        'primary-press': '#2F27B8',
        link: '#0A0A0A',
        focus: '#3F35E8',
        'mk-acc': '#4A3FFF',
        ok: '#0A0A0A',
        'ok-fill': '#0A0A0A',
        'ok-bg': '#F3F3F1',
        todo: '#0A0A0A',
        'todo-fill': '#0A0A0A',
        'todo-bg': '#F3F3F1',
        late: '#0A0A0A',
        'late-fill': '#0A0A0A',
        'late-bg': '#F3F3F1',
        ref: '#0A0A0A',
        'ref-fill': '#0A0A0A',
        'ref-bg': '#F3F3F1',
        'fs-saldo': '40px',
      },
      dark: {
        spot: '#7A72FF',
        primary: '#8D86FF',
        'primary-press': '#A6A0FF',
        'on-primary': '#0B0B0B',
        focus: '#8D86FF',
        'mk-acc': '#7A72FF',
        ok: '#F2F2F0',
        'ok-fill': '#F2F2F0',
        'ok-bg': '#171717',
        todo: '#F2F2F0',
        'todo-fill': '#F2F2F0',
        'todo-bg': '#171717',
        late: '#F2F2F0',
        'late-fill': '#F2F2F0',
        'late-bg': '#171717',
        ref: '#F2F2F0',
        'ref-fill': '#F2F2F0',
        'ref-bg': '#171717',
      },
      css: `
.v-svizzera-d .neg { color:var(--text) } .v-svizzera-d .nv a { gap:10px }
.v-svizzera-d .ap { grid-template-columns:1fr; border-top:2px solid var(--text) }
.v-svizzera-d .a { grid-template-columns:1.1fr 1.3fr 1.1fr 1.2fr; grid-template-areas:"hd st rg sa"; align-items:center; column-gap:16px; border-bottom:1px solid var(--rule); padding:14px 0 }
.v-svizzera-d .a .stt, .v-svizzera-d .a .sa { margin:0 } .v-svizzera-d .a .sa { align-items:flex-end } .v-svizzera-d .a .sa .k { display:none }
.v-svizzera-d .a .rg { margin:0; border:0; padding:0; justify-content:flex-start; gap:10px; flex-direction:row-reverse } .v-svizzera-d .a .nx { display:none }
.v-svizzera-d .sx h2, .v-svizzera-d .k-type .t1 { background:linear-gradient(transparent 58%,color-mix(in srgb,var(--spot) 34%,transparent) 0); padding:0 4px; margin-left:-4px; display:inline } .v-svizzera-d .sx h2 { font-size:15px }
.v-svizzera-d .cat { display:grid; background:none; width:24px } .v-svizzera-d .bl li { grid-template-columns:auto minmax(0,1fr) auto } .v-svizzera-d .bl li > span:first-child { display:grid }
.v-svizzera-d .perch i { background:var(--spot) }`,
    },
  ],
});
