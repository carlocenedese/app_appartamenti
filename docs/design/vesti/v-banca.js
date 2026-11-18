/* Banca moderna (scheda 15) */
const BANCA_CATS = `
.v-banca .cat[data-c=bolt] { --cat-bg:#EDE9FE; --cat-ink:#6D28D9 } .v-banca .cat[data-c=flame] { --cat-bg:#DDF3F1; --cat-ink:#0F766E } .v-banca .cat[data-c=drop] { --cat-bg:#E0ECFF; --cat-ink:#1D4ED8 }
.v-banca .cat[data-c=wifi] { --cat-bg:#FCE7F3; --cat-ink:#BE185D } .v-banca .cat[data-c=bin] { --cat-bg:#F1ECE2; --cat-ink:#6B5B3E } .v-banca .cat[data-c=building] { --cat-bg:#EEF0F3; --cat-ink:#475467 }
.v-banca .cat[data-c=home] { --cat-bg:#E8EAFD; --cat-ink:#3730A3 } .v-banca .cat[data-c=scale], .v-banca .cat[data-c=doc] { --cat-bg:#E6F1F7; --cat-ink:#0B5C8A }
.v-banca[data-theme=dark] .cat { --cat-bg:color-mix(in srgb,var(--cat-ink) 22%,var(--surface)) }
.v-banca[data-theme=dark] .cat[data-c=bolt] { --cat-ink:#C4B5FD } .v-banca[data-theme=dark] .cat[data-c=flame] { --cat-ink:#5EEAD4 } .v-banca[data-theme=dark] .cat[data-c=drop] { --cat-ink:#93C5FD } .v-banca[data-theme=dark] .cat[data-c=wifi] { --cat-ink:#F9A8D4 }
.v-banca[data-theme=dark] .cat[data-c=bin] { --cat-ink:#D6C7A1 } .v-banca[data-theme=dark] .cat[data-c=building] { --cat-ink:#CBD5E1 } .v-banca[data-theme=dark] .cat[data-c=home] { --cat-ink:#A5B4FC } .v-banca[data-theme=dark] .cat[data-c=scale] { --cat-ink:#7DD3FC }`;
VESTI.push(
  { id: 'banca', n: 'Banca moderna', src: '15',
    idea: "La fiducia di una banca con la chiarezza delle app fintech: un saldo grande in testa, gli appartamenti presentati come conti, grafici sottili, un colore proprio per ogni tipo di spesa.",
    changed: [
      "<b>Il passero entra come sigillo tondo</b> (Stemma in negativo) al posto del quadrato con le tre barre: marchio nella barra blu notte, attesa e conferma.",
      "<b>Il grafico del flusso di cassa è segnato come esempio</b>: oggi il back-end non dà entrate e uscite per mese. Una variazione (Filigrana) ne fa a meno.",
      "La voce attiva del menu non ha più la barretta colorata a sinistra: basta il fondo più chiaro.",
      "Le forme degli stati sono quelle comuni a tutte le vesti. Il nome è Robin.",
    ],
    c: { nav: 'side', hero: true, apt: 'account', lead: 'initial', ico: 'round', mk: 'fill', lab: 'pill', rowLead: 'cat', acIcon: 'arrow', posti: 'ink', bird: 'negativo', btnArrow: true, icoTile: true, chev: false, toastMono: false },
    light: { bg: '#F5F6F8', surface: '#FFFFFF', sunken: '#F0F2F5', rule: '#E4E7EC', 'rule-strong': '#C9CED8', text: '#101828', muted: '#556070',
      primary: '#4338CA', 'primary-press': '#3730A3', 'on-primary': '#FFFFFF', link: '#4338CA', focus: '#4338CA',
      'nav-bg': '#0E1A2E', 'nav-text': '#E8ECF4', 'nav-muted': '#9AA6BD', 'nav-on-bg': '#1B2944', 'nav-on-text': '#FFFFFF',
      ok: '#16653F', 'ok-fill': '#1F8A54', 'ok-bg': '#E7F4EC', todo: '#7A4B00', 'todo-fill': '#C98500', 'todo-bg': '#FBF0D9', late: '#A3201A', 'late-fill': '#C4271F', 'late-bg': '#FBE7E5', ref: '#3F4A5C', 'ref-fill': '#56627A', 'ref-bg': '#ECEEF2',
      'mk-ink': '#4338CA', 'mk-acc': '#FFFFFF', 'f-ui': SANS('Inter'), 'f-title': SANS('Inter'), 'w-title': '650', 'fs-h1': '28px', 'fs-hero': '52px',
      'hero-bg': 'linear-gradient(110deg,#FFFFFF 45%,#ECEDFC)', 'r-s': '8px', 'r-m': '10px', 'r-l': '14px', 'r-btn': '24px', 'toast-bg': '#101828', 'toast-text': '#FFFFFF' },
    dark: { bg: '#0B1220', surface: '#141C2E', sunken: '#1A2438', rule: '#243049', 'rule-strong': '#3A4868', text: '#E6E9F0', muted: '#9BA5B8',
      primary: '#8E95FF', 'primary-press': '#A9AEFF', 'on-primary': '#0B1220', link: '#A5ABFF', focus: '#A5ABFF',
      'nav-bg': '#070C16', 'nav-text': '#E6E9F0', 'nav-muted': '#9BA5B8', 'nav-on-bg': '#1A2440', 'nav-on-text': '#FFFFFF',
      ok: '#7BD3A2', 'ok-fill': '#4CC38A', 'ok-bg': '#12301F', todo: '#F2C66D', 'todo-fill': '#E6B24A', 'todo-bg': '#332811', late: '#FF8A80', 'late-fill': '#F0635A', 'late-bg': '#3A1917', ref: '#B7C2D6', 'ref-fill': '#8E9BB5', 'ref-bg': '#1F283A',
      'mk-ink': '#8E95FF', 'mk-acc': '#0B1220', 'hero-bg': 'linear-gradient(110deg,#141C2E 45%,#1C2348)', 'toast-bg': '#E6E9F0', 'toast-text': '#0B1220' },
    css: BANCA_CATS + `
.v-banca .nv { padding:18px 12px } .v-banca .nv .br { --mk-ink:#8E95FF; --mk-acc:#0E1A2E }
.v-banca .a { background:var(--surface); border:1px solid var(--rule); border-radius:14px; padding:16px; grid-template-columns:1fr auto; grid-template-areas:"hd st" "sa xt" "rg rg" }
.v-banca .a .ld.in { border-radius:50%; width:34px; height:34px } .v-banca .a .po { display:none } .v-banca .a .stt { margin:0; align-self:center }
.v-banca .a .sa { margin-top:16px } .v-banca .a .xt { align-self:end; padding-bottom:2px }
.v-banca .a .rg { margin-top:14px; text-align:left; display:flex; gap:10px; align-items:center } .v-banca .a .rg .k { color:var(--text); font-size:13px; font-weight:500; white-space:nowrap } .v-banca .a .dots { margin:0 }
.v-banca .a .nx { display:none }
.v-banca .ls, .v-banca .tw { border:1px solid var(--rule) } .v-banca .tw { background:var(--surface); border-radius:14px; padding:4px 8px 8px } .v-banca .tw tr:last-child td { border-bottom:0 }
.v-banca .t th { font-size:11px; letter-spacing:.08em; text-transform:uppercase }
.v-banca .toast .tm { --mk-ink:#8E95FF; --mk-acc:var(--toast-bg) }`,
    v: [
      { id: 'a', n: 'Indaco', swap: 'è la versione rifinita, di riferimento per le altre tre',
        d: "La scheda 15 rimessa in ordine: barra blu notte, saldo totale con il flusso di cassa, tre conti con l'andamento, tondi colorati per luce, gas, acqua e internet, pulsante indaco a pillola." },
      { id: 'b', n: 'Private', swap: "titoli e saldo in serif Newsreader, fondo avorio, filetti e sovrattitoli color oro, gli appartamenti come righe di un estratto conto al posto delle tre card, pulsante blu notte a rettangolo, niente grafico, segni di stato a contorno, passero in Linea viva con il petto oro",
        d: "L'incrocio con la tua prima preferita, la 01: carta avorio, inchiostro blu notte, un filo d'oro. Il saldo è scritto in serif come su un estratto conto stampato bene, e gli appartamenti sono tre righe con le cifre in colonna.",
        c: { hero: true, apt: 'row', lead: 'none', ico: 'thin', mk: 'line', lab: 'plain', rowLead: 'mark', acIcon: 'chev', posti: 'ink', bird: 'linea', btnArrow: false, icoTile: false, toastMono: true,
          heroArt: ' ', aptHead: '<span>Conto</span><span>Stato</span><span>In regola</span><span>Saldo di cassa</span>' },
        light: { bg: '#F7F3EA', surface: '#FFFDF8', sunken: '#F1EBDD', rule: '#E3DCCB', 'rule-strong': '#C9BFA8', text: '#1C2433', muted: '#545B68', primary: '#1F3A5F', 'primary-press': '#152A46', link: '#1F3A5F', focus: '#3D6FB6', gold: '#8C6C38',
          'nav-bg': '#15233A', 'nav-text': '#F2EBDD', 'nav-muted': '#A9B0BD', 'nav-on-bg': '#22365A', 'nav-on-text': '#FFFFFF', 'nav-ct-bg': '#B8965A', 'nav-ct-text': '#15233A',
          ok: '#2E6B47', 'ok-fill': '#2E6B47', 'ok-bg': '#E6EFE6', todo: '#7A5208', 'todo-fill': '#B07A16', 'todo-bg': '#F6EBCF', late: '#A3271C', 'late-fill': '#A3271C', 'late-bg': '#F7E2DE', ref: '#3F4A5C', 'ref-fill': '#56627A', 'ref-bg': '#E9EAEC',
          'mk-ink': '#1F3A5F', 'mk-acc': '#B8965A', 'f-title': SERIF('Newsreader'), 'w-title': '500', 'fs-h1': '40px', 'ls-title': '-.01em', 'f-hero': SERIF('Newsreader'), 'w-hero': '500', 'fs-hero': '60px', 'ls-hero': '-.015em',
          'f-h2': SERIF('Newsreader'), 'w-h2': '500', 'fs-h2': '24px', 'f-h3': SERIF('Newsreader'), 'w-h3': '500', 'fs-h3': '24px', 'ls-h3': '0',
          'hero-bg': 'transparent', 'hero-bd': '0', 'r-s': '3px', 'r-m': '4px', 'r-l': '6px', 'r-btn': '4px', 'toast-bg': '#15233A', 'toast-text': '#F2EBDD' },
        dark: { bg: '#0F1726', surface: '#172236', sunken: '#121C2D', rule: '#2A3852', 'rule-strong': '#3D4E6E', text: '#EDE6D8', muted: '#A7AEBA', primary: '#9DB8E3', 'on-primary': '#0F1726', 'primary-press': '#B8CCEC', link: '#A9C2EA', focus: '#C9A86A', gold: '#C9A86A',
          'nav-bg': '#0A101B', 'nav-on-bg': '#1A2740', ok: '#86CBA2', 'ok-fill': '#86CBA2', 'ok-bg': '#183327', todo: '#E6BE68', 'todo-fill': '#E6BE68', 'todo-bg': '#352B14', late: '#F29386', 'late-fill': '#F29386', 'late-bg': '#3A1D1D',
          'mk-ink': '#EDE6D8', 'mk-acc': '#C9A86A', 'hero-bg': 'transparent', 'toast-bg': '#EDE6D8', 'toast-text': '#0F1726' },
        css: `
.v-banca-b .nv .br { --mk-ink:#F2EBDD; --mk-acc:#B8965A; --mk-bg:#15233A; font-family:'Newsreader',Georgia,serif; font-weight:500; font-size:24px } .v-banca-b .nv .sec { color:#B8965A }
.v-banca-b .hero { padding:4px 0 18px; border-bottom:1px solid var(--gold); border-radius:0; grid-template-columns:1fr } .v-banca-b .hero .k { color:var(--gold) } .v-banca-b .hero .art { display:none }
.v-banca-b .ap { grid-template-columns:1fr; gap:0 }
.v-banca-b .aph, .v-banca-b .a { display:grid; grid-template-columns:1.1fr 1.4fr 1.2fr 1fr; column-gap:14px; align-items:center }
.v-banca-b .aph { font-size:11px; letter-spacing:.1em; text-transform:uppercase; color:var(--gold); font-weight:600; padding:0 0 8px; border-bottom:1px solid var(--rule) } .v-banca-b .aph span:last-child { text-align:right }
.v-banca-b .a { background:none; border:0; border-bottom:1px solid var(--rule); border-radius:0; padding:12px 0; grid-template-areas:"hd st rg sa" }
.v-banca-b .a .po { display:flex; margin-left:12px } .v-banca-b .a .sa { margin:0; text-align:right } .v-banca-b .a .sa .k { display:none } .v-banca-b .a .sa .v { font-size:20px; margin:0 } .v-banca-b .a .rg { margin:0 } .v-banca-b .a .xt { display:none }
.v-banca-b .ls, .v-banca-b .tw { border:0; background:none; padding:0; border-top:1px solid var(--gold); border-radius:0 } .v-banca-b .t .tot td, .v-banca-b .bl .tot { border-top:1px solid var(--gold) }
.v-banca-b .cat { background:none; width:22px; --cat-ink:var(--muted) } .v-banca-b .t th { color:var(--gold) } .v-banca-b .tabs .on { box-shadow:0 2px 0 var(--gold) }
.v-banca-b .seg { border-radius:4px } .v-banca-b .seg span { border-radius:3px } .v-banca-b .toast { border-radius:6px }` },
      { id: 'c', n: 'Sportello', swap: "navigazione in alto su una riga, niente barra scura, carattere Manrope, pulsante nero con accento blu elettrico solo su collegamenti e selezione, elenchi senza riquadro, tondi di categoria sostituiti da riquadri a contorno, etichette con il testo in inchiostro, passero geometrico nero",
        d: "La versione chiara e leggera, da banca solo digitale: tutto bianco, una riga di navigazione in alto, cifre grandi in Manrope. Il colore quasi sparisce: nero per agire, blu per i collegamenti, e i colori veri restano agli stati.",
        c: { nav: 'top', ico: 'round', mk: 'soft', lab: 'ink', bird: 'geo', barR: 6, toastMono: true },
        light: { bg: '#FFFFFF', sunken: '#F3F4F6', rule: '#E6E8EC', text: '#0B0D12', muted: '#5A6170', primary: '#0B0D12', 'primary-press': '#000000', link: '#2450E0', focus: '#2450E0',
          'nav-bg': '#FFFFFF', 'nav-text': '#0B0D12', 'nav-muted': '#5A6170', 'nav-on-bg': '#EEF2FE', 'nav-on-text': '#1E44C8', 'nav-ct-bg': '#2450E0', 'nav-ct-text': '#FFFFFF',
          'mk-ink': '#0B0D12', 'mk-acc': '#2450E0', 'f-ui': SANS('Manrope'), 'f-title': SANS('Manrope'), 'w-title': '700', 'fs-h1': '30px', 'fs-hero': '56px', 'w-hero': '700', 'w-num': '700', 'hero-bg': '#F3F4F6', 'hero-bd': '0', 'r-l': '18px', 'r-btn': '12px', 'r-cat': '9px', bar2: '#C4C9D4' },
        dark: { bg: '#0B0D12', surface: '#12151C', sunken: '#1A1E27', rule: '#272C38', text: '#F2F4F8', muted: '#A2A9B8', primary: '#F2F4F8', 'on-primary': '#0B0D12', 'primary-press': '#CDD2DC', link: '#8FA8FF', focus: '#8FA8FF',
          'nav-bg': '#0B0D12', 'nav-text': '#F2F4F8', 'nav-muted': '#A2A9B8', 'nav-on-bg': '#18203A', 'nav-on-text': '#B5C4FF', 'nav-ct-bg': '#8FA8FF', 'nav-ct-text': '#0B0D12', 'mk-ink': '#F2F4F8', 'mk-acc': '#8FA8FF', 'hero-bg': '#12151C', bar2: '#4A5262' },
        css: `
.v-banca-c .nv { border-bottom:1px solid var(--rule); padding:10px 32px } .v-banca-c .nv .br { --mk-ink:var(--nav-text); --mk-acc:var(--link); --mk-bg:var(--nav-bg) } .v-banca-c .nv a { border-radius:10px }
.v-banca-c .a { border:0; background:var(--sunken); border-radius:18px } .v-banca-c .a .ld.in { background:var(--surface); border-radius:10px }
.v-banca-c .ls, .v-banca-c .tw { border:0; background:none; padding:0; border-top:2px solid var(--text); border-radius:0 } .v-banca-c .t .tot td, .v-banca-c .bl .tot { border-top:2px solid var(--text) }
.v-banca-c .cat { background:none; box-shadow:inset 0 0 0 1.5px var(--rule-strong,var(--rule)); --cat-ink:var(--text) } .v-banca-c .ac { font-weight:700 }
.v-banca-c .toast .tm { --mk-ink:var(--toast-text); --mk-acc:var(--toast-text) }` },
      { id: 'd', n: 'Filigrana', swap: "un rosone da carta moneta al posto del grafico, cifre larghe in Archivo, card con doppio filetto come un titolo, etichette di stato a targhetta in maiuscolo, barra laterale viola inchiostro, passero a sigillo quadrato",
        d: "La fiducia presa dalla stampa di sicurezza: un rosone a linee sottili, come quelli delle banconote e dei libretti, nella testata e nello stato vuoto; cifre larghe come incise; cornici a doppio filetto. Non dipende da dati che ancora non ci sono.",
        c: { mk: 'line', lab: 'tag', bird: 'sigillo', heroArt: guilloche(), ico: 'round' },
        light: { bg: '#F4F2F8', sunken: '#ECE9F3', rule: '#DDD8E8', 'rule-strong': '#BDB6D2', text: '#17152B', muted: '#5B5872', primary: '#2E2A6E', 'primary-press': '#1F1C50', link: '#2E2A6E', focus: '#2E2A6E',
          'nav-bg': '#1B1B3A', 'nav-text': '#ECEAF7', 'nav-muted': '#A6A3C6', 'nav-on-bg': '#2B2B58', 'mk-ink': '#2E2A6E', 'mk-acc': '#FFFFFF', 'f-num': SANS('Archivo'), 'f-hero': SANS('Archivo'), 'w-hero': '600', 'w-num': '600', 'ls-hero': '-.01em', 'ls-num': '0',
          'hero-bg': '#FFFFFF', 'r-l': '6px', 'r-btn': '6px', 'r-s': '4px', 'r-m': '6px' },
        dark: { bg: '#0F0E1C', surface: '#191830', sunken: '#141326', rule: '#2B2A4A', 'rule-strong': '#444270', text: '#ECEAF7', muted: '#A9A6C4', primary: '#A9A2F5', 'on-primary': '#0F0E1C', 'primary-press': '#C0BAFA', link: '#B6B0F7', focus: '#B6B0F7',
          'nav-bg': '#0A0915', 'nav-on-bg': '#201F40', 'mk-ink': '#A9A2F5', 'mk-acc': '#0F0E1C', 'hero-bg': '#191830' },
        css: `
.v-banca-d .num { font-stretch:112% } .v-banca-d .nv .br { --mk-ink:#A9A2F5; --mk-acc:#1B1B3A }
.v-banca-d .hero { overflow:hidden; position:relative; min-height:150px; box-shadow:inset 0 0 0 4px var(--hero-bg),inset 0 0 0 5px var(--rule) } .v-banca-d .hero .art { width:300px; position:relative }
.v-banca-d .gui { position:absolute; width:330px; height:330px; right:-40px; top:50%; translate:0 -50%; color:var(--primary); opacity:.55 }
.v-banca-d .a, .v-banca-d .ls, .v-banca-d .tw { border-radius:6px; box-shadow:inset 0 0 0 3px var(--surface),inset 0 0 0 4px var(--rule) } .v-banca-d .a .ld.in { border-radius:4px }
.v-banca-d .lb-tag { border-radius:2px } .v-banca-d .cat { --r-cat:4px } .v-banca-d .seg, .v-banca-d .seg span { border-radius:4px } .v-banca-d .toast { border-radius:6px } .v-banca-d .toast .tm { --mk-ink:#A9A2F5 }` },
    ] }
);
