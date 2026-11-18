/* Planimetria (stile nuovo) */
const CARTIGLIO = `<div class="cart"><div><span>Tavola</span><b>Home</b></div><div><span>Data</span><b>11.11.2026</b></div><div><span>Agg.</span><b>2 min fa</b></div></div>`;
const BRACKETS = ['0 0', '100% 0', '0 100%', '100% 100%'].map(p => `linear-gradient(var(--line),var(--line)) ${p}/14px 1.5px no-repeat,linear-gradient(var(--line),var(--line)) ${p}/1.5px 14px no-repeat`).join(',');
VESTI.push(
  { id: 'planimetria', n: 'Planimetria', isNew: true,
    idea: "L'app disegnata come una tavola tecnica: un solo inchiostro blu su carta bianca, linee sottili, e ogni appartamento come uno schema dei suoi posti letto. Lo stato si legge dal tratteggio prima che dal colore; l'unico altro colore è il rosso della matita per ciò che è scaduto.",
    changed: [
      "<b>Perché può piacerti</b>: ha il rigore della Scuola svizzera e la linea continua del passero in Linea viva, ma parla di case. È l'unica veste in cui l'appartamento si vede.",
      "<b>Perché non stanca</b>: un inchiostro, molto bianco, nessuna ombra. Il colore compare solo quando qualcosa è scaduto, quindi resta un segnale.",
      "<b>Lo schema non è la pianta vera</b>: disegna solo quanti posti ci sono e quali sono in regola, cioè i dati che l'app ha già. Niente stanze inventate.",
      "I riquadri hanno solo gli angoli, come i crocini di una tavola. Le quote sotto ogni schema sono le linee di misura. In basso a sinistra il cartiglio dice schermata, data e ultimo aggiornamento.",
      "Tema scuro: una cianotipia, fondo blu e linee chiare, non il solito grigio scuro.",
    ],
    c: { nav: 'side', apt: 'plan', ico: 'draft', mk: 'hatch', lab: 'plain', posti: 'none', bird: 'tratteggio', lead: 'none', btnArrow: true, acIcon: 'arrow', chev: false, rowLead: 'mark', navExtra: CARTIGLIO },
    light: { bg: '#FAFBFD', surface: '#FFFFFF', sunken: '#EEF2F8', rule: '#D3DBE8', 'rule-strong': '#1B3FA0', line: '#1B3FA0', dotc: '#DDE4EF', text: '#0F1B33', muted: '#56617A',
      primary: '#1B3FA0', 'primary-press': '#142F7A', 'on-primary': '#FFFFFF', link: '#1B3FA0', focus: '#1B3FA0',
      'nav-bg': '#FAFBFD', 'nav-text': '#0F1B33', 'nav-muted': '#56617A', 'nav-on-bg': '#E3EAF8', 'nav-on-text': '#1B3FA0',
      ok: '#1B3FA0', 'ok-fill': '#1B3FA0', 'ok-bg': '#E6ECF8', todo: '#1B3FA0', 'todo-fill': '#1B3FA0', 'todo-bg': '#E6ECF8', late: '#B3261E', 'late-fill': '#C8321E', 'late-bg': '#F8E3DF', ref: '#1B3FA0', 'ref-fill': '#1B3FA0', 'ref-bg': '#E6ECF8',
      'mk-ink': '#1B3FA0', 'mk-acc': '#1B3FA0', 'f-ui': SANS('Atkinson Next'), 'f-title': SANS('Atkinson Next'), 'f-num': MONO('Atkinson Mono'),
      'w-title': '700', 'fs-h1': '34px', 'ls-title': '-.02em', 'w-num': '600', 'ls-num': '-.03em', 'fs-saldo': '26px', 'w-h3': '700', 'fs-h3': '20px', 'w-h2': '700', 'fs-h2': '16px',
      'r-s': '2px', 'r-m': '2px', 'r-l': '2px', 'r-btn': '2px', 'r-seg': '2px', 'seg-shadow': 'none', 'toast-bg': '#FFFFFF', 'toast-text': '#0F1B33', 'toast-shadow': '0 10px 24px -12px rgba(15,27,51,.4)' },
    dark: { bg: '#0F2A66', surface: '#12327A', sunken: '#0C2356', rule: '#2B4C9C', 'rule-strong': '#DCE7FF', line: '#DCE7FF', dotc: '#1B3A86', text: '#F2F6FF', muted: '#B4C5EC',
      primary: '#F2F6FF', 'primary-press': '#D5E0FA', 'on-primary': '#0F2A66', link: '#F2F6FF', focus: '#FFFFFF',
      'nav-bg': '#0F2A66', 'nav-text': '#F2F6FF', 'nav-muted': '#B4C5EC', 'nav-on-bg': '#1B3F8F', 'nav-on-text': '#FFFFFF',
      ok: '#DCE7FF', 'ok-fill': '#DCE7FF', 'ok-bg': '#1B3F8F', todo: '#DCE7FF', 'todo-fill': '#DCE7FF', 'todo-bg': '#1B3F8F', late: '#FFB3A6', 'late-fill': '#FF9484', 'late-bg': '#3C2A5A', ref: '#DCE7FF', 'ref-fill': '#DCE7FF', 'ref-bg': '#1B3F8F',
      'mk-ink': '#F2F6FF', 'mk-acc': '#F2F6FF', 'toast-bg': '#12327A', 'toast-text': '#F2F6FF', 'toast-shadow': '0 10px 24px -10px rgba(0,0,0,.5)' },
    css: `
.v-planimetria { --bk:${BRACKETS} }
.v-planimetria .bd, .v-planimetria .kit { border-radius:2px; background-image:radial-gradient(var(--dotc) 1px,transparent 1.3px); background-size:16px 16px }
.v-planimetria .nv { background:none; border-right:1px solid var(--line); padding:20px 14px } .v-planimetria .nv .br { --mk-bg:var(--bg); padding:0 8px 20px; font-weight:700; letter-spacing:.02em }
.v-planimetria .nv a { font-size:12px; letter-spacing:.07em; text-transform:uppercase; font-weight:600; min-height:34px; padding:0 8px } .v-planimetria .nv .ct { border-radius:2px; font-family:var(--f-num) }
.v-planimetria .cart { border:1px solid var(--line); margin:0 2px 10px; font-size:10.5px; letter-spacing:.06em; text-transform:uppercase; color:var(--muted) } .v-planimetria .cart div { display:grid; grid-template-columns:54px 1fr; border-top:1px solid var(--line) } .v-planimetria .cart div:first-child { border-top:0 }
.v-planimetria .cart span { padding:5px 7px; border-right:1px solid var(--line) } .v-planimetria .cart b { padding:5px 7px; font-family:var(--f-num); color:var(--text); font-weight:600; letter-spacing:0; text-transform:none; font-size:11.5px }
.v-planimetria .mn { padding:20px 34px 32px } .v-planimetria .tb .sel, .v-planimetria .tb .srch { background:var(--surface); border-color:var(--rule) } .v-planimetria .tb .sy { display:none } .v-planimetria .tb .us { margin-left:auto } .v-planimetria .tb .us i { border-radius:2px }
.v-planimetria .btn.pri { min-height:46px; letter-spacing:.06em; text-transform:uppercase; font-size:13px; font-weight:700; gap:14px } .v-planimetria .btn.sec { border:1.5px solid var(--line); color:var(--link); background:none }
.v-planimetria .a, .v-planimetria .ls, .v-planimetria .tw, .v-planimetria .hero { background:var(--bk),var(--surface) } .v-planimetria .tw { padding:6px 12px 10px } .v-planimetria .ls { padding:2px 16px }
.v-planimetria .a { padding:16px 18px; grid-template-columns:1fr auto; grid-template-areas:"hd hd" "xt xt" "rg rg" "st st" "sa sa"; row-gap:0 }
.v-planimetria .a .hd h3 { text-transform:uppercase; letter-spacing:.04em; font-size:16px } .v-planimetria .a .po { font-family:var(--f-num); font-size:12px; text-transform:uppercase; letter-spacing:.04em }
.v-planimetria .a .xt { margin-top:12px } .v-planimetria .pln { height:auto }
.v-planimetria .a .rg { margin-top:8px; display:flex; align-items:center; gap:8px; border-left:1.5px solid var(--line); border-right:1.5px solid var(--line); padding:2px 0; text-align:center } .v-planimetria .a .rg::before, .v-planimetria .a .rg::after { content:""; flex:1; height:1px; background:var(--line) }
.v-planimetria .a .rg .k { font-family:var(--f-num); font-size:11px; letter-spacing:.05em; text-transform:uppercase; color:var(--line) } .v-planimetria .a .dots { display:none }
.v-planimetria .a .stt { margin-top:14px } .v-planimetria .a .sa { margin-top:10px; display:flex; justify-content:space-between; align-items:baseline } .v-planimetria .a .sa .k { font-size:10.5px; letter-spacing:.07em; text-transform:uppercase }
.v-planimetria .sx h2 { text-transform:uppercase; letter-spacing:.06em; font-size:13px } .v-planimetria .ac { text-transform:uppercase; letter-spacing:.06em; font-size:12px; font-weight:700 }
.v-planimetria .seg { background:none; border:1px solid var(--line); padding:0; gap:0 } .v-planimetria .seg span { border-radius:0; font-size:12px; letter-spacing:.04em; text-transform:uppercase } .v-planimetria .seg .on { background:var(--line); color:var(--bg) }
.v-planimetria .av { border-radius:2px; font-family:var(--f-num) } .v-planimetria .cat { border-radius:2px; background:none; box-shadow:inset 0 0 0 1px var(--rule); --cat-ink:var(--line) }
.v-planimetria .t th { text-transform:uppercase; letter-spacing:.07em; font-size:10.5px; border-bottom:1.5px solid var(--line) } .v-planimetria .t .tot td, .v-planimetria .bl .tot { border-top:1.5px solid var(--line) } .v-planimetria .t td.num, .v-planimetria .bl .num { font-weight:500 }
.v-planimetria .tabs { border-color:var(--line) } .v-planimetria .tabs span { text-transform:uppercase; letter-spacing:.06em; font-size:12px } .v-planimetria .tabs .on { box-shadow:0 3px 0 var(--line) }
.v-planimetria .toast { background:var(--bk),var(--toast-bg); border-radius:0 } .v-planimetria .toast .tm { color:var(--line) } .v-planimetria .toast u { color:var(--link) }
.v-planimetria .fd .in { border-radius:0 } .v-planimetria .perch { border-radius:0; height:5px; border-left:1.5px solid var(--line); border-right:1.5px solid var(--line); background:linear-gradient(var(--rule),var(--rule)) 0 50%/100% 1px no-repeat } .v-planimetria .perch i { border-radius:0 }
.v-planimetria .k-bird, .v-planimetria .brd .lk { --mk-bg:var(--bg) } .v-planimetria .k-type .t2 { font-weight:600 }`,
    v: [
      { id: 'a', n: 'Tavola', swap: 'è la versione di base di questo stile',
        d: "Ogni appartamento è uno schema: un muro esterno, una cella per posto letto. La cella piena è in regola, quella a tratteggio rosso no. Sotto, la linea di quota dice quanti sono in regola. Titoli e cifre in Atkinson Hyperlegible, nato per essere letto senza fatica." },
      { id: 'b', n: 'Prospetto', swap: "gli appartamenti come facciate di casa lungo una strada, con una finestra per posto letto; matita grafite su carta da lucido al posto dell'inchiostro blu; linee, icone e segni di stato tracciati a mano; pulsante grafite",
        d: "Lo stesso disegno, ma visto da fuori: tre case lungo la via, una finestra per ogni posto. La finestra accesa è in regola, quella a tratteggio rosso no. Qui la mano si vede: la matita trema appena. È la variante più affettuosa, e l'appartamento si riconosce al primo sguardo.",
        c: { apt: 'facade', ico: 'hand', mk: 'pen', bird: 'penna' },
        light: { bg: '#F6F4EE', surface: '#FCFBF7', sunken: '#ECE9E0', rule: '#D8D4C8', 'rule-strong': '#33363D', line: '#3A4A6B', dotc: '#E6E2D7', text: '#22242A', muted: '#5B5E68', primary: '#22242A', 'primary-press': '#000000', 'on-primary': '#F6F4EE', link: '#2A3A5E', focus: '#3A4A6B',
          'nav-bg': '#F6F4EE', 'nav-text': '#22242A', 'nav-muted': '#5B5E68', 'nav-on-bg': '#E4E6EC', 'nav-on-text': '#2A3A5E',
          ok: '#2A3A5E', 'ok-fill': '#3A4A6B', 'ok-bg': '#E4E6EC', todo: '#2A3A5E', 'todo-fill': '#3A4A6B', 'todo-bg': '#E4E6EC', ref: '#2A3A5E', 'ref-fill': '#3A4A6B', 'ref-bg': '#E4E6EC', 'mk-ink': '#3A4A6B', 'mk-acc': '#3A4A6B', 'toast-bg': '#FCFBF7', 'toast-text': '#22242A' },
        dark: { bg: '#1B1C20', surface: '#232529', sunken: '#1F2125', rule: '#3A3D45', 'rule-strong': '#C9D2E6', line: '#C9D2E6', dotc: '#26282D', text: '#ECEEF2', muted: '#A7ACB8', primary: '#ECEEF2', 'primary-press': '#D0D4DC', 'on-primary': '#1B1C20', link: '#C9D2E6', focus: '#C9D2E6',
          'nav-bg': '#1B1C20', 'nav-text': '#ECEEF2', 'nav-muted': '#A7ACB8', 'nav-on-bg': '#2B2E36', 'nav-on-text': '#FFFFFF',
          ok: '#C9D2E6', 'ok-fill': '#C9D2E6', 'ok-bg': '#2B2E36', todo: '#C9D2E6', 'todo-fill': '#C9D2E6', 'todo-bg': '#2B2E36', late: '#F2998B', 'late-fill': '#F2998B', 'late-bg': '#3A211D', ref: '#C9D2E6', 'ref-fill': '#C9D2E6', 'ref-bg': '#2B2E36',
          'mk-ink': '#ECEEF2', 'mk-acc': '#ECEEF2', 'toast-bg': '#232529', 'toast-text': '#ECEEF2' },
        css: `
.v-planimetria-b .ap { gap:0; border-bottom:2.2px solid var(--line); padding:0 6px }
.v-planimetria-b .a { background:none; padding:6px 10px 0; grid-template-columns:auto 1fr; grid-template-areas:"xt hd" "xt st" "xt sa" "xt rg"; column-gap:16px }
.v-planimetria-b .a .xt { margin:0; align-self:end } .v-planimetria-b .fcd { filter:url(#fh); margin-bottom:-2px }
.v-planimetria-b .a .stt { margin-top:6px } .v-planimetria-b .a .sa { margin-top:8px; text-align:left } .v-planimetria-b .a .sa .k { display:none }
.v-planimetria-b .a .rg { margin:6px 0 12px; border:0; padding:0; text-align:left } .v-planimetria-b .a .rg::before, .v-planimetria-b .a .rg::after { display:none } .v-planimetria-b .a .rg .k { color:var(--muted) }
.v-planimetria-b .btn.sec { border-color:var(--text); color:var(--text) }` },
    ] }
);
