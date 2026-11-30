/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
/* Terrazzo (stile nuovo) */
// Chip colours stay away from the status hues: bone, slate, lilac-grey, anthracite, a little brass.
const TZ_L = terrazzo(
  7,
  '#E6E3DD',
  ['#F8F6F1', '#F8F6F1', '#8E98A8', '#B9B4C4', '#4A4B50', '#A8915F', '#CFCBC2'],
  190,
);
const TZ_D = terrazzo(
  11,
  '#2C2D31',
  ['#E9E6DF', '#8E98A8', '#6E6A7C', '#17181A', '#A8915F', '#55565C'],
  180,
);
const PAL_L = palladiana(
  5,
  520,
  170,
  11,
  4,
  ['#F8F6F1', '#E2DED6', '#C9CED6', '#B9B4C4', '#8E98A8', '#D8D2C4'],
  '#A8915F',
);
const PAL_D = palladiana(
  5,
  520,
  170,
  11,
  4,
  ['#3A3B40', '#4A4B50', '#55606F', '#5E5A6C', '#2A2B2F', '#6A6455'],
  '#A8915F',
);
VESTI.push({
  id: 'terrazzo',
  n: 'Terrazzo',
  isNew: true,
  idea: "Il pavimento alla veneziana come veste: lastre di pietra chiara separate da sottili giunti d'ottone, il seminato di scaglie solo nelle fasce dove non c'è testo, titoli in un geometrico razionalista. Il passero è intarsiato, pezzo per pezzo.",
  changed: [
    '<b>Perché può piacerti</b>: è di casa tua (il terrazzo è veneto), ha la geometria del passero in Geometria italiana e la calma delle vesti di carta, ma con una materia diversa da tutte le altre.',
    '<b>Perché non stanca</b>: i colori sono quelli della pietra, quasi neutri. Il seminato occupa poco e non sta mai sotto un testo o un importo.',
    "<b>Niente riquadri né ombre</b>: la pagina è un pavimento di lastre accostate. A separarle è solo un giunto d'ottone da 1 px, come nei pavimenti veri.",
    'Le scaglie non usano verde, ocra o rosso: quei colori restano agli stati. Il disegno del seminato è generato, sempre uguale, e pesa pochi kilobyte.',
    "Titoli e testo in Jost, un geometrico che ricorda le insegne italiane degli anni Trenta, cioè l'epoca di molti di questi pavimenti.",
  ],
  c: {
    nav: 'side',
    apt: 'slab',
    ico: 'solid',
    mk: 'fill',
    lab: 'ink',
    posti: 'sq',
    bird: 'intarsio',
    birdNav: 44,
    lead: 'none',
    btnArrow: true,
    acIcon: 'arrow',
    chev: false,
    rowLead: 'mark',
    toastMono: true,
  },
  light: {
    bg: '#ECEAE6',
    surface: '#F7F6F3',
    sunken: '#E0DDD6',
    rule: '#C9B992',
    'rule-strong': '#9C8455',
    brass: '#9C8455',
    text: '#26272B',
    muted: '#5D5E66',
    primary: '#26272B',
    'primary-press': '#000000',
    'on-primary': '#F7F6F3',
    link: '#26272B',
    focus: '#7A6537',
    'nav-bg': '#2C2D31',
    'nav-text': '#F1EFEA',
    'nav-muted': '#A9A8A6',
    'nav-on-bg': '#3E3F45',
    'nav-on-text': '#FFFFFF',
    'nav-ct-bg': '#C2A66E',
    'nav-ct-text': '#26272B',
    ok: '#2F5D3A',
    'ok-fill': '#3E7A4C',
    'ok-bg': '#DDE8DB',
    todo: '#6F4700',
    'todo-fill': '#C77700',
    'todo-bg': '#F3E3C4',
    late: '#8E2A1C',
    'late-fill': '#B93A28',
    'late-bg': '#F2DAD3',
    ref: '#3D4A63',
    'ref-fill': '#5A6A8A',
    'ref-bg': '#DFE3EA',
    'mk-ink': '#26272B',
    'mk-acc': '#C98B7A',
    'mk-acc2': '#7C8AA0',
    'f-ui': SANS('Jost'),
    'f-title': SANS('Jost'),
    'w-title': '500',
    'fs-h1': '40px',
    'ls-title': '-.01em',
    'w-h3': '500',
    'fs-h3': '26px',
    'ls-h3': '0',
    'w-h2': '500',
    'fs-h2': '13px',
    'ls-h2': '.14em',
    'w-num': '500',
    'ls-num': '-.01em',
    'fs-saldo': '34px',
    'w-row': '500',
    'w-btn': '500',
    'w-brand': '500',
    'r-s': '0',
    'r-m': '0',
    'r-l': '0',
    'r-btn': '0',
    'r-seg': '0',
    'seg-shadow': 'none',
    'toast-bg': '#26272B',
    'toast-text': '#F7F6F3',
  },
  dark: {
    bg: '#1E1F22',
    surface: '#26272B',
    sunken: '#18191B',
    rule: '#5C5038',
    'rule-strong': '#C2A66E',
    brass: '#C2A66E',
    text: '#F1EFEA',
    muted: '#A9A8A6',
    primary: '#F1EFEA',
    'primary-press': '#D6D3CC',
    'on-primary': '#1E1F22',
    link: '#F1EFEA',
    focus: '#C2A66E',
    'nav-bg': '#141517',
    'nav-text': '#F1EFEA',
    'nav-muted': '#A9A8A6',
    'nav-on-bg': '#2B2C30',
    'nav-on-text': '#FFFFFF',
    'nav-ct-bg': '#C2A66E',
    'nav-ct-text': '#1E1F22',
    ok: '#9CCBA6',
    'ok-fill': '#9CCBA6',
    'ok-bg': '#1F2E23',
    todo: '#E3B866',
    'todo-fill': '#E3B866',
    'todo-bg': '#33291A',
    late: '#F09A8A',
    'late-fill': '#F09A8A',
    'late-bg': '#3A211C',
    ref: '#B5C0D6',
    'ref-fill': '#8E9BB5',
    'ref-bg': '#252B36',
    'mk-ink': '#F1EFEA',
    'mk-acc': '#D9A090',
    'mk-acc2': '#8FA0BA',
    'toast-bg': '#F1EFEA',
    'toast-text': '#1E1F22',
  },
  css: `
.v-terrazzo { font-size:15.5px; --tz:${TZ_L}; --tzn:${TZ_D} } .v-terrazzo[data-theme=dark] { --tz:${TZ_D} }
.v-terrazzo .bd, .v-terrazzo .kit { border-radius:0 }
.v-terrazzo .nv { padding:0 0 14px; gap:0 } .v-terrazzo .nv .br { display:block; padding:0 0 8px; letter-spacing:.2em; text-transform:uppercase; font-size:15px }
.v-terrazzo .nv .bm { display:flex; align-items:center; height:84px; padding-left:16px; background-image:var(--tzn); border-bottom:1px solid var(--brass) }
.v-terrazzo .nv .bm svg { width:54px; height:54px; padding:5px; background:#F7F6F3; box-shadow:0 0 0 1px var(--brass); --mk-ink:#26272B; --mk-acc:#C98B7A; --mk-acc2:#7C8AA0; --mk-bg:#F7F6F3; --brass:#9C8455 }
.v-terrazzo .nv .br > span:last-child { display:block; padding:16px 18px 6px } .v-terrazzo .nv a { border-radius:0; padding:0 18px; min-height:38px } .v-terrazzo .nv .sec { padding:16px 18px 6px; letter-spacing:.14em; color:#C2A66E } .v-terrazzo .nv .ct { border-radius:0 }
.v-terrazzo .nv a { --ico-bg:var(--nav-bg) } .v-terrazzo .nv a.on { --ico-bg:var(--nav-on-bg) }
.v-terrazzo .mn { padding:0; gap:0 } .v-terrazzo .mn::before { content:""; height:20px; background-image:var(--tz); border-bottom:1px solid var(--rule) }
.v-terrazzo .mn > * { padding:16px 30px; border-bottom:1px solid var(--rule) } .v-terrazzo .mn > *:last-child { border-bottom:0 }
.v-terrazzo .tb .sel, .v-terrazzo .tb .srch { border:0; background:none; padding:0 } .v-terrazzo .tb .srch { border-bottom:1px solid var(--rule); min-height:32px } .v-terrazzo .tb kbd, .v-terrazzo .tb .us i, .v-terrazzo .av { border-radius:0 }
.v-terrazzo .hl { padding:24px 30px } .v-terrazzo .hl h1 { letter-spacing:-.01em }
.v-terrazzo .btn.pri { min-height:50px; padding:0 22px; letter-spacing:.14em; text-transform:uppercase; font-size:13px; gap:16px; box-shadow:inset 0 0 0 3px var(--primary),inset 0 0 0 4px var(--brass) } .v-terrazzo .btn.pri.is-hover, .v-terrazzo .btn.pri.is-press { box-shadow:inset 0 0 0 3px var(--primary-press),inset 0 0 0 4px var(--brass) }
.v-terrazzo .btn.sec { border-color:var(--brass); background:none; letter-spacing:.1em; text-transform:uppercase; font-size:13px } .v-terrazzo .btn.txt { letter-spacing:.1em; text-transform:uppercase; font-size:13px }
.v-terrazzo .ap { gap:0; padding:0 } .v-terrazzo .a { padding:22px 30px; grid-template-columns:1fr auto; grid-template-areas:"hd hd" "sa sa" "st st" "rg rg" } .v-terrazzo .a + .a { border-left:1px solid var(--rule) }
.v-terrazzo .a h3 { letter-spacing:.01em } .v-terrazzo .a .po { display:none } .v-terrazzo .a .sa { margin-top:10px } .v-terrazzo .a .sa .k, .v-terrazzo .a .rg .k { font-size:11px; letter-spacing:.14em; text-transform:uppercase }
.v-terrazzo .a .stt { margin-top:12px } .v-terrazzo .a .rg { margin-top:16px; border-top:1px solid var(--rule); padding-top:12px; display:flex; justify-content:space-between; align-items:center; text-align:left } .v-terrazzo .a .dots { margin:0; gap:4px }
.v-terrazzo .p-sq { background:var(--brass); width:10px; height:10px; rotate:45deg } .v-terrazzo .p-sq.bad { background:none; box-shadow:inset 0 0 0 1.6px var(--late) }
.v-terrazzo .lo { gap:0; padding:0 } .v-terrazzo .lo > * { padding:20px 30px 24px } .v-terrazzo .lo > * + * { border-left:1px solid var(--rule) }
.v-terrazzo .sx h2 { text-transform:uppercase } .v-terrazzo .ls { background:none; padding:0 } .v-terrazzo .ls li b { font-size:15.5px } .v-terrazzo .ac { letter-spacing:.1em; text-transform:uppercase; font-size:12px; font-weight:500 }
.v-terrazzo .seg { background:none; padding:0; gap:16px } .v-terrazzo .seg span { padding:2px 0; letter-spacing:.1em; text-transform:uppercase; font-size:12px } .v-terrazzo .seg .on { background:none; box-shadow:0 2px 0 var(--brass) }
.v-terrazzo .cat { border-radius:0; background:none; width:24px; --cat-ink:var(--text); --ico-bg:var(--bg) }
.v-terrazzo .tabs span { letter-spacing:.1em; text-transform:uppercase; font-size:12px } .v-terrazzo .tabs .on { box-shadow:0 2px 0 var(--brass) }
.v-terrazzo .t th { letter-spacing:.14em; text-transform:uppercase; font-size:10.5px; border-bottom:1px solid var(--brass) } .v-terrazzo .t .tot td, .v-terrazzo .bl .tot { border-top:1px solid var(--brass) } .v-terrazzo .t td.num b, .v-terrazzo .t .tot td { font-weight:500 } .v-terrazzo .bl .tot b, .v-terrazzo .bl .tot .num { font-weight:500 }
.v-terrazzo .toast { box-shadow:inset 0 0 0 3px var(--toast-bg),inset 0 0 0 4px #A8915F, 0 10px 24px -12px rgba(0,0,0,.5); padding:11px 20px 11px 14px } .v-terrazzo .toast .tm { color:var(--toast-text) }
.v-terrazzo .fd .in { border-color:var(--brass); background:none } .v-terrazzo .perch { border-radius:0; height:3px } .v-terrazzo .perch i { border-radius:0; background:var(--brass) }
.v-terrazzo .brd .lk { letter-spacing:.2em; text-transform:uppercase; font-size:22px; gap:14px } .v-terrazzo .brd .lk .bm { background-image:var(--tz); padding:8px; box-shadow:0 0 0 1px var(--brass) } .v-terrazzo .brd .lk .bm svg { background:var(--surface); padding:4px; width:52px; height:52px } .v-terrazzo .k-bird { --mk-bg:var(--surface) }
.v-terrazzo .k-type .t1, .v-terrazzo .k-type .t2 { font-weight:500 } .v-terrazzo .chip i { border-radius:0 }`,
  v: [
    {
      id: 'a',
      n: 'Seminato',
      swap: 'è la versione di base di questo stile',
      d: "Barra laterale in terrazzo scuro con il passero intarsiato su una piastrella chiara, tre lastre per gli appartamenti divise da giunti d'ottone, una fascia sottile di seminato in testa alla pagina. I posti in regola sono piccole tessere d'ottone.",
    },
    {
      id: 'b',
      n: 'Palladiana',
      swap: "navigazione in alto su una lastra unica, una soglia di palladiana (pezzi grandi di pietra con la fuga d'ottone) accanto al saldo totale, appartamenti in righe a sinistra e cose da fare a destra, pulsante blu oltremare, pietra più chiara",
      d: 'La versione più luminosa: niente barra scura, la navigazione è una lastra chiara in alto. In testa una soglia di palladiana, il pavimento a pezzi grandi e irregolari, fa da immagine accanto al saldo. Gli appartamenti scendono in colonna come gradini.',
      c: {
        nav: 'top',
        lay: 'feed',
        hero: true,
        heroArt: `<span class="pl">${PAL_L}</span><span class="pd">${PAL_D}</span>`,
        birdNav: 34,
      },
      light: {
        bg: '#F3F1EC',
        surface: '#FBFAF7',
        sunken: '#E7E4DD',
        primary: '#243B7A',
        'primary-press': '#172A5C',
        'on-primary': '#FFFFFF',
        link: '#243B7A',
        focus: '#243B7A',
        'nav-bg': '#FBFAF7',
        'nav-text': '#26272B',
        'nav-muted': '#5D5E66',
        'nav-on-bg': '#E7E4DD',
        'nav-on-text': '#26272B',
        'nav-ct-bg': '#243B7A',
        'nav-ct-text': '#FFFFFF',
        'hero-bg': 'transparent',
        'hero-bd': '0',
        'fs-hero': '54px',
        'w-hero': '500',
        'ls-hero': '-.015em',
        'fs-saldo': '28px',
      },
      dark: {
        primary: '#AFC0F2',
        'primary-press': '#C5D2F7',
        'on-primary': '#12151E',
        link: '#B9C8F4',
        focus: '#C2A66E',
        'nav-bg': '#26272B',
        'nav-text': '#F1EFEA',
        'nav-muted': '#A9A8A6',
        'nav-on-bg': '#3A3B40',
        'nav-on-text': '#FFFFFF',
        'nav-ct-bg': '#AFC0F2',
        'nav-ct-text': '#12151E',
        'hero-bg': 'transparent',
      },
      css: `
.v-terrazzo-b .nv { padding:0 30px 0 0; border-bottom:1px solid var(--rule); align-items:stretch; gap:0 } .v-terrazzo-b .nv .br { display:flex; align-items:center; gap:14px; padding:0 26px 0 0; font-size:14px }
.v-terrazzo-b .nv .bm { height:56px; width:64px; padding:0; justify-content:center; background-image:var(--tz); border-bottom:0; border-right:1px solid var(--rule) } .v-terrazzo-b .nv .bm svg { width:42px; height:42px; padding:3px }
.v-terrazzo-b .nv .br > span:last-child { padding:0 } .v-terrazzo-b .nv a { padding:0 14px; min-height:56px; --ico-bg:var(--nav-bg) } .v-terrazzo-b .nv a.on { box-shadow:inset 0 -2px 0 var(--brass); background:none }
.v-terrazzo-b .mn::before { display:none } .v-terrazzo-b .hero { padding:0; grid-template-columns:minmax(0,1fr) 46%; gap:0; border-radius:0 } .v-terrazzo-b .hero .hb { padding:22px 30px } .v-terrazzo-b .hero .k { letter-spacing:.14em }
.v-terrazzo-b .hero .art { border-left:1px solid var(--rule); position:relative; min-height:150px; overflow:hidden } .v-terrazzo-b .pal { position:absolute; inset:0; width:100%; height:100% }
.v-terrazzo-b .pd, .v-terrazzo-b[data-theme=dark] .pl { display:none } .v-terrazzo-b[data-theme=dark] .pd { display:block }
.v-terrazzo-b .lo { grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) } .v-terrazzo-b .lo .ap { order:-1; grid-template-columns:1fr; padding:0; border-left:0 } .v-terrazzo-b .lo .st1 { border-left:1px solid var(--rule); display:flex; flex-direction:column; gap:26px }
.v-terrazzo-b .a { padding:18px 30px; grid-template-areas:"hd sa" "st rg"; align-items:center } .v-terrazzo-b .a + .a { border-left:0; border-top:1px solid var(--rule) }
.v-terrazzo-b .a .sa { margin:0; text-align:right } .v-terrazzo-b .a .sa .k { display:none } .v-terrazzo-b .a .stt { margin-top:8px } .v-terrazzo-b .a .rg { margin:8px 0 0; border:0; padding:0; gap:10px; justify-content:flex-end } .v-terrazzo-b .a .rg .k { display:none }
.v-terrazzo-b .btn.pri { box-shadow:inset 0 0 0 3px var(--primary),inset 0 0 0 4px color-mix(in srgb,var(--on-primary) 55%,transparent) }`,
    },
  ],
});
