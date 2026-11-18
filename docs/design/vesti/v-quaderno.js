/* Quaderno svizzero (scheda 17) */
const RIBBON = `<svg class="ribbon" viewBox="0 0 22 120" width="22" height="120" aria-hidden="true"><path d="M0 0 H22 V120 L11 108 L0 120 Z" fill="var(--ribbon)"/></svg>`;
const HOLES = `<svg class="holes" viewBox="0 0 16 300" width="16" height="300" aria-hidden="true"><g fill="var(--hole)"><circle cx="8" cy="20" r="6"/><circle cx="8" cy="150" r="6"/><circle cx="8" cy="280" r="6"/></g></svg>`;
VESTI.push(
  { id: 'quaderno', n: 'Quaderno svizzero', src: '17',
    idea: "Un registro contabile su carta calda, impaginato con la griglia della scuola svizzera: titoli in un serif tranquillo, numeri grandi in grottesco, un solo pulsante in inchiostro scuro.",
    changed: [
      "<b>Il passero prende il posto del Timbro</b>: è lo Stemma ad anello sottile, in inchiostro. Compare in attesa, nello stato vuoto e nella conferma; «saldato» resta un doppio anello con la spunta, come un timbro.",
      "Le forme degli stati sono quelle comuni a tutte le vesti; solo «saldato» tiene il doppio anello, che è il segno di questa veste.",
      "Il serif (Source Serif 4) ora è quello vero, non il carattere di riserva delle anteprime. Resta solo da 24 px in su.",
      "Il nome è Robin. La data è scesa sotto il saluto.",
    ],
    c: { nav: 'side', apt: 'column', ico: 'thin', navIco: false, mk: 'stamp', lab: 'plain', rowLead: 'mark', rowLab: false, posti: 'sq', bird: 'anello', btnArrow: true, lead: 'none', chev: false, acArrow: false,
      aptHead: '<b>Appartamenti</b><span>Annualità in corso · saldo del conto dedicato</span>' },
    light: { bg: '#F4F0E6', surface: '#FBF9F3', sunken: '#ECE6D8', rule: '#D6CEBE', 'rule-strong': '#1E1C19', text: '#1E1C19', muted: '#5A544A',
      primary: '#1E1C19', 'primary-press': '#000000', 'on-primary': '#F4F0E6', link: '#1E1C19', focus: '#2E4560',
      'nav-bg': '#ECE6D8', 'nav-text': '#1E1C19', 'nav-muted': '#5A544A', 'nav-on-bg': '#FBF9F3', 'nav-on-text': '#1E1C19', 'nav-ct-bg': '#1E1C19', 'nav-ct-text': '#F4F0E6',
      ok: '#2F5130', 'ok-fill': '#2F5130', 'ok-bg': '#E2E8D8', todo: '#604608', 'todo-fill': '#8A6A14', 'todo-bg': '#EFE4C6', late: '#8E2F1E', 'late-fill': '#8E2F1E', 'late-bg': '#F1DDD4', ref: '#2E4560', 'ref-fill': '#2E4560', 'ref-bg': '#DEE4EA',
      'mk-ink': '#1E1C19', 'mk-acc': '#1E1C19', 'f-ui': SANS('Inter'), 'f-title': SERIF('Source Serif 4'), 'w-title': '500', 'fs-h1': '46px', 'ls-title': '-.015em',
      'f-h2': SERIF('Source Serif 4'), 'w-h2': '500', 'fs-h2': '25px', 'ls-h2': '-.005em', 'f-h3': SERIF('Source Serif 4'), 'w-h3': '500', 'fs-h3': '30px', 'ls-h3': '-.01em', 'f-brand': SERIF('Source Serif 4'), 'w-brand': '600', 'fs-brand': '24px',
      'fs-saldo': '44px', 'w-num': '700', 'ls-num': '-.035em', 'r-s': '4px', 'r-m': '4px', 'r-l': '4px', 'r-btn': '4px', 'r-seg': '4px', 'toast-bg': '#FBF9F3', 'toast-text': '#1E1C19' },
    dark: { bg: '#1A1916', surface: '#24221E', sunken: '#201E1A', rule: '#3A3631', 'rule-strong': '#ECE6DA', text: '#ECE6DA', muted: '#A9A194',
      primary: '#ECE6DA', 'primary-press': '#D2CBBB', 'on-primary': '#1A1916', link: '#ECE6DA', focus: '#A9BDD6',
      'nav-bg': '#141310', 'nav-text': '#ECE6DA', 'nav-muted': '#A9A194', 'nav-on-bg': '#24221E', 'nav-on-text': '#ECE6DA', 'nav-ct-bg': '#ECE6DA', 'nav-ct-text': '#1A1916',
      ok: '#A3BC8E', 'ok-fill': '#A3BC8E', 'ok-bg': '#262B1F', todo: '#DDB65E', 'todo-fill': '#DDB65E', 'todo-bg': '#30281A', late: '#F19E85', 'late-fill': '#F19E85', 'late-bg': '#35211B', ref: '#A9BDD6', 'ref-fill': '#A9BDD6', 'ref-bg': '#1F2630',
      'mk-ink': '#ECE6DA', 'mk-acc': '#ECE6DA', 'toast-bg': '#24221E', 'toast-text': '#ECE6DA' },
    css: `
.v-quaderno .bd, .v-quaderno .kit { border-radius:4px }
.v-quaderno .nv { padding:20px 12px } .v-quaderno .nv .br { padding:2px 10px 20px } .v-quaderno .nv a { border-radius:0; padding:0 10px; position:relative } .v-quaderno .nv a.on::before { content:""; position:absolute; left:0; top:6px; bottom:6px; width:2.5px; background:var(--text) }
.v-quaderno .mn { padding:20px 40px 36px; gap:24px }
.v-quaderno .tb .sel { border:0; padding:0; background:none; font-weight:600; margin-right:10px } .v-quaderno .tb .srch { background:var(--surface); border-radius:4px } .v-quaderno .tb kbd { border-radius:3px } .v-quaderno .tb .us i { background:none; box-shadow:inset 0 0 0 1.3px var(--text) }
.v-quaderno .btn.pri { min-height:52px; min-width:210px; justify-content:space-between; font-size:16px } .v-quaderno .btn.sec { border-color:var(--rule) }
.v-quaderno .ap { column-gap:24px; row-gap:0 }
.v-quaderno .aph { grid-column:1 / -1; display:flex; justify-content:space-between; border-top:2px solid var(--text); padding:9px 0 14px; font-size:13px; color:var(--muted) } .v-quaderno .aph b { color:var(--text); font-weight:700 }
.v-quaderno .a { grid-template-columns:1fr auto; grid-template-areas:"hd hd" "st st" "sa sa" "rg rg" "nx nx" } .v-quaderno .a .po { display:none } .v-quaderno .a .stt { margin-top:8px }
.v-quaderno .a .sa { margin-top:18px; display:flex; flex-direction:column-reverse } .v-quaderno .a .sa .v { margin:0 0 2px; line-height:1 }
.v-quaderno .a .rg { margin-top:16px; border-top:1px solid var(--rule); border-bottom:1px solid var(--rule); padding:10px 0; display:flex; justify-content:space-between; align-items:center; text-align:left } .v-quaderno .a .rg .k { color:var(--text); font-size:14px } .v-quaderno .a .dots { margin:0; gap:3px }
.v-quaderno .a .nx { display:block; margin-top:10px }
.v-quaderno .sx { border-top:2px solid var(--text); padding-top:8px } .v-quaderno .ls { background:none; padding:0; border-radius:0 } .v-quaderno .ls li:first-child { border-top:1px solid var(--rule) } .v-quaderno .ls li b { font-size:15px }
.v-quaderno .ac { font-weight:700; font-size:14px } .v-quaderno .seg { background:var(--sunken) } .v-quaderno .seg .on { background:var(--surface) }
.v-quaderno .av { display:none } .v-quaderno .op .ls li { grid-template-columns:minmax(0,1fr) } .v-quaderno .cat { display:none } .v-quaderno .bl li { grid-template-columns:minmax(0,1fr) auto } .v-quaderno .bl li > span:first-child { display:none }
.v-quaderno .t th { border-bottom:2px solid var(--text) } .v-quaderno .toast { border:1px solid var(--rule); box-shadow:0 8px 20px -10px rgba(30,28,25,.35) } .v-quaderno .toast .tm { color:var(--text) }
.v-quaderno .k-type .t1 { font-weight:500 }`,
    v: [
      { id: 'a', n: 'Taccuino', swap: 'è la versione rifinita, di riferimento per le altre tre',
        d: "La scheda 17 rimessa in ordine: carta calda, dorso più scuro per la navigazione, tre colonne aperte da un filetto d'inchiostro, saluto e nomi in Source Serif, saldi in Inter nerissimo, pulsante inchiostro con la freccia." },
      { id: 'b', n: 'Registro', swap: "navigazione a linguette di rubrica lungo il bordo alto, appartamenti in un registro a colonne con il doppio filetto del margine, cifre battute a macchina in Atkinson Mono, stati come timbri in maiuscolo, inchiostro blu-nero, passero a sigillo",
        d: "Il libro mastro: la pagina è un foglio di registro con le colonne tirate a riga, il doppio filetto che separa gli importi, le cifre a spaziatura fissa. Si cambia sezione sfogliando le linguette della rubrica. Gli stati sono timbri.",
        c: { nav: 'top', apt: 'ledger', mk: 'stamp', lab: 'stamp', bird: 'sigillo', toastMono: false, aptHead: '<span>Appartamento</span><span>Stato</span><span>In regola</span><span>Saldo di cassa</span>' },
        light: { bg: '#F6F2E7', surface: '#FCFAF4', sunken: '#E9E2D2', rule: '#C9D1DC', 'rule-strong': '#1C2540', text: '#1C2540', muted: '#555D75', primary: '#1C2540', 'primary-press': '#0E1530', 'on-primary': '#F6F2E7', link: '#1C2540', focus: '#1C2540',
          'nav-bg': '#DED5C2', 'nav-text': '#1C2540', 'nav-muted': '#4A5269', 'nav-on-bg': '#F6F2E7', 'nav-on-text': '#1C2540', 'nav-ct-bg': '#1C2540', 'nav-ct-text': '#F6F2E7', margin: '#C9A29A',
          'mk-ink': '#1C2540', 'mk-acc': '#F6F2E7', 'f-num': MONO('Atkinson Mono'), 'w-num': '600', 'ls-num': '-.02em', 'fs-saldo': '24px', 'r-btn': '2px', 'r-l': '2px', 'r-s': '2px', 'toast-bg': '#FCFAF4', 'toast-text': '#1C2540' },
        dark: { bg: '#15171E', surface: '#1D2029', sunken: '#191B23', rule: '#343949', 'rule-strong': '#E8E6DD', text: '#E8E6DD', muted: '#A5A8B3', primary: '#E8E6DD', 'on-primary': '#15171E', 'primary-press': '#CFCDC4', link: '#E8E6DD', focus: '#A9BDD6',
          'nav-bg': '#0E1015', 'nav-text': '#E8E6DD', 'nav-muted': '#A5A8B3', 'nav-on-bg': '#15171E', 'nav-on-text': '#E8E6DD', 'nav-ct-bg': '#E8E6DD', 'nav-ct-text': '#15171E', margin: '#6B4A48', 'mk-ink': '#E8E6DD', 'mk-acc': '#15171E', 'toast-bg': '#1D2029', 'toast-text': '#E8E6DD' },
        css: `
.v-quaderno-b .nv { padding:12px 32px 0; gap:3px; align-items:flex-end } .v-quaderno-b .nv .br { padding:0 22px 10px 8px; --mk-bg:var(--nav-bg) }
.v-quaderno-b .nv a { background:color-mix(in srgb,var(--nav-on-bg) 45%,var(--nav-bg)); border-radius:7px 7px 0 0; min-height:34px; padding:0 14px; font-size:13.5px } .v-quaderno-b .nv a.on { min-height:40px } .v-quaderno-b .nv a.on::before { display:none }
.v-quaderno-b .nv .st { margin-left:auto }
.v-quaderno-b .ap { grid-template-columns:1fr; border-top:2px solid var(--text); border-bottom:2px solid var(--text) }
.v-quaderno-b .aph, .v-quaderno-b .a { display:grid; grid-template-columns:1.1fr 1.3fr 1.2fr 1fr; column-gap:0; align-items:stretch }
.v-quaderno-b .aph { border:0; padding:0; font-size:11px; letter-spacing:.09em; text-transform:uppercase; font-weight:600 } .v-quaderno-b .aph span { padding:8px 14px; border-left:1px solid var(--rule) } .v-quaderno-b .aph span:first-child { border:0; padding-left:0 } .v-quaderno-b .aph span:last-child { text-align:right; border-left:3px double var(--margin); padding-right:0 }
.v-quaderno-b .a { grid-template-areas:"hd st rg sa"; border-top:1px solid var(--rule) } .v-quaderno-b .a > * { margin:0; padding:12px 14px; border:0; border-left:1px solid var(--rule); display:flex; align-items:center }
.v-quaderno-b .a .hd { border-left:0; padding-left:0 } .v-quaderno-b .a h3 { font-size:24px } .v-quaderno-b .a .sa { border-left:3px double var(--margin); justify-content:flex-end; flex-direction:row; padding-right:0 } .v-quaderno-b .a .sa .k { display:none }
.v-quaderno-b .a .rg { border-top:0; border-bottom:0; gap:12px; justify-content:flex-start } .v-quaderno-b .a .nx { display:none }
.v-quaderno-b .t td.num, .v-quaderno-b .bl .num, .v-quaderno-b .k-type .t2 { font-weight:500 } .v-quaderno-b .t td:nth-child(5) { border-left:3px double var(--margin) } .v-quaderno-b .t th:nth-child(5) { border-left:3px double var(--margin) }
.v-quaderno-b .t th { text-transform:uppercase; letter-spacing:.08em; font-size:10.5px } .v-quaderno-b .toast .tm { --mk-ink:var(--text); --mk-acc:var(--toast-bg) }` },
      { id: 'c', n: 'A quadretti', swap: "carta a quadretti, inchiostro blu di penna per titoli e azioni, appunti scritti a mano in Caveat, segni di stato e icone tracciati a penna, riga rossa del margine e fori dell'anello nella navigazione, passero a penna",
        d: "Il quaderno di scuola: fondo a quadretti leggero, la riga rossa del margine a separare la navigazione, titoli in blu come scritti con la biro. Le note che l'app ti lascia («il resto è in ordine») sono a mano; cifre e tabelle restano stampate.",
        c: { ico: 'hand', navIco: true, mk: 'pen', lab: 'plain', bird: 'penna', note: 'Mercoledì 11 novembre: tre cose da guardare, il resto è in ordine.', navExtra: HOLES },
        light: { bg: '#FDFDFB', surface: '#FFFFFF', sunken: '#EEF2F7', rule: '#D2DCE9', 'rule-strong': '#1F3A93', text: '#22252B', muted: '#5B6170', primary: '#1F3A93', 'primary-press': '#162B70', 'on-primary': '#FFFFFF', link: '#1F3A93', focus: '#1F3A93',
          'nav-bg': '#FDFDFB', 'nav-text': '#22252B', 'nav-muted': '#5B6170', 'nav-on-bg': '#E6ECF8', 'nav-on-text': '#1F3A93', 'nav-ct-bg': '#1F3A93', 'nav-ct-text': '#FFFFFF', grid: '#E4EBF4', margin: '#E9A9A2', hole: '#E3E6EA',
          ok: '#1F5A32', 'ok-fill': '#2B7A45', 'ok-bg': '#E0F0E4', todo: '#6A4A00', 'todo-fill': '#A87400', 'todo-bg': '#F6ECCF', late: '#9A2A1C', 'late-fill': '#C0392B', 'late-bg': '#F8E1DD', ref: '#3B3F8F', 'ref-fill': '#5458B8', 'ref-bg': '#E6E7F8',
          'mk-ink': '#1F3A93', 'mk-acc': '#1F3A93', 'nav-w': '236px', 'toast-bg': '#FFFFFF', 'toast-text': '#22252B' },
        dark: { bg: '#14171C', surface: '#1B1F26', sunken: '#1F242C', rule: '#2C3440', 'rule-strong': '#9DB2F5', text: '#E8EAF0', muted: '#A3A9B6', primary: '#9DB2F5', 'on-primary': '#10131A', 'primary-press': '#B7C6FA', link: '#A9BCF7', focus: '#A9BCF7',
          'nav-bg': '#14171C', 'nav-text': '#E8EAF0', 'nav-muted': '#A3A9B6', 'nav-on-bg': '#222A40', 'nav-on-text': '#B7C6FA', 'nav-ct-bg': '#9DB2F5', 'nav-ct-text': '#10131A', grid: '#1D222A', margin: '#6B3F3C', hole: '#0B0D10',
          ok: '#8FCB9F', 'ok-fill': '#8FCB9F', 'ok-bg': '#182A1E', todo: '#E1BC62', 'todo-fill': '#E1BC62', 'todo-bg': '#2E2714', late: '#F2998B', 'late-fill': '#F2998B', 'late-bg': '#351D19', ref: '#B3B6F5', 'ref-fill': '#B3B6F5', 'ref-bg': '#22244A',
          'mk-ink': '#9DB2F5', 'mk-acc': '#9DB2F5', 'toast-bg': '#1B1F26', 'toast-text': '#E8EAF0' },
        css: `
.v-quaderno-c .bd { background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px); background-size:16px 16px }
.v-quaderno-c .nv { background:none; padding:20px 14px 20px 34px; border-right:3px double var(--margin); position:relative } .v-quaderno-c .holes { position:absolute; left:10px; top:50%; translate:0 -50% }
.v-quaderno-c .nv .br { color:var(--primary); --mk-bg:var(--bg) } .v-quaderno-c .nv a.on::before { display:none } .v-quaderno-c .nv a { border-radius:3px }
.v-quaderno-c .hl h1, .v-quaderno-c .a h3, .v-quaderno-c .sx h2 { color:var(--primary) }
.v-quaderno-c .hw { font:500 25px/1.1 'Caveat',cursive; color:var(--primary) } .v-quaderno-c .a .nx { font:500 21px/1.1 'Caveat',cursive; color:var(--primary) } .v-quaderno-c .em span:last-child, .v-quaderno-c .wt span:first-child { font:600 23px/1.1 'Caveat',cursive; color:var(--primary) }
.v-quaderno-c .aph, .v-quaderno-c .sx, .v-quaderno-c .t th { border-color:var(--primary) } .v-quaderno-c .p-sq { background:var(--primary); width:10px; height:10px } .v-quaderno-c .p-sq.bad { background:none }
.v-quaderno-c .tb .srch, .v-quaderno-c .seg .on { background:var(--surface) } .v-quaderno-c .btn.pri { border-radius:3px }
.v-quaderno-c .t .tot td, .v-quaderno-c .bl .tot { border-top-color:var(--primary) } .v-quaderno-c .tabs .on { box-shadow:0 2px 0 var(--primary); color:var(--primary) }
.v-quaderno-c .k-bird, .v-quaderno-c .brd .lk { --mk-bg:var(--bg) } .v-quaderno-c .brd .lk { color:var(--primary) }` },
      { id: 'd', n: 'Taccuino nero', swap: "navigazione come copertina nera con l'elastico, la pagina è un foglio puntinato con gli angoli tondi, un nastro segnalibro indica dove sei, pulsante a capsula, segni di stato a contorno con il testo in inchiostro",
        d: "Il taccuino tascabile: copertina nera a sinistra, l'elastico, la pagina avorio puntinata che esce dalla copertina. Il segnalibro di stoffa scende sulla pagina aperta. Più oggetto e meno modulo: stessa calma, più carattere.",
        c: { mk: 'line', lab: 'ink', bird: 'anello', deco: RIBBON, btnArrow: false },
        light: { bg: '#F8F4EA', surface: '#FFFCF5', sunken: '#EFE9DB', rule: '#DCD4C3', text: '#1B1A18', muted: '#5C564C', primary: '#1B1A18', 'on-primary': '#F8F4EA', link: '#1B1A18', focus: '#2E5E6E',
          'nav-bg': '#1B1A18', 'nav-text': '#EDE7DA', 'nav-muted': '#A39C8E', 'nav-on-bg': '#2E2C28', 'nav-on-text': '#FFFFFF', 'nav-ct-bg': '#EDE7DA', 'nav-ct-text': '#1B1A18', ribbon: '#2E5E6E', dotc: '#D9D0BD',
          'r-btn': '999px', 'r-seg': '999px', 'r-l': '10px', 'toast-bg': '#1B1A18', 'toast-text': '#F8F4EA' },
        dark: { bg: '#201F1C', surface: '#292723', sunken: '#252320', rule: '#3B3833', 'nav-bg': '#0E0D0C', 'nav-text': '#EDE7DA', 'nav-muted': '#A39C8E', 'nav-on-bg': '#252320', 'nav-on-text': '#FFFFFF', 'nav-ct-bg': '#EDE7DA', 'nav-ct-text': '#1B1A18',
          ribbon: '#5E9DB0', dotc: '#34312C', focus: '#5E9DB0', 'toast-bg': '#EDE7DA', 'toast-text': '#1B1A18' },
        css: `
.v-quaderno-d .bd { background:var(--nav-bg); padding:8px 8px 8px 0; border-radius:14px } .v-quaderno-d .bd.sh2 { padding:8px }
.v-quaderno-d .nv { padding:16px 26px 16px 12px; background:linear-gradient(90deg,transparent calc(100% - 15px),color-mix(in srgb,var(--nav-text) 16%,var(--nav-bg)) 0 calc(100% - 6px),transparent 0) }
.v-quaderno-d .nv .br { --mk-ink:var(--nav-text); --mk-acc:var(--nav-text); --mk-bg:var(--nav-bg) } .v-quaderno-d .nv a { border-radius:6px } .v-quaderno-d .nv a.on::before { display:none }
.v-quaderno-d .mn, .v-quaderno-d .sh2 > * { position:relative }
.v-quaderno-d .mn { background:var(--bg) radial-gradient(var(--dotc) 1.1px,transparent 1.4px) 0 0/16px 16px; border-radius:6px 18px 18px 6px }
.v-quaderno-d .bd.sh2 { background:var(--nav-bg) } .v-quaderno-d .bd.sh2::before { content:""; position:absolute; inset:8px; background:var(--bg) radial-gradient(var(--dotc) 1.1px,transparent 1.4px) 0 0/16px 16px; border-radius:14px } .v-quaderno-d .bd.sh2 { padding:34px 40px 38px }
.v-quaderno-d .ribbon { position:absolute; top:0; right:372px; z-index:2; height:62px; width:18px }
.v-quaderno-d .btn.pri { min-width:0; padding:0 26px; justify-content:center } .v-quaderno-d .tb .srch { border-radius:999px }
.v-quaderno-d .toast { border:0; border-radius:999px } .v-quaderno-d .toast .tm { color:var(--toast-text) }` },
    ] }
);
