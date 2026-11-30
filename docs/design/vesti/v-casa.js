/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Casa chiara (scheda 11) */
VESTI.push({
  id: 'casa',
  n: 'Casa chiara',
  src: '11',
  idea: "L'app sembra un'app di sistema del Mac: molto bianco, elenchi raggruppati in riquadri arrotondati, gli appartamenti come tessere, i comandi che galleggiano sopra il contenuto. Un solo colore d'azione.",
  changed: [
    "<b>Il passero prende i tre lavori dell'anello sfumato</b>: marchio nella barra laterale, attesa (il trattino su cui sta è la barra di avanzamento) e conferma nell'avviso con «Annulla».",
    '<b>Una sola grammatica di forme per gli stati</b>, uguale in tutte le vesti: cerchio, triangolo, quadrato, mezzo cerchio, rombo, cartellino, anello. Prima erano sei forme diverse da quelle delle altre schede.',
    'Il nome è Robin. La data è scesa sotto il saluto, così il titolo non ha niente sopra.',
    'Il vetro resta solo su barra laterale e comandi; su Windows diventa bianco pieno con un filo chiaro in alto.',
  ],
  c: {
    nav: 'side',
    apt: 'widget',
    ico: 'thin',
    mk: 'fill',
    lab: 'plain',
    posti: 'dot',
    bird: 'linea',
  },
  light: {
    bg: '#F5F5F7',
    surface: '#FFFFFF',
    sunken: '#ECEDF2',
    rule: '#E5E5EA',
    'rule-strong': '#C7C7CC',
    text: '#1D1D1F',
    muted: '#636366',
    primary: '#0066CC',
    'primary-press': '#004C99',
    'on-primary': '#FFFFFF',
    link: '#0066CC',
    focus: '#0066CC',
    'nav-bg': 'rgba(255,255,255,.86)',
    'nav-solid': '#FBFBFC',
    'nav-text': '#1D1D1F',
    'nav-muted': '#636366',
    'nav-on-bg': '#DDE9F8',
    'nav-on-text': '#1D1D1F',
    ok: '#11602A',
    'ok-fill': '#248A3D',
    'ok-bg': '#E3F3E7',
    todo: '#7A4200',
    'todo-fill': '#C76A00',
    'todo-bg': '#FBEBD5',
    late: '#A3201A',
    'late-fill': '#D70015',
    'late-bg': '#FBE4E2',
    ref: '#5B33A8',
    'ref-fill': '#7D4FD6',
    'ref-bg': '#EEE8FB',
    'mk-ink': '#1D1D1F',
    'mk-acc': '#0066CC',
    'f-ui': SANS('Inter'),
    'f-title': SANS('Inter'),
    'r-s': '9px',
    'r-m': '10px',
    'r-l': '16px',
    'r-btn': '999px',
    shadow: '0 1px 2px rgba(0,0,0,.06),0 8px 24px rgba(0,0,0,.06)',
  },
  dark: {
    bg: '#000000',
    surface: '#1C1C1E',
    sunken: '#2C2C2E',
    rule: '#38383A',
    'rule-strong': '#545458',
    text: '#F5F5F7',
    muted: '#AEAEB2',
    primary: '#0A6CDB',
    'primary-press': '#0858B3',
    'on-primary': '#FFFFFF',
    link: '#5AA9FF',
    focus: '#5AA9FF',
    'nav-bg': 'rgba(44,44,46,.82)',
    'nav-solid': '#242426',
    'nav-text': '#F5F5F7',
    'nav-muted': '#AEAEB2',
    'nav-on-bg': '#1F3552',
    'nav-on-text': '#F5F5F7',
    ok: '#30D158',
    'ok-fill': '#30D158',
    'ok-bg': '#12301B',
    todo: '#FFB340',
    'todo-fill': '#FFB340',
    'todo-bg': '#3A2A10',
    late: '#FF8A84',
    'late-fill': '#FF6961',
    'late-bg': '#3A1715',
    ref: '#C5A3FF',
    'ref-fill': '#A784F5',
    'ref-bg': '#2A2140',
    'mk-ink': '#F5F5F7',
    'mk-acc': '#5AA9FF',
    shadow: '0 0 0 1px rgba(255,255,255,.07)',
  },
  css: `
.v-casa .bd { padding:10px; column-gap:6px } .v-casa .bd.sh2 { padding:26px 32px 30px }
.v-casa .nv { border-radius:20px; box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.08) }
.v-casa[data-theme=dark] .nv { box-shadow:inset 0 0 0 1px rgba(255,255,255,.08) }
.v-casa .mn { padding:10px 22px 22px 26px }
.v-casa .tb .sel, .v-casa .tb .srch { border:0; box-shadow:0 1px 2px rgba(0,0,0,.06),0 6px 16px rgba(0,0,0,.06) }
.v-casa .a { background:var(--surface); border-radius:22px; padding:18px 18px 16px; box-shadow:var(--shadow) }
.v-casa .a .sa, .v-casa .a .rg { border-top:1px solid var(--rule); padding-top:12px }
.v-casa .ls, .v-casa .tw { box-shadow:var(--shadow) } .v-casa .tw { background:var(--surface); border-radius:16px; padding:4px 8px 8px }
.v-casa .tw .t tr:last-child td { border-bottom:0 } .v-casa .bl .tot, .v-casa .t .tot td { border-top-width:1px }
.v-casa .toast { border-radius:999px; background:var(--surface); color:var(--text); --toast-bg:var(--surface); --toast-text:var(--text); box-shadow:0 1px 2px rgba(0,0,0,.08),0 12px 32px rgba(0,0,0,.16) } .v-casa .toast u { color:var(--link); text-decoration:none }`,
  v: [
    {
      id: 'a',
      n: 'Sistema',
      swap: 'è la versione rifinita, di riferimento per le altre tre',
      d: 'La scheda 11 rimessa in ordine: barra laterale che galleggia, tre tessere per gli appartamenti, elenchi raggruppati, pulsante blu a capsula, icone a tratto sottile. Il passero è in Linea viva con il petto blu.',
    },
    {
      id: 'b',
      n: 'Tessere',
      swap: 'navigazione in alto a capsula, appartamenti e cose da fare come tessere, icone piene nel loro riquadro, carattere Figtree, accento indaco, il pulsante principale diventa una tessera',
      d: "Tutto è una tessera, come nell'app Casa: tre appartamenti, una tessera piena «Da rivedere» che fa da pulsante principale, e le cose da fare a griglia. La barra laterale sparisce: la navigazione è una capsula in alto.",
      c: {
        nav: 'top',
        apt: 'tile',
        ico: 'solid',
        leadFam: 'solid',
        mk: 'soft',
        lab: 'pill',
        aptLab: 'plain',
        rowLead: 'cat',
        catFam: 'solid',
        bird: 'geo',
        cta: false,
        icoTile: true,
        chev: false,
        aptTail: `<a class="a go"><div class="hd"><span class="ld">${icon('inbox', 'solid', 22)}</span><h3>Da rivedere</h3></div><div class="sa"><span class="v num">3</span></div><div class="stt">1 bolletta e 2 bonifici da confermare</div><div class="rg"><span class="k">Rivedi</span>${icon('arrow', 'round', 18)}</div></a>`,
      },
      light: {
        primary: '#4B4FD6',
        'primary-press': '#3A3EB0',
        link: '#4347C8',
        focus: '#4B4FD6',
        'nav-on-bg': '#E4E5FB',
        'mk-acc': '#4B4FD6',
        sunken: '#ECEDF4',
        'f-ui': SANS('Figtree'),
        'f-title': SANS('Figtree'),
        'r-l': '22px',
        'r-cat': '10px',
        'w-title': '750',
      },
      dark: {
        primary: '#8E92FF',
        'primary-press': '#A9ACFF',
        'on-primary': '#0B0B14',
        link: '#A5A8FF',
        focus: '#A5A8FF',
        'nav-on-bg': '#262859',
        'mk-acc': '#8E92FF',
      },
      css: `
.v-casa-b .bd { display:block; padding:10px 10px 0 } .v-casa-b .bd.sh2 { padding:26px 32px 30px }
.v-casa-b .nv { width:max-content; margin:0 auto; border-radius:999px; padding:6px 8px 6px 18px } .v-casa-b .nv a { border-radius:999px; min-height:34px } .v-casa-b .nv .sp { display:none } .v-casa-b .nv .br { font-size:17px; padding-right:14px }
.v-casa-b .mn { padding:18px 22px 24px }
.v-casa-b .ap { grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px }
.v-casa-b .a { border-radius:26px; padding:16px; grid-template-columns:1fr; grid-template-areas:"hd" "sa" "st" "rg" }
.v-casa-b .a .hd { flex-direction:column; align-items:flex-start; gap:12px } .v-casa-b .a .ld { width:44px; height:44px; border-radius:13px; background:color-mix(in srgb,var(--primary) 13%,var(--surface)); color:var(--primary); --ico-bg:color-mix(in srgb,var(--primary) 13%,var(--surface)) }
.v-casa-b .a .po { position:absolute; top:18px; right:16px }
.v-casa-b .a .sa { border:0; padding:0; margin-top:6px } .v-casa-b .a .sa .k { display:none } .v-casa-b .a .stt { margin-top:8px }
.v-casa-b .a .rg { border:0; padding:0; text-align:left; display:flex; justify-content:space-between; align-items:center; margin-top:14px } .v-casa-b .a .dots { margin:0 }
.v-casa-b .a.go { background:var(--primary); color:var(--on-primary); box-shadow:none } .v-casa-b .a.go .ld { background:color-mix(in srgb,var(--on-primary) 18%,transparent); color:var(--on-primary); --ico-bg:var(--primary) }
.v-casa-b .a.go .stt { font-size:13.5px; opacity:.92; line-height:1.3 } .v-casa-b .a.go .k { color:inherit; font-size:15px; font-weight:650 } .v-casa-b .a.go .v { font-size:30px }
.v-casa-b .td .ls { display:grid; grid-template-columns:1fr 1fr; gap:12px; background:none; box-shadow:none; padding:0 }
.v-casa-b .td .ls li { background:var(--surface); border-radius:20px; padding:14px; border:0; box-shadow:var(--shadow); grid-template-columns:auto minmax(0,1fr) auto; row-gap:12px; align-items:start }
.v-casa-b .td .ls li > div { grid-column:2 / -1 } .v-casa-b .td .ls li > .lb { grid-column:1 / 3; justify-self:start } .v-casa-b .td .ls li b { white-space:normal; line-height:1.25 }
.v-casa-b .cat { --cat-bg:color-mix(in srgb,var(--primary) 13%,var(--surface)); --cat-ink:var(--primary); width:34px; height:34px }`,
    },
    {
      id: 'c',
      n: 'Grafite',
      swap: 'barra laterale piena e fissa, appartamenti in righe di tabella, densità alta, pulsante grafite a rettangolo, segni di stato a contorno, passero a sagoma piena',
      d: "La versione da strumento di lavoro, come Finder o Mail con l'accento grafite: contenuto bianco, barra laterale grigia, niente ombre. Gli appartamenti sono righe di una tabella, così ne stanno dieci dove prima ne stavano tre.",
      c: {
        apt: 'row',
        ico: 'round',
        mk: 'line',
        lab: 'plain',
        posti: 'ink',
        bird: 'sagoma',
        lead: 'none',
        aptHead:
          '<span>Appartamento</span><span>Stato</span><span>In regola</span><span>Saldo di cassa</span>',
      },
      light: {
        bg: '#FFFFFF',
        sunken: '#F0F0F2',
        rule: '#E3E3E6',
        primary: '#1D1D1F',
        'primary-press': '#000000',
        link: '#0058B0',
        focus: '#0058B0',
        'nav-bg': '#EDEDF0',
        'nav-solid': '#EDEDF0',
        'nav-on-bg': '#D6D6DB',
        'mk-acc': '#1D1D1F',
        'r-s': '6px',
        'r-m': '7px',
        'r-l': '10px',
        'r-btn': '8px',
        shadow: 'none',
        'ls-bd': '1px solid var(--rule)',
      },
      dark: {
        bg: '#1E1E20',
        surface: '#1E1E20',
        sunken: '#2A2A2D',
        rule: '#343437',
        'nav-bg': '#28282B',
        'nav-solid': '#28282B',
        'nav-on-bg': '#3A3A3E',
        primary: '#F5F5F7',
        'on-primary': '#1D1D1F',
        'primary-press': '#D0D0D4',
        link: '#6CB4FF',
        focus: '#6CB4FF',
        'mk-ink': '#F5F5F7',
        'mk-acc': '#F5F5F7',
        shadow: 'none',
      },
      css: `
.v-casa-c .bd { padding:0; column-gap:0 } .v-casa-c .bd.sh2 { padding:22px 28px 28px }
.v-casa-c .nv { border-radius:0; box-shadow:none; border-right:1px solid var(--rule); padding:14px 10px } .v-casa-c .nv a { min-height:30px; font-size:13.5px }
.v-casa-c .mn { padding:16px 28px 26px; gap:18px } .v-casa-c .tb .sel, .v-casa-c .tb .srch { box-shadow:none; border:1px solid var(--rule); min-height:30px }
.v-casa-c .hl h1 { font-size:26px } .v-casa-c .btn { min-height:36px; font-size:14px; padding:0 16px }
.v-casa-c .ap { grid-template-columns:1fr; gap:0; border:1px solid var(--rule); border-radius:10px; padding:0 14px }
.v-casa-c .aph, .v-casa-c .a { display:grid; grid-template-columns:1.1fr 1.5fr 1.3fr .9fr; column-gap:12px; align-items:center }
.v-casa-c .aph { font-size:12px; color:var(--muted); font-weight:600; padding:8px 0 } .v-casa-c .aph span:last-child { text-align:right }
.v-casa-c .a { background:none; box-shadow:none; border-radius:0; padding:9px 0; grid-template-areas:"hd st rg sa"; border-top:1px solid var(--rule) }
.v-casa-c .a .stt, .v-casa-c .a .sa, .v-casa-c .a .rg { margin:0; border:0; padding:0 } .v-casa-c .a .sa { text-align:right } .v-casa-c .a .sa .k { display:none } .v-casa-c .a .sa .v { font-size:15.5px; margin:0 }
.v-casa-c .a .rg { display:flex; gap:10px; align-items:center; text-align:left } .v-casa-c .a .rg .k { color:var(--text); font-size:13.5px } .v-casa-c .a .dots { margin:0 } .v-casa-c .a h3 { font-size:15px } .v-casa-c .a .po { margin-left:10px }
.v-casa-c .ls li { padding:9px 0 } .v-casa-c .tw { box-shadow:none; border:1px solid var(--rule); border-radius:10px }
.v-casa-c .toast { border-radius:10px; border:1px solid var(--rule) }`,
    },
    {
      id: 'd',
      n: 'Diario',
      swap: 'titoli in serif Newsreader, prima le cose da fare e poi gli appartamenti in colonna, fondo bianco caldo, accento blu inchiostro, icone con campitura, etichette a pillola, passero a penna',
      d: "Il registro di casa invece del cruscotto: la pagina si apre su quello che c'è da fare oggi, scritto grande, e gli appartamenti stanno di lato come schede. I titoli sono in serif, come in un'app di lettura.",
      c: {
        lay: 'feed',
        ico: 'duo',
        mk: 'fill',
        lab: 'pill',
        aptLab: 'pill',
        bird: 'penna',
        rowLead: 'mark',
      },
      light: {
        bg: '#F7F5F0',
        sunken: '#EEEBE4',
        rule: '#E6E2D9',
        'rule-strong': '#CFC9BC',
        text: '#1F1E1C',
        muted: '#625E57',
        primary: '#2B4A8B',
        'primary-press': '#1F376B',
        link: '#2B4A8B',
        focus: '#2B4A8B',
        'nav-bg': 'rgba(255,255,255,.82)',
        'nav-solid': '#FBFAF8',
        'nav-on-bg': '#E3E8F3',
        'mk-ink': '#1F1E1C',
        'mk-acc': '#2B4A8B',
        'f-title': SERIF('Newsreader'),
        'w-title': '500',
        'fs-h1': '44px',
        'ls-title': '-.015em',
        'f-h2': SERIF('Newsreader'),
        'w-h2': '500',
        'fs-h2': '25px',
        'f-h3': SERIF('Newsreader'),
        'w-h3': '500',
        'fs-h3': '24px',
        'ls-h3': '-.01em',
      },
      dark: {
        bg: '#151412',
        surface: '#201F1C',
        sunken: '#2A2925',
        rule: '#35332E',
        'rule-strong': '#4A4740',
        text: '#F0ECE4',
        muted: '#ABA69C',
        primary: '#9DB4E6',
        'on-primary': '#12161F',
        'primary-press': '#B7C8EE',
        link: '#A9BEEC',
        focus: '#A9BEEC',
        'nav-bg': 'rgba(40,39,35,.85)',
        'nav-solid': '#262522',
        'nav-text': '#F0ECE4',
        'nav-muted': '#ABA69C',
        'nav-on-bg': '#2B3346',
        'nav-on-text': '#F0ECE4',
        'mk-ink': '#F0ECE4',
        'mk-acc': '#9DB4E6',
      },
      css: `
.v-casa-d .lo { grid-template-columns:minmax(0,1.55fr) minmax(0,1fr); gap:28px } .v-casa-d .st1 { display:flex; flex-direction:column; gap:26px }
.v-casa-d .ap { grid-template-columns:1fr; gap:14px; margin-top:42px }
.v-casa-d .td .ls { background:none; box-shadow:none; padding:0; display:flex; flex-direction:column; gap:10px }
.v-casa-d .td .ls li { background:var(--surface); border-radius:18px; padding:15px 18px; border:0; box-shadow:var(--shadow) } .v-casa-d .td .ls li b { font-size:15.5px; white-space:normal }
.v-casa-d .k-type .t1 { font-weight:500 }`,
    },
  ],
});
